"use client";

import { useState } from "react";
import { ChatSidebar } from "./chat-sidebar";
import { ChatPage } from "~/app/chat";
import type { UIMessage } from "ai";

interface Chat {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date | null;
}

interface ChatLayoutProps {
  initialChats: Chat[];
  userName: string;
  isAuthenticated: boolean;
  userImage?: string | null;
  activeChat?: {
    id: string;
    title: string;
    messages: UIMessage[];
  } | null;
  chatId: string;
  isNewChat: boolean;
}

export function ChatLayout({
  initialChats,
  userName,
  isAuthenticated,
  userImage,
  activeChat,
  chatId,
  isNewChat,
}: ChatLayoutProps) {
  const [chatData, setChatData] = useState<unknown[]>([]);

  return (
    <div className="flex h-screen bg-gray-950">
      <ChatSidebar
        initialChats={initialChats}
        isAuthenticated={isAuthenticated}
        userImage={userImage}
        currentChatId={chatId}
        chatData={chatData}
      />
      <ChatPage
        key={chatId}
        userName={userName}
        isAuthenticated={isAuthenticated}
        activeChat={activeChat}
        chatId={chatId}
        isNewChat={isNewChat}
        onDataUpdate={setChatData}
      />
    </div>
  );
}