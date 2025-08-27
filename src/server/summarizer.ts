import { generateText } from "ai";
import { summaryModel } from "~/server/model";
import { cacheWithRedis } from "~/server/redis/redis";
import Langfuse from "langfuse";
import { env } from "~/env";
import type { SystemContext } from "~/system-context";

const langfuse = new Langfuse({
  environment: env.NODE_ENV,
});

interface SummarizeURLParams {
  conversationContext: string;
  query: string;
  url: string;
  title: string;
  date: string;
  snippet: string;
  scrapedContent: string;
  langfuseTraceId?: string;
  systemContext?: SystemContext;
}

interface SummarizeURLResult {
  summary: string;
  url: string;
  title: string;
  date: string;
}

const summarizeURLUncached = async (params: SummarizeURLParams): Promise<SummarizeURLResult> => {
  const { conversationContext, query, url, title, date, snippet, scrapedContent, langfuseTraceId, systemContext } = params;

  // Create a span for telemetry
  const span = langfuseTraceId ? langfuse.trace({ id: langfuseTraceId }).span({
    name: "summarize-url",
    input: {
      url,
      title,
      query,
      contentLength: scrapedContent.length,
    },
  }) : undefined;

  try {
    const systemPrompt = `You are a research extraction specialist. Given a research topic and raw web content, create a thoroughly detailed synthesis as a cohesive narrative that flows naturally between key concepts.

Extract the most valuable information related to the research topic, including relevant facts, statistics, methodologies, claims, and contextual information. Preserve technical terminology and domain-specific language from the source material.

Structure your synthesis as a coherent document with natural transitions between ideas. Begin with an introduction that captures the core thesis and purpose of the source material. Develop the narrative by weaving together key findings and their supporting details, ensuring each concept flows logically to the next.

Integrate specific metrics, dates, and quantitative information within their proper context. Explore how concepts interconnect within the source material, highlighting meaningful relationships between ideas. Acknowledge limitations by noting where information related to aspects of the research topic may be missing or incomplete.

Important guidelines:
- Maintain original data context (e.g., "2024 study of 150 patients" rather than generic "recent study")
- Preserve the integrity of information by keeping details anchored to their original context
- Create a cohesive narrative rather than disconnected bullet points or lists
- Use paragraph breaks only when transitioning between major themes

Critical Reminder: If content lacks a specific aspect of the research topic, clearly state that in the synthesis, and you should NEVER make up information and NEVER rely on external knowledge.`;

    const prompt = `CONVERSATION CONTEXT:
${conversationContext}

RESEARCH QUERY: "${query}"

SOURCE METADATA:
- URL: ${url}
- Title: ${title}
- Date: ${date}
- Snippet: ${snippet}

WEB CONTENT TO SUMMARIZE:
${scrapedContent}

Create a detailed synthesis of this content that relates to the research query "${query}". Focus on extracting information that would be valuable for answering the user's question in the conversation context above.`;

    const result = await generateText({
      model: summaryModel,
      system: systemPrompt,
      prompt,
      experimental_telemetry: span ? {
        isEnabled: true,
        functionId: "url-summarization",
        metadata: {
          ...(langfuseTraceId && { langfuseTraceId }),
          url,
          query,
        },
      } : undefined,
    });

    // Report usage to system context if available
    if (systemContext?.reportUsage) {
      systemContext.reportUsage("summarizeURL", result.usage);
    }

    const summary = result.text;

    const response = {
      summary,
      url,
      title,
      date,
    };

    if (span) {
      span.end({
        output: {
          success: true,
          summaryLength: summary.length,
          compressionRatio: scrapedContent.length / summary.length,
        },
      });
    }

    return response;
  } catch (error) {
    if (span) {
      span.end({
        output: {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        },
      });
    }
    
    // Return a fallback summary if summarization fails
    return {
      summary: `Failed to summarize content from ${title}. Original snippet: ${snippet}`,
      url,
      title,
      date,
    };
  }
};

// Create cached version
export const summarizeURL = cacheWithRedis(
  "summarizeURL",
  summarizeURLUncached as (...args: unknown[]) => Promise<unknown>,
) as typeof summarizeURLUncached;