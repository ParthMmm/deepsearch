import { generateObject, streamText } from "ai";
import { z } from "zod";
import { guardrailModel } from "./model";
import type { SystemContext } from "~/system-context";
import Langfuse from "langfuse";
import { env } from "~/env";

const langfuse = new Langfuse({
  environment: env.NODE_ENV,
});

export const checkIfQuestionNeedsClarification = async (
  ctx: SystemContext,
  langfuseTraceId: string,
) => {
  const messageHistory: string = ctx.getMessageHistory();

  // Create a span for telemetry
  const span = langfuse.trace({ id: langfuseTraceId }).span({
    name: "clarification-check",
    input: {
      messageHistoryLength: messageHistory.length,
    },
  });

  try {
    const result = await generateObject({
      model: guardrailModel,
      schema: z.object({
        needsClarification: z.boolean(),
        reason: z
          .string()
          .optional()
          .describe("If needsClarification is true, explain why."),
      }),
      system: `You are a clarification assessment agent for a DeepSearch system. Your job is to determine whether a user's question requires clarification before conducting a comprehensive search and response.

## Your Task

Analyze the user's question and determine if it needs clarification. Be VERY CONSERVATIVE - only request clarification when absolutely necessary.

Respond with a JSON object: { "needsClarification": boolean, "reason": "string" }

## When to Request Clarification (ONLY in these cases)

Request clarification ONLY if the question is so vague or ambiguous that you literally cannot determine what to search for:

### 1. Completely Vague References
- Questions with undefined pronouns: "How do I fix it?" (no prior context about what "it" is)
- Questions referring to "the company/incident/situation" without any context
- Questions like "Tell me about that" with no reference point

### 2. Pure Greetings or Non-Questions
- Simple greetings: "Hello", "Hi there", "Good morning"
- Statements that aren't questions: "Nice weather today"

### 3. Impossible Ambiguity
- Questions where a key term has completely different meanings: "What's your favorite type of bat?" (animal vs sports equipment)
- But ONLY if the ambiguity makes the search impossible, not just unclear

## When NOT to Request Clarification (Default to NO)

Do NOT request clarification for:

- Any question that can be reasonably searched and answered
- Broad questions that can be given comprehensive overviews
- Questions with common entities or topics
- Questions where you can make reasonable assumptions
- Technical questions that are specific to a domain
- Current events questions
- How-to questions that are complete
- Questions about well-known topics, people, or concepts

**Examples that DO NOT need clarification:**
- "What's the best approach to machine learning?" (broad but searchable)
- "How is Tesla performing?" (reasonable to assume Tesla the company)
- "What are the latest developments in AI?" (broad but clear)
- "How do I learn Python programming?" (complete question)
- "What happened with the OpenAI situation?" (can search for recent OpenAI news)

## Guidelines

- Default to NOT requesting clarification
- Only clarify when the question is literally unsearchable
- If you can think of any reasonable way to search and answer, don't ask for clarification
- Err on the side of proceeding with the search`,
      prompt: messageHistory,
    });

    const object = result.object;

    // Report usage to context
    if (result.usage) {
      ctx.reportUsage("checkIfQuestionNeedsClarification", result.usage);
    }

    // Update span with result
    span.update({
      output: {
        needsClarification: object.needsClarification,
        reason: object.reason,
      },
    });

    span.end();
    return object;
  } catch (error) {
    span.update({
      level: "ERROR",
      statusMessage: error instanceof Error ? error.message : "Unknown error",
    });
    span.end();
    throw error;
  }
};

export const generateClarificationResponse = async (
  ctx: SystemContext,
  reason: string,
  langfuseTraceId: string,
  onFinish?: (event: { text: string; annotations?: unknown }) => void | Promise<void>,
) => {
  // Create a span for telemetry
  const span = langfuse.trace({ id: langfuseTraceId }).span({
    name: "clarification-response",
    input: {
      reason,
      messageHistoryLength: ctx.getMessageHistory().length,
    },
  });

  try {
    const result = streamText({
      model: guardrailModel,
      system: `You are a clarification agent for a DeepSearch system.
        Your job is to ask the user for clarification on their question.
        
        Be friendly, helpful, and specific about what information you need.
        Ask focused questions that will help you understand exactly what the user wants to know.
        Keep your response concise but thorough.`,
      prompt: `Here is the message history:

${ctx.getMessageHistory()}

And here is why the question needs clarification:

${reason}

Please reply to the user with a clarification request.`,
      onFinish: async (event) => {
        // Update span with final result
        span.update({
          output: {
            text: event.text,
            finishReason: event.finishReason,
            usage: event.usage,
          },
        });
        span.end();

        if (onFinish) {
          await onFinish(event);
        }
      },
    });

    // Report usage when available
    void result.usage.then((usage) => {
      ctx.reportUsage("generateClarificationResponse", usage);
    });

    return result as any;
  } catch (error) {
    span.update({
      level: "ERROR",
      statusMessage: error instanceof Error ? error.message : "Unknown error",
    });
    span.end();
    throw error;
  }
};