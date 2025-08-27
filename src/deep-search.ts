import type {
  UIMessage,
  StreamTextResult,
} from "ai";
import { runAgentLoop } from "~/run-agent-loop";
import type { OurMessageAnnotation } from "~/system-context";
import type { LocationHints } from "~/server/geolocation";

export const streamFromDeepSearch = async (opts: {
  messages: UIMessage[];
  onFinish?: (event: { text: string; annotations?: unknown }) => void | Promise<void>;
  langfuseTraceId: string;
  writeMessageAnnotation?: (annotation: OurMessageAnnotation) => void;
  locationHints?: LocationHints;
}): Promise<StreamTextResult<Record<string, never>, string> | string> => {
  // Run the agent loop with full conversation history, passing onFinish callback through
  return runAgentLoop(opts.messages, opts.langfuseTraceId, opts.writeMessageAnnotation, opts.onFinish, opts.locationHints);
};

export async function askDeepSearch(messages: UIMessage[]) {
  const result = await streamFromDeepSearch({
    messages,
    onFinish: () => {
      // Stub function for evaluation - no persistence needed
    },
    langfuseTraceId: "evaluation-trace",
    writeMessageAnnotation: () => {
      // No-op function for evaluation - we don't need progress tracking
    },
  });

  // Handle both string and StreamTextResult return types
  if (typeof result === 'string') {
    return result;
  }

  // Consume the stream - without this,
  // the stream will never finish
  await result.consumeStream();

  return await result.text;
}