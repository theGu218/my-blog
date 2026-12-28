import type { Metadata } from "next";
import { ProjectsView } from "@/components/ProjectsView";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "个人项目",
};

export default async function ProjectsPage() {
  const [{ isOwner }, profile] = await Promise.all([
    getViewerContext(),
    getContentRepository().getProfile(),
  ]);

  return <ProjectsView initialProfile={profile} isOwner={isOwner} />;
}
