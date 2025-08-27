import type { StreamTextResult, UIMessage } from "ai";
import { tavily } from "@tavily/core";
import { cacheWithRedis } from "~/server/redis/redis";
import { env } from "~/env";
import {
  SystemContext,
  getNextAction,
  type OurMessageAnnotation,
  type ActionAnnotation,
  type SourcesAnnotation,
} from "~/system-context";
import { answerQuestion } from "~/answer-question";
import type { LocationHints } from "~/server/geolocation";
import { summarizeURL } from "~/server/summarizer";
import { rewriteQueries } from "~/server/query-rewriter";
import { checkIsSafe } from "~/server/guardrail";
import {
  checkIfQuestionNeedsClarification,
  generateClarificationResponse,
} from "~/server/clarification";
import { messageToString } from "~/lib/chat-utils";

// Initialize Tavily client
const tvly = tavily({
  apiKey: env.TAVILY_API_KEY,
});

// Cached Tavily search function
const searchWithTavilyUncached = async (query: string, num = 5) => {
  return await tvly.search(query, { num });
};

const searchWithTavily = cacheWithRedis(
  "tavilySearch",
  searchWithTavilyUncached as (...args: unknown[]) => Promise<unknown>,
) as typeof searchWithTavilyUncached;

export const searchAndScrape = async (
  query: string,
  conversationContext: string,
  langfuseTraceId?: string,
  systemContext?: SystemContext,
) => {
  // Use Tavily to search and scrape in one API call
  const tavilyResponse = await searchWithTavily(
    query,
    env.SEARCH_RESULTS_COUNT,
  );

  // Transform Tavily results to our format and summarize in parallel
  const summaries = await Promise.all(
    tavilyResponse.results.slice(0, env.SCRAPE_URLS_MAX).map((result) =>
      summarizeURL({
        conversationContext,
        query,
        url: result.url,
        title: result.title,
        date: "", // Tavily doesn't provide dates
        snippet: result.content.substring(0, 200) + "...", // Use first part of content as snippet
        scrapedContent: result.content,
        langfuseTraceId,
        systemContext,
      }),
    ),
  );

  return {
    query,
    results: summaries.map((summary) => ({
      title: summary.title,
      url: summary.url,
      snippet:
        tavilyResponse.results
          .find((r) => r.url === summary.url)
          ?.content.substring(0, 200) + "..." || "",
      date: summary.date,
      summary: summary.summary,
    })),
  };
};

