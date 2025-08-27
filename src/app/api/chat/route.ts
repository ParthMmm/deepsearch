import type { UIMessage } from "ai";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { auth } from "~/server/auth";
import { createId } from "legid";
import {
  checkRateLimit,
  RateLimitError,
  checkGlobalRateLimit,
  recordRateLimit,
  type RateLimitConfig,
} from "~/server/rate-limit";
import {
  appendStreamId,
  getChat,
  getStreamIds,
  upsertChat,
} from "~/server/chat";
import { generateChatTitle } from "~/server/chat-title";
import { getLocationHints } from "~/server/geolocation";
import Langfuse from "langfuse";
import { env } from "~/env";
import { streamFromDeepSearch } from "~/deep-search";
import type { OurMessageAnnotation } from "~/system-context";
import { createResumableStreamContext } from "resumable-stream/ioredis";
import { after } from "next/server";
import { Redis } from "ioredis";

export const maxDuration = 60;

const langfuse = new Langfuse({
  environment: env.NODE_ENV,
});

const streamContext = createResumableStreamContext({
  waitUntil: after,
  publisher: new Redis(env.REDIS_URL),
  subscriber: new Redis(env.REDIS_URL),
});

export async function POST(request: Request) {
  const session = await auth();

  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Get user location context
  const locationHints = getLocationHints(request);

  const body = (await request.json()) as {
    messages: Array<UIMessage>;
    chatId: string;
    isNewChat?: boolean;
  };

  const trace = langfuse.trace({
    name: "chat",
    userId: session.user.id,
  });

  // Global rate limit configuration - configurable via environment variables
  const globalRateLimitConfig: RateLimitConfig = {
    maxRequests: env.GLOBAL_RATE_LIMIT_REQUESTS,
    windowMs: env.GLOBAL_RATE_LIMIT_WINDOW_MS,
    keyPrefix: "global",
    maxRetries: env.GLOBAL_RATE_LIMIT_RETRIES,
  };

  // Check global rate limit first
  const globalRateLimitSpan = trace.span({
    name: "global-rate-limit-check",
    input: { config: globalRateLimitConfig },
  });

  try {
    const globalRateLimitCheck = await checkGlobalRateLimit(
      globalRateLimitConfig,
    );

    if (!globalRateLimitCheck.allowed) {
      console.log("Global rate limit exceeded, waiting for reset...");
      const isAllowed = await globalRateLimitCheck.retry();

      if (!isAllowed) {
        globalRateLimitSpan.end({
          output: {
            success: false,
            error: "Global rate limit exceeded after retries",
          },
        });
        return new Response(
          JSON.stringify({
            error: "Global rate limit exceeded",
            message:
              "Too many requests across all users. Please try again later.",
          }),
          {
            status: 429,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
    }

    // Record the global rate limit request
    await recordRateLimit(globalRateLimitConfig);

    globalRateLimitSpan.end({
      output: { success: true, message: "Global rate limit check passed" },
    });
  } catch (error) {
    globalRateLimitSpan.end({
      output: {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });
    console.error("Global rate limit check failed:", error);
    // Continue with request if global rate limit fails (fail open)
  }

  // Check user rate limit
  const rateLimitSpan = trace.span({
    name: "user-rate-limit-check",
    input: { userId: session.user.id },
  });

  try {
    await checkRateLimit(session.user.id);
    rateLimitSpan.end({
      output: { success: true, message: "User rate limit check passed" },
    });
  } catch (error) {
    rateLimitSpan.end({
      output: {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });

    if (error instanceof RateLimitError) {
      return new Response(
        JSON.stringify({
          error: "Rate limit exceeded",
          message: error.message,
          requestCount: error.requestCount,
          limit: error.limit,
        }),
        {
          status: 429,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    // Re-throw other errors
    throw error;
  }

  const streamId = await createId();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const { messages, chatId, isNewChat = false } = body;

      // chatId is now always provided, use isNewChat to determine behavior
      const finalChatId = chatId;

      // Update trace with sessionId now that we have the chatId
      trace.update({
        sessionId: finalChatId,
      });

      // Start title generation in parallel for new chats
      let titlePromise: Promise<string>;
      if (isNewChat && messages.length > 0) {
        // Generate title in parallel with streaming
        titlePromise = generateChatTitle(messages);
      } else {
        // For existing chats, no need to generate title
        titlePromise = Promise.resolve("");
      }

      // Create/update chat in database before streaming starts
      const upsertChatSpan = trace.span({
        name: "upsert-chat-initial",
        input: {
          userId: session.user.id,
          chatId: finalChatId,
          title: isNewChat ? "Generating..." : undefined,
          messageCount: messages.length,
          isNewChat,
        },
      });

      try {
        await upsertChat({
          userId: session.user.id,
          chatId: finalChatId,
          title: isNewChat ? "Generating..." : undefined,
          messages,
        });

        upsertChatSpan.end({
          output: {
            success: true,
            operation: isNewChat ? "created" : "updated",
          },
        });

        // Record this new stream so we can resume later
        await appendStreamId({ chatId: finalChatId, streamId });

        // Send immediate NEW_CHAT_CREATED event for new chats
        if (isNewChat) {
          writer.write({
            type: "data-newChatCreated",
            data: {
              type: "NEW_CHAT_CREATED",
              chatId: finalChatId,
              title: "Generating...",
            },
            transient: true,
          });
        }
      } catch (error) {
        upsertChatSpan.end({
          output: {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          },
        });

        console.error("Failed to create chat:", error);
        throw new Error("Failed to create chat");
      }

      // Accumulate annotations during streaming
      const accumulatedAnnotations: OurMessageAnnotation[] = [];

      // 1. Wait for the result
      const result = await streamFromDeepSearch({
        messages,
        langfuseTraceId: trace.id,
        locationHints,
        writeMessageAnnotation: (annotation: OurMessageAnnotation) => {
          // Store annotation for later persistence
          accumulatedAnnotations.push(annotation);
          // Send to client via data stream
          writer.write({
            type: "data-annotation",
            data: annotation,
          });
        },
        onFinish: async (event: { text: string; annotations?: unknown }) => {
          // Handle onFinish logic for persistence after streaming is complete
          const persistenceSpan = trace.span({
            name: "persist-complete-conversation",
            input: {
              userId: session.user.id,
              chatId: finalChatId,
              messageCount: messages.length,
            },
          });

          try {
            // Prepare assistant message with parts (including annotation data parts)
            const messageParts = [
              { type: "text" as const, text: event.text },
              ...accumulatedAnnotations.map(annotation => ({
                type: "data-annotation" as const,
                data: annotation,
              })),
            ];

            const assistantMessage: UIMessage = {
              id: crypto.randomUUID(),
              role: "assistant" as const,
              parts: messageParts,
            };

            // Build complete conversation
            const completeMessages: UIMessage[] = [
              ...messages,
              assistantMessage,
            ];

            // Resolve the generated title (if any)
            const generatedTitle = await titlePromise;

            // Save the complete conversation to database
            await upsertChat({
              userId: session.user.id,
              chatId: finalChatId,
              ...(generatedTitle ? { title: generatedTitle } : {}),
              messages: completeMessages,
            });

            persistenceSpan.end({
              output: {
                success: true,
                assistantResponseLength: event.text.length,
                totalMessages: completeMessages.length,
              },
            });

            // Send title update for new chats
            if (isNewChat && generatedTitle) {
              writer.write({
                type: "data-chatTitleUpdated",
                data: {
                  type: "CHAT_TITLE_UPDATED",
                  chatId: finalChatId,
                  title: generatedTitle,
                },
                transient: true,
              });
            }
          } catch (error) {
            persistenceSpan.end({
              output: {
                success: false,
                error: error instanceof Error ? error.message : "Unknown error",
              },
            });

            console.error("Failed to persist complete conversation:", error);
            // Don't throw here - streaming already completed successfully
          }
        },
      });

      // 2. Once the result is ready, merge it into the data stream
      if (typeof result === "string") {
        // Handle string result (evaluation mode)
        // For evaluation/string mode, we'll create a simple text response
        writer.write({
          type: "text-delta",
          delta: result,
          id: crypto.randomUUID(),
        });
      } else {
        // Handle StreamTextResult (production mode)
        writer.merge(result.toUIMessageStream());
      }
    },
    onError: (e) => {
      console.error(e);
      return "Oops, an error occured!";
    },
  });

  // TODO: Re-implement resumable streaming for AI SDK v5
  // For now, return the stream directly without resumable functionality
  return createUIMessageStreamResponse({ stream });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const chatId = searchParams.get("chatId");

  const session = await auth();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (!chatId) {
    return new Response("chatId is required", { status: 400 });
  }

  const chat = await getChat({ chatId, userId: session.user.id });

  if (!chat) {
    return new Response("Chat not found", { status: 404 });
  }

  const { mostRecentStreamId, streamIds } = await getStreamIds({ chatId });

  if (!streamIds.length) {
    return new Response("No streams found", { status: 404 });
  }

  if (!mostRecentStreamId) {
    return new Response("No recent stream found", { status: 404 });
  }

  const emptyStream = createUIMessageStream({
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    execute: () => {},
  });

  // TODO: Re-implement resumable streaming for GET endpoint in AI SDK v5
  // For now, check for existing messages and return appropriate stream
  
  const mostRecentMessage = chat.messages.at(-1);

  if (!mostRecentMessage || mostRecentMessage.role !== "assistant") {
    console.log("No recent assistant message, returning empty stream");
    return createUIMessageStreamResponse({ stream: emptyStream });
  }

  const streamWithMessage = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({
        type: "data-appendMessage",
        data: {
          type: "append-message",
          message: JSON.stringify(mostRecentMessage),
        },
        transient: true,
      });
    },
  });

  console.log("RESUMABLE STREAMING NOT YET IMPLEMENTED FOR v5 - returning message stream");
  return createUIMessageStreamResponse({ stream: streamWithMessage });
}
