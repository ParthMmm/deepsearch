# Vercel AI SDK v4 to v5 Migration Guide

## 1. Package Updates

```bash
# Install v5 packages
npm add ai@beta @ai-sdk/google@beta @ai-sdk/react@beta
# May need to update zod to match peer dependencies
npm add zod@latest
```

## 2. Type Changes

### Message Types

- **v4:** `Message` → **v5:** `UIMessage`
- Import from `ai` package: `import { UIMessage } from 'ai'`

### Custom Message Type with Data Parts

```typescript
// Define custom message type with data parts
type OurMessage = UIMessage<
  never,
  {
    newAction?: Action;
    sources?: Sources[];
    usage?: { totalTokens: number };
    newChatCreated?: { chatId: string };
  }
>;
```

## 3. Message Content Changes

### No More `message.content`

- **v4:** `message.content` (string)
- **v5:** `message.parts` (array)

### Helper Function for String Conversion

```typescript
function messageToString(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}
```

## 4. Stream Handling

### Response Creation

**v4:**

```typescript
const dataStream = createDataStreamResponse();
// ... streaming logic
return dataStream.response;
```

**v5:**

```typescript
const stream = createUIMessageStream({
  // options
  onFinish: ({ messages }) => {
    // Handle completion
  },
});
return createUIMessageStreamResponse(stream);
```

### Data Writing

**v4:**

```typescript
dataStream.writeData({ type: "something" });
dataStream.writeMessageAnnotation({ sources });
```

**v5:**

```typescript
writer.write({
  type: "data-sources",
  data: sources,
});
writer.write({
  type: "data-newChatCreated",
  data: { chatId },
  transient: true, // Won't be persisted
});
```

## 5. Annotations → Parts Migration

### Database/Schema Changes

- Remove `annotations` column/field
- Everything now stored in `parts`

### Reading Custom Data

**v4:**

```typescript
const lastAnnotation = message.annotations?.findLast((a) => a.type === "usage");
```

**v5:**

```typescript
const usagePart = message.parts.find((part) => part.type === "data-usage");
```

### Singleton Parts with IDs

```typescript
// Use consistent ID to update same part instead of appending
writer.write({
  type: "data-usage",
  id: usageDataPartId, // Same ID overwrites previous
  data: { totalTokens: 100 },
});
```

## 6. Frontend Changes (React)

### useChat Hook Updates

**v4:**

```typescript
const { messages, input, handleSubmit, isLoading } = useChat({
  initialMessages,
  body: { chatId },
});
```

**v5:**

```typescript
const { messages, sendMessage, status } = useChat<OurMessage>({
  messages: initialMessages,
  transport: new DefaultChatTransport({
    body: { chatId },
  }),
  onData: (dataPart) => {
    if (dataPart.type === "data-newChatCreated") {
      // Handle custom data
    }
  },
});

// Manual input state management
const [input, setInput] = useState("");
const isLoading = status === "streaming";
```

### Submit Handling

```typescript
const handleSubmit = () => {
  sendMessage({ text: input });
  setInput("");
};
```

## 7. Model Messages

- Before sending UIMessages to LLM, convert them:

```typescript
import { convertToModelMessages } from "ai";
const modelMessages = convertToModelMessages(uiMessages);
```

## 8. Usage Property Changes

- `usage.promptTokens` → `usage.inputTokens`
- `usage.completionTokens` → `usage.outputTokens`
- New: `usage.cachedInputTokens` (for prompt caching)

## 9. Stream Writer Type

```typescript
type WriteMessagePart = UIMessageStreamWriter<OurMessage>["write"];
// Pass this type through functions that need to write to stream
```

## 10. Key Removals

- No more `createDataStreamResponse`
- No more `appendResponseMessages`
- No more `message.annotations`
- No more `message.content`
- No manual `input`/`handleSubmit` in useChat

## Quick Checklist

- [ ] Update packages to @beta versions
- [ ] Replace `Message` with `UIMessage` types
- [ ] Create custom message type with data parts
- [ ] Add `messageToString` helper function
- [ ] Update stream creation to use `createUIMessageStream`
- [ ] Move `onFinish` to stream options
- [ ] Replace annotations with data parts
- [ ] Update database schema (remove annotations)
- [ ] Update frontend to use new useChat API
- [ ] Add manual input state management
- [ ] Update usage property names
- [ ] Test streaming and data parts functionality
