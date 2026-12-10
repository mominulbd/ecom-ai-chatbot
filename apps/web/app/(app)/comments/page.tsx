import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CommentsView } from "@/components/inbox/comments/comments-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.pages.comments");
  return { title: t("title") };
}

export default function CommentsPage() {
  return <CommentsView />;
}
