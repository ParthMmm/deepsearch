"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { AuthButton } from "./auth-button";
import { isChatTitleUpdated, isNewChatCreated } from "~/lib/chat-utils";

interface Chat {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date | null;
}

interface ChatSidebarProps {
  initialChats: Chat[];
  isAuthenticated: boolean;
  userImage?: string | null;
  currentChatId?: string;
  chatData?: unknown[];
}

export function ChatSidebar({ 
  initialChats, 
  isAuthenticated, 
  userImage, 
  currentChatId,
  chatData = []
}: ChatSidebarProps) {
  const [chats, setChats] = useState<Chat[]>(initialChats);

  // Listen for chat events and update the sidebar
  useEffect(() => {
    if (!chatData || chatData.length === 0) return;

    const lastDataItem = chatData[chatData.length - 1];

    // Handle new chat creation
    if (isNewChatCreated(lastDataItem)) {
      const newChat: Chat = {
        id: lastDataItem.chatId,
        title: lastDataItem.title ?? "Generating...",
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      setChats(prevChats => {
        // Check if chat already exists
        const existingIndex = prevChats.findIndex(chat => chat.id === newChat.id);
        if (existingIndex >= 0) {
          // Update existing chat
          const updated = [...prevChats];
          updated[existingIndex] = { ...updated[existingIndex], ...newChat };
          return updated;
        } else {
          // Add new chat to the top
          return [newChat, ...prevChats];
        }
      });
    }

    // Handle title updates
    if (isChatTitleUpdated(lastDataItem)) {
      setChats(prevChats => 
        prevChats.map(chat => 
          chat.id === lastDataItem.chatId 
            ? { ...chat, title: lastDataItem.title, updatedAt: new Date() }
            : chat
        )
      );
    }
  }, [chatData]);

  return (
    <div className="flex w-64 flex-col border-r border-gray-700 bg-gray-900">
      <div className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-400">Your Chats</h2>
          {isAuthenticated && (
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
              title="New Chat"
            >
              <PlusIcon className="h-5 w-5" />
            </Link>
          )}
        </div>
      </div>
      <div className="-mt-1 flex-1 space-y-2 overflow-y-auto px-4 pt-1 scrollbar-thin scrollbar-track-gray-800 scrollbar-thumb-gray-600">
        {chats.length > 0 ? (
          chats.map((chat) => (
            <div key={chat.id} className="flex items-center gap-2">
              <Link
                href={`/?id=${chat.id}`}
                className={`flex-1 rounded-lg p-3 text-left text-sm text-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                  chat.id === currentChatId
                    ? "bg-gray-700"
                    : "hover:bg-gray-750 bg-gray-800"
                }`}
              >
                {chat.title}
              </Link>
            </div>
          ))
        ) : (
          <p className="text-sm text-gray-500">
            {isAuthenticated
              ? "No chats yet. Start a new conversation!"
              : "Sign in to start chatting"}
          </p>
        )}
      </div>
      <div className="p-4">
        <AuthButton
          isAuthenticated={isAuthenticated}
          userImage={userImage}
        />
      </div>
    </div>
  );
}