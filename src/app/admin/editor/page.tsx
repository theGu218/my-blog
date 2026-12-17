import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PostEditor } from "@/components/PostEditor";
import { getOwnerSession } from "@/lib/auth/server";
import {
  assertValidSlug,
  getContentRepository,
  type Post,
  type PostVisibility,
} from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "写作台",
};

interface EditorPageProps {
  searchParams: Promise<{
    slug?: string | string[];
    visibility?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function AdminEditorPage({
  searchParams,
}: EditorPageProps) {
  const session = await getOwnerSession();
  if (!session) {
    redirect("/admin");
  }

  const sp = await searchParams;
  const rawSlug = firstParam(sp.slug);
  const rawVis = firstParam(sp.visibility);

  const repo = getContentRepository();
  const allPosts = await repo.listPosts(["public", "private", "draft"]);
  const existingCategories = [
    ...new Set(["思考", "随笔", "学习笔记", ...allPosts.map((p) => p.category)]),
  ];

  let initialPost: Post | null = null;
  if (rawSlug) {
    try {
      const validSlug = assertValidSlug(decodeURIComponent(rawSlug));
      const allowed: PostVisibility[] =
        rawVis === "public" || rawVis === "private" || rawVis === "draft"
          ? [rawVis]
          : ["public", "private", "draft"];
      initialPost = await repo.getPost(validSlug, allowed);
    } catch {
      initialPost = null;
    }
  }

  return (
    <PostEditor
      initialPost={initialPost}
      existingCategories={existingCategories}
      todayDate={todayIsoDate()}
    />
  );
}
