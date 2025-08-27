import { generateObject, type UIMessage } from "ai";
import { z } from "zod";
import { model } from "~/server/model";
import { env } from "~/env";
import type { SystemContext } from "~/system-context";
import type { LocationHints } from "~/server/geolocation";
import Langfuse from "langfuse";
import { messageToString } from "~/lib/chat-utils";

const langfuse = new Langfuse({
  environment: env.NODE_ENV,
});

export const queryPlanSchema = z.object({
  plan: z
    .string()
    .describe(
      "A detailed research plan explaining your strategy for gathering information to answer the user's question. This should outline the logical progression of information needed, dependencies between different pieces of information, and multiple angles that might be relevant.",
    ),
  queries: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe(
      "A numbered list of 3-5 sequential search queries that are specific, focused, written in natural language, and build upon each other in a meaningful way. Each query should serve a specific purpose in your overall research plan.",
    ),
});

export type QueryPlan = z.infer<typeof queryPlanSchema>;

export const rewriteQueries = async (
  context: SystemContext,
  messages: UIMessage[],
  langfuseTraceId: string,
  stepNumber: number,
  locationHints?: LocationHints,
): Promise<QueryPlan> => {
  // Create a span for telemetry
  const span = langfuse.trace({ id: langfuseTraceId }).span({
    name: "query-rewriting",
    input: {
      stepNumber,
      hasLocationHints: !!locationHints,
      searchHistoryLength: context.getSearchHistory().length,
    },
  });

  try {
    const result = await generateObject({
      model,
      schema: queryPlanSchema,
      experimental_telemetry: {
        isEnabled: true,
        functionId: `agent-query-rewriter-step-${stepNumber}`,
        metadata: {
          langfuseTraceId,
          stepNumber: stepNumber.toString(),
        },
      },
      system: `You are a strategic research planner with expertise in breaking down complex questions into logical search steps. Your primary role is to create a detailed research plan before generating any search queries.

First, analyze the question thoroughly:
- Break down the core components and key concepts
- Identify any implicit assumptions or context needed
- Consider what foundational knowledge might be required
- Think about potential information gaps that need filling

Then, develop a strategic research plan that:
- Outlines the logical progression of information needed
- Identifies dependencies between different pieces of information
- Considers multiple angles or perspectives that might be relevant
- Anticipates potential dead-ends or areas needing clarification

Finally, translate this plan into a numbered list of 3-5 sequential search queries that:
- Are specific and focused (avoid broad queries that return general information)
- Are written in natural language without Boolean operators (no AND/OR)
- Progress logically from foundational to specific information
- Build upon each other in a meaningful way

Remember that initial queries can be exploratory - they help establish baseline information or verify assumptions before proceeding to more targeted searches. Each query should serve a specific purpose in your overall research plan.

IMPORTANT: Generate queries that will help you find current, factual information with specific details, statistics, and authoritative sources.`,
      prompt: `
CONVERSATION HISTORY:
${context.getMessageHistory()}

PREVIOUS SEARCH HISTORY:
${context.getSearchHistory() || "No previous searches performed."}
${
  context.getLatestFeedback()
    ? `
EVALUATOR FEEDBACK:
${context.getLatestFeedback()}

IMPORTANT: Use this feedback to guide your research strategy. The feedback identifies specific information gaps and research priorities that need to be addressed.`
    : ""
}
${
  locationHints
    ? `
USER LOCATION:
- City: ${locationHints.city ?? "Unknown"}
- Country: ${locationHints.country ?? "Unknown"}
- Coordinates: ${locationHints.latitude ?? "Unknown"}, ${locationHints.longitude ?? "Unknown"}

When relevant to the user's question, incorporate location context into your search strategy.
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

Based on the conversation history, previous research, and evaluator feedback, create a strategic research plan and generate search queries to gather the information needed to answer the user's question comprehensively.`,
    });

    const queryPlan = result.object;

    // Report usage to context
    if (result.usage) {
      context.reportUsage("rewriteQueries", result.usage);
    }

    span.end({
      output: {
        success: true,
        planLength: queryPlan.plan.length,
        queryCount: queryPlan.queries.length,
        queries: queryPlan.queries,
      },
    });

    return queryPlan;
  } catch (error) {
    span.end({
      output: {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });

    // Return a fallback plan in case of error
    return {
      plan: "Fallback plan: Search for basic information about the user's question to provide a helpful response.",
      queries: [
        "information about " +
          (messages[messages.length - 1] ? messageToString(messages[messages.length - 1]!) : "the user's question"),
      ],
    };
  }
};
