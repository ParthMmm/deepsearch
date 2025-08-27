import { generateObject, type UIMessage, type LanguageModelUsage } from "ai";
import { z } from "zod";
import { model } from "~/server/model";
import { env } from "~/env";
import type { LocationHints } from "~/server/geolocation";
import { messageToString } from "./lib/chat-utils";

type SearchResult = {
  date: string;
  title: string;
  url: string;
  snippet: string;
  summary: string;
};

type SearchHistoryEntry = {
  query: string;
  results: SearchResult[];
};

const toSearchResult = (result: SearchResult) =>
  [
    `### ${result.date} - ${result.title}`,
    result.url,
    result.snippet,
    `<summary>`,
    result.summary,
    `</summary>`,
  ].join("\n\n");

export const actionSchema = z.object({
  title: z
    .string()
    .describe(
      "The title of the action, to be displayed in the UI. Be conversational, friendly, and specific about what you're researching. Examples: 'Looking into how F1 teams use wind tunnels', 'Checking out the latest regulations on this', 'Digging into the technical details', 'Finding out more about the costs involved'. Always be specific about the topic while keeping it conversational.",
    ),
  reasoningText: z.string().describe("The reason you chose this step."),
  feedback: z
    .string()
    .optional()
    .describe(
      "Detailed evaluation feedback about the current research state. REQUIRED for 'continue' actions: explain what specific information is missing and why it's needed. OPTIONAL for 'answer' actions: leave empty since we're ready to respond.",
    ),
  type: z.enum(["continue", "answer"]).describe(
    `The type of action to take.
      - 'continue': Continue researching as we don't have enough information to answer the question yet.
      - 'answer': Answer the user's question and complete the loop.`,
  ),
});

export interface ContinueAction {
  type: "continue";
  title: string;
  reasoningText: string;
  feedback: string;
}

export interface AnswerAction {
  type: "answer";
  title: string;
  reasoningText: string;
  feedback?: string;
}

export type Action = ContinueAction | AnswerAction;

export type Source = {
  url: string;
  title: string;
  snippet: string;
  favicon?: string;
};

export type ActionAnnotation = {
  type: "NEW_ACTION";
  action: Action;
};

export type SourcesAnnotation = {
  type: "SOURCES";
  query: string;
  sources: Source[];
};

export type UsageAnnotation = {
  type: "USAGE";
  totalTokens: number;
};

export type OurMessageAnnotation =
  | ActionAnnotation
  | SourcesAnnotation
  | UsageAnnotation;

type UsageEntry = {
  source: string;
  usage: LanguageModelUsage;
};

export class SystemContext {
  /**
   * The current step in the loop
   */
  private step = 0;

  /**
   * The message history
   */
  private readonly messages: UIMessage[];

  /**
   * The history of all searches and their scraped content
   */
  private searchHistory: SearchHistoryEntry[] = [];

  /**
   * The most recent feedback from the evaluator
   */
  private latestFeedback: string | null = null;

  /**
   * The usage tracking for all LLM calls
   */
  private usageHistory: UsageEntry[] = [];

  constructor(messages: UIMessage[]) {
    this.messages = messages;
  }

  shouldStop() {
    return this.step >= 4;
  }

  getStep() {
    return this.step;
  }

  incrementStep() {
    this.step++;
  }

  getMessageHistory(): string {
    return this.messages
      .map((message) => {
        const role = message.role === "user" ? "User" : "Assistant";
        return `<${role}>${messageToString(message)}</${role}>`;
      })
      .join("\n\n");
  }

  reportSearch(search: SearchHistoryEntry) {
    this.searchHistory.push(search);
  }

  getSearchHistory(): string {
    return this.searchHistory
      .map((search) =>
        [
          `## Query: "${search.query}"`,
          ...search.results.map(toSearchResult),
        ].join("\n\n"),
      )
      .join("\n\n");
  }

  setLatestFeedback(feedback: string) {
    this.latestFeedback = feedback;
  }

  getLatestFeedback(): string | null {
    return this.latestFeedback;
  }

  getAllSources(): Source[] {
    return this.searchHistory.flatMap((search) =>
      search.results.map((result) => ({
        url: result.url,
        title: result.title,
        snippet: result.snippet,
        favicon: `https://www.google.com/s2/favicons?domain=${new URL(result.url).hostname}&sz=32`,
      })),
    );
  }

  reportUsage(source: string, usage: LanguageModelUsage) {
    this.usageHistory.push({ source, usage });
  }

  getTotalTokens(): number {
    return this.usageHistory.reduce(
      (total, entry) => total + (entry.usage.totalTokens ?? 0),
      0,
    );
  }
}

export const getNextAction = async (
  context: SystemContext,
  messages: UIMessage[],
  langfuseTraceId: string,
  stepNumber: number,
  locationHints?: LocationHints,
): Promise<Action> => {
  const result = await generateObject({
    model,
    schema: actionSchema,
    experimental_telemetry: {
      isEnabled: true,
      functionId: `agent-decision-step-${stepNumber}`,
      metadata: {
        langfuseTraceId: langfuseTraceId,
      },
    },
    system: `
You are a research query optimizer. Your task is to analyze search results against the original research goal and either decide to answer the question or to search for more information.

PROCESS:
1. Identify ALL information explicitly requested in the original research goal
2. Analyze what specific information has been successfully retrieved in the search results
3. Identify ALL information gaps between what was requested and what was found
4. For entity-specific gaps: Create targeted feedback for each missing attribute of identified entities
5. For general knowledge gaps: Create focused feedback to find the missing conceptual information

EVALUATION CRITERIA:
For 'answer' - Only choose when you have:
- Complete coverage of the user's core question with specific, factual information
- At least ${env.MIN_CITATIONS} quality sources to reference with footnotes
- Sufficient detail for a comprehensive, well-sourced response
- Key facts, figures, and examples that directly address the user's needs
- No critical information gaps that would leave the user's question partially answered

For 'continue' - Choose when you have:
- Missing information that's essential to fully answer the user's question
- Insufficient sources or detail for proper citation and credibility
- Need for more current, specific, or authoritative information
- Important aspects of the question that haven't been addressed yet

FEEDBACK REQUIREMENTS:
- For 'continue': REQUIRED - Explain exactly what information is missing, why it's needed, and what specific aspects should be researched next
- For 'answer': NOT REQUIRED - Leave feedback empty since you're ready to provide a complete response

Choose your next action:
- 'continue' if critical information gaps exist (use conversational titles that are specific about what you're researching)
- 'answer' if you have comprehensive information to fully address the user's question
    `,
    prompt: `
CONVERSATION HISTORY:
${context.getMessageHistory()}

SEARCH HISTORY:
${context.getSearchHistory() || "No searches performed yet."}
${
  locationHints
    ? `
USER LOCATION:
- City: ${locationHints.city ?? "Unknown"}
- Country: ${locationHints.country ?? "Unknown"}
- Coordinates: ${locationHints.latitude ?? "Unknown"}, ${locationHints.longitude ?? "Unknown"}
`
    : ""
}
Current date and time: ${new Date().toLocaleString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    })}
    `,
  });

  if (result.usage) {
    context.reportUsage("getNextAction", result.usage);
  }

  return result.object as Action;
};
