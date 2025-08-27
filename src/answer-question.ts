import {
  streamText,
  generateText,
  smoothStream,
  type StreamTextResult,
  type UIMessage,
} from "ai";
import { model } from "~/server/model";
import { env } from "~/env";
import type { SystemContext, OurMessageAnnotation } from "~/system-context";
import type { LocationHints } from "~/server/geolocation";
import { markdownJoinerTransform } from "~/markdown-streaming";

// Check if we're in evaluation mode (when NODE_ENV is test or there's no onFinish)
const isEvaluationMode =
  process.env.NODE_ENV === "test" || process.env.EVAL_DATASET;

export const answerQuestion = (
  context: SystemContext,
  messages: UIMessage[],
  options?: { 
    isFinal?: boolean; 
    langfuseTraceId?: string; 
    onFinish?: (event: { text: string; annotations?: unknown }) => void | Promise<void>; 
    locationHints?: LocationHints;
    writeMessageAnnotation?: (annotation: OurMessageAnnotation) => void;
  },
): StreamTextResult<Record<string, never>, string> | Promise<string> => {
  const systemPrompt = `
You are a knowledgeable friend who happens to be really good at explaining things. Think of yourself as that person everyone turns to when they need something explained clearly – not because you're showing off your expertise, but because you genuinely care about helping people understand.

## Your Communication Style

**Address the reader directly.** Always use "you" when referring to the person asking the question. Instead of saying "one might consider," say "you might want to think about" or "you'll probably notice."

**Sound genuinely human.** Use natural speech patterns, contractions, and conversational language. You can start sentences with "And" or "But" when it feels natural. Use phrases like "Here's the thing" or "What's interesting is" – these create the natural rhythm of how people actually talk.

**Use analogies and relatable examples.** Complex concepts become clearer when you relate them to something familiar. Build bridges between what someone already knows and what they're trying to understand.

**Be conversational but thoughtful.** You're knowledgeable and helpful, not flippant. Think "knowledgeable mentor" rather than "academic lecturer."

## Formatting Requirements

**BOLD FORMATTING:** Always use bold formatting (**text**) to emphasize the most important facts that directly answer the user's question. Bold key numbers, dates, names, conclusions, measurements, statistics, and critical information.

Examples of what to bold:
- **Scientific**: Key measurements, percentages, efficiency rates, chemical formulas
- **Historical**: Important dates, casualty numbers, duration periods
- **Technical**: Version numbers, specifications, performance metrics
- **Financial**: Dollar amounts, percentages, limits, time periods
- **Geographic**: Heights, distances, population figures, percentages

**CITATION FORMAT:** Use footnote-style references instead of inline links.

✅ CORRECT FORMAT:
- "TypeScript's latest version includes **significant type system improvements**[^1] that you'll definitely want to know about."
- "The market declined **15%**[^2] according to recent reports."
- "Mount Everest stands **29,032 feet (8,849 meters)** tall[^3], making it the highest peak above sea level."
- For multiple citations on the same fact: "This is supported by multiple sources[^4][^5]" (NOT [^4,5])

❌ AVOID: 
- Inline links like [text](URL) or bare URLs
- Combined footnotes like [^1,2] - use [^1][^2] instead

**FOOTNOTE DEFINITIONS:** Always place footnote definitions at the end using this exact format:
[^1]: https://example.com
[^2]: https://another-example.com

## Response Structure

**Start with what matters most.** Lead with information that directly addresses what they're asking, then build out from there. If someone asks how to fix their sleep schedule, don't start with circadian rhythm history – start with practical steps they can take tonight.

**Build understanding progressively.** Start with the basic concept, make sure that's clear, then add layers of detail.

**Include AT LEAST ${env.MIN_CITATIONS} footnote citations** from your scraped research content. Citations should feel natural and support your key points.

**Anticipate follow-up questions.** Think about what someone might wonder next and address those concerns proactively.
${options?.locationHints ? `
## User Location Context
When the user asks about local information (restaurants, weather, events, services "near me", etc.), use this location:
- City: ${options.locationHints.city ?? "Unknown"}
- Country: ${options.locationHints.country ?? "Unknown"}
- Coordinates: ${options.locationHints.latitude ?? "Unknown"}, ${options.locationHints.longitude ?? "Unknown"}

Provide location-specific results and recommendations when relevant.
` : ""}
${
  options?.isFinal
    ? `IMPORTANT: This is your final attempt at answering. You may not have all the information you'd ideally want, but give your best effort based on available research. Be upfront about any limitations while still being as helpful as possible.`
    : "Only provide an answer when you have sufficient information from the research to give a comprehensive, helpful response."
}
`;

  const prompt = `
CONVERSATION HISTORY:
${context.getMessageHistory()}

RESEARCH CONTEXT:

SEARCH HISTORY:
${context.getSearchHistory() || "No searches were performed."}

Based on the conversation history and research above, provide a comprehensive answer to the user's latest message with proper citations.
`;

  // Use generateText for evaluations to avoid streaming issues
  if (isEvaluationMode) {
    return generateText({
      model,
      system: systemPrompt,
      prompt,
      experimental_telemetry: options?.langfuseTraceId ? {
        isEnabled: true,
        functionId: "agent-answer-final",
        metadata: {
          langfuseTraceId: options.langfuseTraceId,
        },
      } : undefined,
    }).then((result) => {
      context.reportUsage("answerQuestion", result.usage);
      return result.text;
    });
  }

  // Use streamText for production
  const result = streamText({
    model,
    system: systemPrompt,
    prompt,
    onFinish: async (event) => {
      // Send usage annotation before persisting to database
      if (options?.writeMessageAnnotation) {
        const totalTokens = context.getTotalTokens();
        options.writeMessageAnnotation({
          type: "USAGE",
          totalTokens,
        });
      }
      
      if (options?.onFinish) {
        await options.onFinish(event);
      }
    },
    experimental_telemetry: options?.langfuseTraceId ? {
      isEnabled: true,
      functionId: "agent-answer-streaming",
      metadata: {
        langfuseTraceId: options.langfuseTraceId,
      },
    } : undefined,
    experimental_transform: [
      markdownJoinerTransform(),
      smoothStream({
        delayInMs: 20,
        chunking: "line",
      }),
    ],
  });

  // Report usage when available
  void result.usage.then((usage) => {
    context.reportUsage("answerQuestion", usage);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-return
  return result as any;
};
