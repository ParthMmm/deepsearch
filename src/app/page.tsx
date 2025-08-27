import { auth } from "~/server/auth/index.ts";
import { ChatLayout } from "~/components/chat-layout";
import { getChats, getChat } from "~/server/chat";
import { createId } from "legid";

interface HomePageProps {
  searchParams: Promise<{ id?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const session = await auth();
  const userName = session?.user?.name ?? "Guest";
  const isAuthenticated = !!session?.user;

  const resolvedSearchParams = await searchParams;
  const chatIdFromUrl = resolvedSearchParams.id;

  // Generate stable chatId - use URL param or create new one
  const chatId = chatIdFromUrl ?? (await createId());
  const isNewChat = !chatIdFromUrl;

  // Fetch user's chats if authenticated
  const chats =
    isAuthenticated && session?.user?.id ? await getChats(session.user.id) : [];

  // Fetch the active chat if chatId is provided and it's not a new chat
  const activeChat =
    chatIdFromUrl && isAuthenticated && session?.user?.id
      ? await getChat({ chatId: chatIdFromUrl, userId: session.user.id })
      : null;

  return (
    <ChatLayout
      initialChats={chats}
      userName={userName}
      isAuthenticated={isAuthenticated}
      userImage={session?.user?.image}
      activeChat={activeChat}
      chatId={chatId}
      isNewChat={isNewChat}
    />
  );
}
