Of course. Based on the video transcript, here is a condensed, step-by-step guide for migrating from Vercel's AI SDK v4 to v5, as demonstrated in the "AI Hero" project.

### Migration Guide: AI SDK v4 to v5

This guide summarizes the key changes and actions required for the migration.

#### 1. Update Dependencies

First, update your packages to the V5 beta versions.

- **Install new packages:**
  ```bash
  pmpm add ai@beta ai-sdk-google@beta ai-sdk-react@beta
  ```
- **Handle Peer Dependencies:** The new `ai` package may require a specific version of `zod`. If you see a peer dependency warning, install the required version.
  ```bash
  pmpm add zod@3.25.0 // Or the version specified in the error
  ```
- **Restart Server:** After installing new packages, it's a good practice to restart your TypeScript server to recognize the new types.

#### 2. Core Type Changes: `Message` to `UIMessage`

The fundamental `Message` type has been changed and enriched.

- **Replace `Message` with `UIMessage`:** Search your project for `Message` (imported from `ai`) and replace it with `UIMessage`.
- **`message.content` is Removed:** The `message.content` string property no longer exists. All content is now stored in the `message.parts` array.
- **Create a Utility Function:** To easily get a string representation of a message for things like creating titles or system prompts, create a helper function. [3:17]

  ```typescript
  // src/lib/utils.ts
  import { UIMessage } from "ai";

  export const messageToString = (message: UIMessage): string => {
    return message.parts
      .filter((part) => part.type === "text")
      .map((part) => (part as { type: "text"; value: string }).value)
      .join("");
  };
  ```

#### 3. Backend (API Route) Updates

The API route for handling chat streaming has significant changes.

- **New Streaming Response:** `createDataStreamResponse` is deprecated. The new pattern is to use `createUIMessageStream` and `createUIMessageStreamResponse`. [5:02]

  ```typescript
  // src/app/api/chat/route.ts
  import { createUIMessageStream, createUIMessageStreamResponse } from "ai";

  // ... inside your POST function
  const stream = createUIMessageStream(/* ... options ... */);
  return createUIMessageStreamResponse(stream);
  ```

- **`onFinish` Callback Moves:** The `onFinish` callback, used for actions like saving the chat to a database, now belongs on the options object for `createUIMessageStream` itself, not on a nested function call. [6:00, 8:58]
  - The `onFinish` callback now receives the **complete, updated message history** (`UIMessage[]`), making manual message merging unnecessary. The `appendResponseMessages` function is no longer needed. [8:04]
  ```typescript
  // Old way in onFinish was complex
  // New way:
  const stream = createUIMessageStream({
    // ... other options
    onFinish: ({ messages }) => {
      // 'messages' is the full, final conversation history
      await upsertChat(chatId, messages);
    },
  });
  ```

#### 4. The Biggest Change: `annotations` and `data` become Data Parts

The concepts of `message.annotations` and the separate `data` stream are now unified into strongly-typed `message.parts`. [9:19, 10:00]

1.  **Define a Custom Message Type:** Create a new type that extends `UIMessage` with definitions for your application-specific data parts. [11:10]

    ```typescript
    // src/lib/types.ts
    import { UIMessage } from 'ai';

    // Define the shapes of your custom data
    type Action = { title: string; ... };
    type Sources = { ... }[];

    // Create the custom message type
    export type OurMessage = UIMessage<
      never,
      {
        newAction?: Action;
        sources?: Sources;
        usage?: { totalTokens: number };
        newChatCreated?: { chatId: string }; // Formerly sent via data stream
      }
    >;
    ```

2.  **Use the Custom Type:** Apply this type to `createUIMessageStream` (backend) and `useChat` (frontend) to get type safety.
3.  **Send Data from the Backend:** Use the `writer.write()` function to send your custom data parts. The keys (`newAction`, `sources`, etc.) are now type-checked. [13:33, 15:05]

    ```typescript
    // writer comes from createUIMessageStream's setup
    writer.write({
      data: { sources: foundSources },
    });

    writer.write({
      data: { newAction: nextAction },
    });
    ```

4.  **Transient Parts:** For data you want on the client but _don't_ want to persist in the message history (like a `newChatCreated` event), mark it as transient. [21:44]
    ```typescript
    writer.write({
      data: { newChatCreated: { chatId } },
      transient: true,
    });
    ```
5.  **Update Parts in Place:** To update a part instead of appending duplicates (e.g., for token usage), give it a static `id`. The SDK will then upsert the part with that ID. [18:51]

    ```typescript
    const USAGE_PART_ID = "usage-data-part";

    writer.write({
      id: USAGE_PART_ID,
      data: { usage: { totalTokens } },
    });
    ```

#### 5. Frontend (`useChat` Hook) Updates

The `useChat` hook has been simplified, giving you more control.

- **State Management:**
  - `isLoading` is removed. Use `status === 'streaming'` instead. [22:11]
  - `input` and `handleInputChange` are removed. Manage the input's state yourself with `useState`. [22:29]
- **Sending Messages:**
  - `handleSubmit` is removed. Call the `sendMessage` function directly from your own form submission handler. [22:43]
- **Configuration:**
  - The `body` property is removed. To pass extra data like a `chatId`, use the new `transport` property. [23:14]
  - The `initialMessages` prop has been renamed to `messages`. [23:45]
- **Handling Custom Data:**
  - The `data` array is gone. Use the new `onData` callback, which receives your strongly-typed data parts. [20:39]

**Example `useChat` Implementation:**

```tsx
// Chat.tsx
const [input, setInput] = useState("");
const { messages, status, sendMessage } = useChat<OurMessage>({
  // Use your custom type
  transport: new DefaultChatTransport({
    // New transport property
    body: { chatId },
  }),
  onData: (dataPart) => {
    // New onData callback
    if (dataPart.type === "data/newChatCreated") {
      // Logic for new chat
    }
  },
});

const isLoading = status === "streaming";

const handleSubmit = (e: React.FormEvent) => {
  e.preventDefault();
  sendMessage({ text: input }); // Send message directly
  setInput(""); // Clear your own state
};
```

#### 6. Other Miscellaneous API Changes

- **Usage Reporting:** The property names in the usage object have changed. [24:19]
  - `promptTokens` -> `inputTokens`
  - `completionTokens` -> `outputTokens`
