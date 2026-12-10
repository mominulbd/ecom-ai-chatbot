import { redirect } from "next/navigation";

/** `/inbox/<conversationId>` links (notifications, order detail) open the thread in the 3-pane inbox. */
export default async function InboxConversationRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/inbox?c=${encodeURIComponent(id)}`);
}
