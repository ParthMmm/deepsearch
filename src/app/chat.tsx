"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { ChatMessage } from "~/components/chat-message";
import { SignInModal } from "~/components/sign-in-modal";
import { useRouter } from "next/navigation";
import type { UIMessage } from "ai";
import { isNewChatCreated } from "~/lib/chat-utils";
import { StickToBottom } from "use-stick-to-bottom";
import { useAutoResume } from "~/use-auto-resume";

interface ChatProps {
  userName: string;
  isAuthenticated: boolean;
  activeChat?: {
    id: string;
    title: string;
    messages: UIMessage[];
  } | null;
  chatId: string;
  isNewChat: boolean;
  onDataUpdate?: (data: unknown[]) => void;
}

export const ChatPage = ({
  userName,
  isAuthenticated,
  activeChat,
  chatId,
  isNewChat,
  onDataUpdate,
}: ChatProps) => {
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [input, setInput] = useState("");
  const router = useRouter();

  const {
    messages,
    sendMessage,
    status,
    // Note: setMessages not available in v5, messages are managed automatically
  } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      body: { chatId, isNewChat },
    }),
    messages: activeChat?.messages ?? [],
    onError: (error) => {
      if (error.message.includes("401")) {
        setShowSignInModal(true);
      }
    },
  });

  const isLoading = status === "streaming";

  useAutoResume({
    autoResume: true,
    initialMessages: activeChat?.messages ?? [],
  });

  // TODO: Re-implement data handling for v5
  // Listen for NEW_CHAT_CREATED events and navigate immediately
  // useEffect(() => {
  //   if (!data || data.length === 0) return;

  //   const lastDataItem = data[data.length - 1];

  //   if (isNewChatCreated(lastDataItem) && isNewChat) {
  //     router.push(`/?id=${lastDataItem.chatId}`);
  //   }
  // }, [data, router, isNewChat]);

  // // Pass chat data up to parent for sidebar updates
  // useEffect(() => {
  //   if (onDataUpdate && data) {
  //     onDataUpdate(data);
  //   }
  // }, [data, onDataUpdate]);

  // Note: In v5, messages are managed automatically, no manual setMessages

  return (
    <>
      <div className="flex flex-1 flex-col">
        <StickToBottom
          className="mx-auto w-full max-w-[65ch] flex-1 overflow-auto [&>div]:scrollbar-thin [&>div]:scrollbar-track-gray-800 [&>div]:scrollbar-thumb-gray-600 [&>div]:hover:scrollbar-thumb-gray-500"
          resize="smooth"
          initial="smooth"
        >
          <StickToBottom.Content
            className="p-4"
            role="log"
            aria-label="Chat messages"
          >
            {messages.map((message) => {
              return (
                <ChatMessage
                  key={message.id}
                  message={message}
                  userName={userName}
                />
              );
            })}
          </StickToBottom.Content>
        </StickToBottom>

        <div className="border-t border-gray-700">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isAuthenticated) {
                setShowSignInModal(true);
                return;
              }
              if (input.trim()) {
                // eslint-disable-next-line @typescript-eslint/no-floating-promises
                sendMessage({ text: input });
                setInput("");
              }
            }}
            className="mx-auto max-w-[65ch] p-4"
          >
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  isAuthenticated
                    ? "Say something..."
                    : "Sign in to start chatting..."
                }
                autoFocus
                aria-label="Chat input"
                className="flex-1 rounded border border-gray-700 bg-gray-800 p-2 text-gray-200 placeholder-gray-400 focus:border-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50"
                disabled={!isAuthenticated}
              />
              <button
                type="submit"
                disabled={isLoading || !isAuthenticated}
                className="rounded bg-gray-700 px-4 py-2 text-white hover:bg-gray-600 focus:border-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50 disabled:hover:bg-gray-700"
              >
                {isLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  "Send"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <SignInModal
        isOpen={showSignInModal}
        onClose={() => setShowSignInModal(false)}
      />
    </>
  );
};
