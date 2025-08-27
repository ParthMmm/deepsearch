import type { UIMessage } from "ai";
import { eq, and, desc } from "drizzle-orm";
import { db } from "./db";
import { chats, messages, streams } from "./db/schema";

export const upsertChat = async (opts: {
  userId: string;
  chatId: string;
  title?: string;
  messages: UIMessage[];
}) => {
  const { userId, chatId, title, messages: inputMessages } = opts;

  return await db.transaction(async (tx) => {
    // Check if chat exists and belongs to the user
    const existingChat = await tx.query.chats.findFirst({
      where: eq(chats.id, chatId),
    });

    if (existingChat && existingChat.userId !== userId) {
      throw new Error("Chat not found");
    }

    // Upsert the chat
    if (existingChat) {
      // Update existing chat (only update title if provided)
      if (title !== undefined) {
        await tx.update(chats).set({ title }).where(eq(chats.id, chatId));
      }
    } else {
      // Create new chat
      await tx.insert(chats).values({
        id: chatId,
        title: title ?? "New Chat",
        userId,
      });
    }

    // Delete existing messages for this chat
    await tx.delete(messages).where(eq(messages.chatId, chatId));

    // Insert new messages
    if (inputMessages.length > 0) {
      const messageRows = inputMessages.map((message, index) => ({
        chatId,
        order: index + 1,
        content: "", // Empty content for v5 compatibility
        parts: (message as { parts?: unknown }).parts ?? null,
        annotations: (message as { annotations?: unknown }).annotations ?? null,
        role: message.role,
      }));

      await tx.insert(messages).values(messageRows);
    }

    return chatId;
  });
};

export const getChat = async ({
  chatId,
  userId,
}: {
  chatId: string;
  userId: string;
}) => {
  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: {
      messages: {
        orderBy: [messages.order],
      },
    },
  });

  if (!chat) {
    return null;
  }

  // Transform database messages to AI SDK Message format
  const transformedMessages: UIMessage[] = chat.messages.map((msg) => ({
    id: msg.id,
    role: msg.role as "user" | "assistant" | "system",
    parts: msg.parts as UIMessage["parts"],
  }));

  return {
    id: chat.id,
    title: chat.title,
    userId: chat.userId,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    messages: transformedMessages,
  };
};

export const getChats = async (userId: string) => {
  const userChats = await db.query.chats.findMany({
    where: eq(chats.userId, userId),
    orderBy: [desc(chats.updatedAt)],
    columns: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return userChats;
};

export const appendStreamId = async (opts: {
  chatId: string;
  streamId: string;
}): Promise<void> => {
  const { chatId, streamId } = opts;

  await db.insert(streams).values({
    id: streamId,
    chatId,
  });
};

/**
 * Get the IDs of all streams for a given chat.
 */
export const getStreamIds = async (opts: {
  chatId: string;
}): Promise<{
  streamIds: string[];
  mostRecentStreamId: string | undefined;
}> => {
  const { chatId } = opts;

  const streamResult = await db.query.streams.findMany({
    where: eq(streams.chatId, chatId),
    orderBy: (streams, { desc }) => [desc(streams.createdAt)],
  });

  return {
    streamIds: streamResult.map((stream) => stream.id),
    mostRecentStreamId: streamResult[0]?.id,
  };
};
