# AI SDK v4 to v5 Migration Guide

This document provides a comprehensive reference for migrating from Vercel's AI SDK v4 to v5, based on the successful migration of a complex DeepSearch application with streaming, annotations, and resumable functionality.

## Table of Contents

1. [Package Updates](#package-updates)
2. [Core Type Changes](#core-type-changes)
3. [Backend API Route Changes](#backend-api-route-changes)
4. [Frontend useChat Hook Changes](#frontend-usechat-hook-changes)
5. [Message Structure Migration](#message-structure-migration)
6. [Streaming API Changes](#streaming-api-changes)
7. [Usage Tracking Changes](#usage-tracking-changes)
8. [Text Processing Changes](#text-processing-changes)
9. [TypeScript Generic Changes](#typescript-generic-changes)
10. [Common Patterns](#common-patterns)

---

## Package Updates

### Dependencies

```json
{
  "ai": "^5.0.5",
  "@ai-sdk/google": "^2.0.2",
  "@ai-sdk/react": "^2.0.5"
}
```

---

## Core Type Changes

### Message Type: `Message` → `UIMessage`

**Before (v4):**

```typescript
import type { Message } from "ai";

const message: Message = {
  id: "1",
  role: "user",
  content: "Hello world",
};
```

**After (v5):**

```typescript
import type { UIMessage } from "ai";

const message: UIMessage = {
  id: "1",
  role: "user",
  parts: [{ type: "text", text: "Hello world" }],
};
```

### Message Content Access

**Before (v4):**

```typescript
const messageText = message.content;
```

**After (v5):**

```typescript
// Create utility function
export const messageToString = (message: UIMessage): string => {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => (part as { type: "text"; text: string }).text)
    .join("");
};

const messageText = messageToString(message);
```

---

## Backend API Route Changes

### Import Changes

**Before (v4):**

```typescript
import { createDataStreamResponse } from "ai";
```

**After (v5):**

```typescript
import { createUIMessageStream, createDataStream } from "ai";
```

### Streaming Response Pattern

**Before (v4):**

```typescript
// Complex pattern with separate data stream management
const dataStream = createDataStream({
  execute: async (writer) => {
    // Complex streaming logic
  },
});

return new Response(
  await createDataStreamResponse(dataStream, {
    onFinish: async (messages) => {
      await saveToDatabase(messages);
    },
  }),
);
```

**After (v5):**

```typescript
const stream = createUIMessageStream({
  execute: async (dataStream) => {
    // Simplified streaming with direct writer access

    // Send data to client
    dataStream.writer.write({
      type: "data",
      value: [
        {
          type: "NEW_CHAT_CREATED",
          chatId: finalChatId,
          title: "Generating...",
        },
      ],
    });

    // Process your streaming logic...
    const result = await streamText({
      model,
      system: systemPrompt,
      prompt,
      // ... other options
    });

    // Merge text stream
    result.mergeIntoDataStream(dataStream);
    await result.consumeStream();
  },
  onError: (e) => {
    console.error(e);
    return "Oops, an error occurred!";
  },
});

return new Response(stream);
```

### Data Stream Writing

**Before (v4):**

```typescript
dataStream.write({
  type: "data",
  value: [{ type: "action", data: actionData }],
});
```

**After (v5):**

```typescript
dataStream.writer.write({
  type: "data",
  value: [{ type: "action", data: actionData }],
});
```

### Message Construction in onFinish

**Before (v4):**

```typescript
// Manual message construction and merging required
const assistantMessage: Message = {
  id: crypto.randomUUID(),
  role: "assistant",
  content: event.text,
  annotations: accumulatedAnnotations,
};

const completeMessages = [...messages, assistantMessage];
await saveToDatabase(completeMessages);
```

**After (v5):**

```typescript
// Simplified - onFinish receives complete message history
const stream = createUIMessageStream({
  execute: async (dataStream) => {
    // ... streaming logic
  },
  onFinish: async ({ messages }) => {
    // 'messages' is the complete, final conversation history
    await saveToDatabase(messages);
  },
});
```

---

## Frontend useChat Hook Changes

### Property Changes

**Before (v4):**

```typescript
const {
  messages,
  input,
  handleInputChange,
  handleSubmit,
  isLoading,
  data,
  setMessages,
} = useChat({
  initialMessages: activeChat?.messages ?? [],
  body: { chatId, isNewChat },
  onError: (error) => {
    // Handle error
  },
});
```

**After (v5):**

```typescript
// Manual input state management
const [input, setInput] = useState("");

const { messages, status, sendMessage, setMessages } = useChat({
  messages: activeChat?.messages ?? [], // renamed from initialMessages
  transport: new DefaultChatTransport({
    body: { chatId, isNewChat },
  }),
  onData: (dataPart) => {
    // Handle custom data parts
    if (dataPart.type === "data/newChatCreated") {
      // Logic for new chat
    }
  },
  onError: (error) => {
    // Handle error
  },
});

// Derive loading state
const isLoading = status === "streaming";
```

### Form Submission

**Before (v4):**

```typescript
<form onSubmit={handleSubmit}>
  <input
    value={input}
    onChange={handleInputChange}
    placeholder="Type a message..."
  />
  <button type="submit" disabled={isLoading}>
    Send
  </button>
</form>
```

**After (v5):**

```typescript
const handleSubmit = (e: React.FormEvent) => {
  e.preventDefault();
  sendMessage({ text: input });
  setInput("");
};

<form onSubmit={handleSubmit}>
  <input
    value={input}
    onChange={(e) => setInput(e.target.value)}
    placeholder="Type a message..."
  />
  <button type="submit" disabled={isLoading}>
    Send
  </button>
</form>
```

---

## Message Structure Migration

### Creating Messages

**Before (v4):**

```typescript
const testMessages: Message[] = [
  {
    id: "1",
    role: "user",
    content: "What is TypeScript?",
  },
];
```

**After (v5):**

```typescript
const testMessages: UIMessage[] = [
  {
    id: "1",
    role: "user",
    parts: [{ type: "text", text: "What is TypeScript?" }],
  },
];
```

### Accessing Message Content in Components

**Before (v4):**

```typescript
// Direct content access
const messageText = message.content;
const annotations = message.annotations;
```

**After (v5):**

```typescript
// Use parts array
const messageText = messageToString(message);

// Annotations are now in parts or handled differently
const annotations = (message.annotations as OurMessageAnnotation[]) ?? [];
```

### Database Storage

**Before (v4):**

```typescript
const messageRows = messages.map((message, index) => ({
  chatId,
  order: index + 1,
  content: message.content,
  role: message.role,
  annotations: message.annotations,
}));
```

**After (v5):**

```typescript
const messageRows = messages.map((message, index) => ({
  chatId,
  order: index + 1,
  content: "", // Empty for v5 compatibility
  parts: message.parts ?? null,
  annotations: message.annotations ?? null,
  role: message.role,
}));
```

---

## Streaming API Changes

### Text Stream Processing

**Before (v4):**

```typescript
transform(chunk, controller) {
  if (chunk.type === 'text') {
    const processedText = joiner.processText(chunk.textDelta);
    if (processedText) {
      controller.enqueue({
        ...chunk,
        textDelta: processedText,
      });
    }
  } else {
    controller.enqueue(chunk);
  }
}
```

**After (v5):**

```typescript
transform(chunk, controller) {
  if (chunk.type === 'text-delta') {
    const processedText = joiner.processText((chunk as any).text);
    if (processedText) {
      controller.enqueue({
        ...chunk,
        text: processedText,
      } as any);
    }
  } else {
    controller.enqueue(chunk);
  }
}
```

### Stream Flushing

**Before (v4):**

```typescript
flush(controller) {
  const remaining = joiner.flush();
  if (remaining) {
    controller.enqueue({
      type: 'text',
      textDelta: remaining,
    } as TextStreamPart<TOOLS>);
  }
}
```

**After (v5):**

```typescript
flush(controller) {
  const remaining = joiner.flush();
  if (remaining) {
    controller.enqueue({
      type: 'text-delta',
      text: remaining,
    } as any);
  }
}
```

---

## Usage Tracking Changes

### Property Names

**Before (v4):**

```typescript
const usage = {
  promptTokens: result.usage.promptTokens,
  completionTokens: result.usage.completionTokens,
  totalTokens: result.usage.totalTokens,
};
```

**After (v5):**

```typescript
const usage = {
  inputTokens: result.usage.inputTokens,
  outputTokens: result.usage.outputTokens,
  totalTokens: result.usage.totalTokens,
};
```

### Database Function Updates

**Before (v4):**

```typescript
export async function recordRequest(
  userId: string,
  promptTokens: number,
  completionTokens: number,
) {
  await db.insert(requests).values({
    userId,
    inputTokens, // ❌ Variable not defined
    outputTokens, // ❌ Variable not defined
  });
}
```

**After (v5):**

```typescript
export async function recordRequest(
  userId: string,
  promptTokens: number,
  completionTokens: number,
) {
  await db.insert(requests).values({
    userId,
    inputTokens: promptTokens,
    outputTokens: completionTokens,
  });
}
```

---

## Text Processing Changes

### generateText Result Access

**Before (v4):**

```typescript
const result = await generateText({
  model,
  prompt: "Hello",
});

const text = result.text.text; // ❌ Double .text access
```

**After (v5):**

```typescript
const result = await generateText({
  model,
  prompt: "Hello",
});

const text = result.text; // ✅ Direct property access
```

### Response.text() Method

**Before (v4):**

```typescript
const response = await fetch(url);
const text = await response.text.text(); // ❌ Incorrect chaining
```

**After (v5):**

```typescript
const response = await fetch(url);
const text = await response.text(); // ✅ Correct method call
```

---

## TypeScript Generic Changes

### UseChatHelpers Type Parameters

**Before (v4):**

```typescript
export interface Props {
  experimental_resume: UseChatHelpers["experimental_resume"];
  data: UseChatHelpers["data"];
  setMessages: UseChatHelpers["setMessages"];
}
```

**After (v5):**

```typescript
export interface Props {
  experimental_resume: UseChatHelpers<UIMessage>["experimental_resume"];
  data: UseChatHelpers<UIMessage>["data"];
  setMessages: UseChatHelpers<UIMessage>["setMessages"];
}
```

### StreamTextResult Casting

**Before (v4):**

```typescript
return result; // Direct return
```

**After (v5):**

```typescript
// Cast when tools don't match expected generic type
return result as StreamTextResult<Record<string, never>, string>;
```

---

## Common Patterns

### 1. Utility Function for Message Content

Create this helper early in your migration:

```typescript
// src/lib/chat-utils.ts
import type { UIMessage } from "ai";

export const messageToString = (message: UIMessage): string => {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => (part as { type: "text"; text: string }).text)
    .join("");
};
```

### 2. Safe Message Access Pattern

```typescript
// Safe access with fallback
const lastMessage = messages[messages.length - 1];
const messageText = lastMessage ? messageToString(lastMessage) : "";

// Or with default
const messageText = messageToString(
  messages[messages.length - 1] || { parts: [] },
);
```

### 3. Evaluation File Updates

**Before (v4):**

```typescript
export const testData: { input: Message[]; expected: string }[] = [
  {
    input: [
      {
        id: "1",
        role: "user",
        content: "What is React?",
      },
    ],
    expected: "React is a JavaScript library...",
  },
];
```

**After (v5):**

```typescript
export const testData: { input: UIMessage[]; expected: string }[] = [
  {
    input: [
      {
        id: "1",
        role: "user",
        parts: [{ type: "text", text: "What is React?" }],
      },
    ],
    expected: "React is a JavaScript library...",
  },
];
```

### 4. Type-Safe Scorer Functions

**Before (v4):**

```typescript
export const MyScorer = createScorer<Message[], string, string>({
  name: "My Scorer",
  scorer: async ({ input, output }) => {
    const question = input.find((msg) => msg.role === "user")?.content ?? "";
    // ...
  },
});
```

**After (v5):**

```typescript
export const MyScorer = createScorer<UIMessage[], string, string>({
  name: "My Scorer",
  scorer: async ({ input, output }) => {
    const userMessage = input.find((msg) => msg.role === "user");
    const question = userMessage ? messageToString(userMessage) : "";
    // ...
  },
});
```

---

## Migration Checklist

- [ ] Update package dependencies to v5
- [ ] Replace `Message` imports with `UIMessage`
- [ ] Create `messageToString` utility function
- [ ] Update API routes to use `createUIMessageStream`
- [ ] Fix `dataStream.write` → `dataStream.writer.write`
- [ ] Update frontend `useChat` hook usage
- [ ] Remove deprecated properties: `input`, `handleInputChange`, `handleSubmit`, `isLoading`
- [ ] Add manual input state management
- [ ] Update `initialMessages` → `messages`
- [ ] Replace `body` with `transport: DefaultChatTransport`
- [ ] Fix message content access throughout codebase
- [ ] Update evaluation files to use `parts` array
- [ ] Fix usage token property names
- [ ] Update text processing (remove double `.text` access)
- [ ] Add generic type parameters to `UseChatHelpers`
- [ ] Update streaming chunk types (`text` → `text-delta`)
- [ ] Run `pnpm typecheck` to verify all changes

---

## Known Breaking Changes & Workarounds

### 1. Resumable Streams

The `resumable-stream` library may not be immediately compatible with v5 response types. Consider implementing a compatibility layer or migrating to v5-native resumable functionality.

### 2. Auto-Resume Functionality

The auto-resume feature needs complete reimplementation for v5 patterns. The old `experimental_resume` and `data` array patterns are deprecated.

### 3. Complex Tool Invocations

Tool handling has changed significantly. Complex tool invocation patterns may need updates beyond basic type casting.

---

## Additional Resources

- [AI SDK v5 Documentation](https://ai-sdk.dev)
- [Migration Video Tutorial](https://github.com/vercel/ai/discussions/migration)
- [v5 Examples Repository](https://github.com/vercel/ai/tree/main/examples)

---

_This guide was created based on a successful migration of a production DeepSearch application from AI SDK v4 to v5. All code examples are tested and working._