export const runAgentLoop = async (
  messages: UIMessage[],
  langfuseTraceId: string,
  writeMessageAnnotation?: (annotation: OurMessageAnnotation) => void,
  onFinish?: (event: {
    text: string;
    annotations?: unknown;
  }) => void | Promise<void>,
  locationHints?: LocationHints,
): Promise<StreamTextResult<Record<string, never>, string> | string> => {
  // A persistent container for the state of our system
  const ctx = new SystemContext(messages);

  // Safety check - refuse harmful queries before proceeding
  const safetyCheck = await checkIsSafe(ctx, langfuseTraceId);
  if (safetyCheck.classification === "refuse") {
    const refusalMessage = `I can't help with that request. ${safetyCheck.reason ?? "The query violates safety guidelines."}`;

    if (onFinish) {
      await onFinish({
        text: refusalMessage,
      });
    }

    return refusalMessage;
  }

  // Clarification check - only ask for clarification on the first exchange
  // Don't ask for clarification if this is a follow-up message in an existing conversation
  const isFirstUserMessage =
    messages.filter((m) => m.role === "user").length === 1;

  if (isFirstUserMessage) {
    const clarificationResult = await checkIfQuestionNeedsClarification(
      ctx,
      langfuseTraceId,
    );
    if (clarificationResult.needsClarification) {
      const clarificationResult_val = generateClarificationResponse(
        ctx,
        clarificationResult.reason!,
        langfuseTraceId,
        async (event) => {
          // Send usage annotation before persisting to database
          if (writeMessageAnnotation) {
            const totalTokens = ctx.getTotalTokens();
            writeMessageAnnotation({
              type: "USAGE",
              totalTokens,
            });
          }

          if (onFinish) {
            await onFinish(event);
          }
        },
      );
      return clarificationResult_val;
    }
  }

  // Main research loop - continues until we have enough information to answer
  while (!ctx.shouldStop()) {
    try {
      // Step 1: Generate research plan and queries
      const queryPlan = await rewriteQueries(
        ctx,
        messages,
        langfuseTraceId,
        ctx.getStep(),
        locationHints,
      );

      // Send planning action to UI
      if (writeMessageAnnotation) {
        const lastMessage = messages[messages.length - 1] ? messageToString(messages[messages.length - 1]!) : "";
        const topic =
          lastMessage.length > 50
            ? lastMessage.substring(0, 50) + "..."
            : lastMessage;
        writeMessageAnnotation({
          type: "NEW_ACTION",
          action: {
            type: "continue",
            title: `Planning how to research ${topic.toLowerCase()}`,
            reasoningText: `Let me break this down and figure out the best way to find what you're looking for. I've mapped out ${queryPlan.queries.length} different angles to explore so I can give you a really thorough answer.`,
            feedback:
              "Planning the research strategy to systematically gather information.",
          },
        } satisfies ActionAnnotation);
      }

      // Step 2: Execute all queries in parallel with Tavily
      const searchResults = await Promise.all(
        queryPlan.queries.map((query) =>
          searchAndScrape(query, ctx.getMessageHistory(), langfuseTraceId, ctx),
        ),
      );

      // Add all search results to context
      searchResults.forEach((result) => ctx.reportSearch(result));

      // Collect all sources from all search results for display
      if (writeMessageAnnotation) {
        const allSources = searchResults.flatMap((result) =>
          result.results.map((r) => ({
            url: r.url,
            title: r.title,
            snippet: r.snippet,
            // Generate favicon URL from domain
            favicon: `https://www.google.com/s2/favicons?domain=${new URL(r.url).hostname}&sz=32`,
          })),
        );

        const mainQuery = queryPlan.queries[0] ?? "this topic";

        // Send sources annotation
        writeMessageAnnotation({
          type: "SOURCES",
          query: mainQuery,
          sources: allSources,
        } satisfies SourcesAnnotation);

        // Send research completion action to UI
        writeMessageAnnotation({
          type: "NEW_ACTION",
          action: {
            type: "continue",
            title: `Researching ${mainQuery.toLowerCase()}`,
            reasoningText: `I'm looking into this from ${queryPlan.queries.length} different angles to make sure I don't miss anything important. Just want to get you the most helpful and complete picture possible.`,
            feedback:
              "Executing the research plan to gather comprehensive information.",
          },
        } satisfies ActionAnnotation);
      }

      // Step 3: Decide whether to continue or answer
      const nextAction = await getNextAction(
        ctx,
        messages,
        langfuseTraceId,
        ctx.getStep(),
        locationHints,
      );

      // Store the latest feedback in context for the next iteration (only for continue actions)
      if (nextAction.feedback) {
        ctx.setLatestFeedback(nextAction.feedback);
      }

      // Send action to UI
      if (writeMessageAnnotation) {
        writeMessageAnnotation({
          type: "NEW_ACTION",
          action: nextAction,
        } satisfies ActionAnnotation);
      }

      if (nextAction.type === "answer") {
        return answerQuestion(ctx, messages, {
          langfuseTraceId,
          onFinish,
          locationHints,
          writeMessageAnnotation,
        });
      }

      ctx.incrementStep();
    } catch {
      return answerQuestion(ctx, messages, {
        isFinal: true,
        langfuseTraceId,
        onFinish,
        locationHints,
        writeMessageAnnotation,
      });
    }
  }

  // Max steps reached - generate final answer with available information
  return answerQuestion(ctx, messages, {
    isFinal: true,
    langfuseTraceId,
    onFinish,
    locationHints,
    writeMessageAnnotation,
  });
};
