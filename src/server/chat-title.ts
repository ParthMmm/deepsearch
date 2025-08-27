import { generateText, type UIMessage } from "ai";
import { model } from "~/server/model";
import { messageToString } from "~/lib/chat-utils";

export const generateChatTitle = async (
  messages: UIMessage[],
): Promise<string> => {
  const { text } = await generateText({
    model,
    system: `You are a chat title generator.
      You will be given a chat history, and you will need to generate a title for the chat.
      The title should be a single sentence that captures the essence of the chat.
      The title should be no more than 50 characters.
      The title should be in the same language as the chat history.
      Do not include quotes or any special formatting.`,
    prompt: `Here is the chat history:

      ${messages.map((m) => messageToString(m)).join("\n")}
    `,
  });

  return text.trim();
};
