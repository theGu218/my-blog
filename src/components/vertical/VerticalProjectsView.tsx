"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { ProfileProject, SiteProfile } from "@/lib/content";
import {
  formatFileSize,
  prepareImageForUpload,
} from "@/lib/client-image-compress";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import {
  VerticalLightbox,
  type LightboxImageItem,
} from "./VerticalLightbox";
import { VerticalPageHeader } from "./VerticalShell";

interface VerticalProjectsViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  availablePosts?: { slug: string; title: string }[];
}

function isArchivedStatus(status?: string): boolean {
  if (!status) return false;
  return /归档|完成|停更|已结束|archived/i.test(status);
}

/**
 * 竖读 · 多宝格项目页（/sandbox/projects）：
 * - 2 列共享细线格壁（无圆角、无阴影、无 gap），移动端单列；
 * - 状态作朱砂 / 墨色小印签，封面 16:9 点击进无障碍灯箱；
 * - 无项目时优雅空态（访客见文案不见空框，主人可直接展开管理面板陈列第一件作品）。
 */
export function VerticalProjectsView({
  initialProfile,
  isOwner,
  availablePosts = [],
}: VerticalProjectsViewProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProfileProject[]>(
    initialProfile.projects ?? [],
  );
  const [draft, setDraft] = useState<ProfileProject[]>(
    initialProfile.projects ?? [],
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    item: LightboxImageItem;
    trigger: HTMLElement | null;
  } | null>(null);

  const openEditor = () => {
    setDraft(structuredClone(projects));
    setFeedback(null);
    setEditing(true);
  };

  const addProject = () => {
    setDraft((prev) => [
      ...prev,
      {
        id: `proj-${Date.now()}`,
        name: "",
        status: "进行中",
        period: `${new Date().getFullYear()}.${String(
          new Date().getMonth() + 1,
        ).padStart(2, "0")} — 至今`,
        summary: "",
        tags: [],
        coverUrl: "",
        postSlug: "",
        repoUrl: "",
        demoUrl: "",
      },
    ]);
  };

  const updateProject = (idx: number, patch: Partial<ProfileProject>) => {
    setDraft((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeProject = (idx: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const uploadProjectCover = async (idx: number, file: File) => {
    setUploadingIdx(idx);
    setFeedback(null);
    try {
      const prepared = await prepareImageForUpload(file, {
        maxDimension: 1800,
      });
      const formData = new FormData();
      formData.append("file", prepared.file);
      formData.append("visibility", "public");
      const res = await fetch("/api/admin/images", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        markdownPath?: string;
        error?: string;
      };
      if (!res.ok || !json.markdownPath) {
        setFeedback({ type: "error", text: json.error ?? "封面上传失败" });
        return;
      }
      updateProject(idx, { coverUrl: json.markdownPath });
      const compressNote = prepared.compressed
        ? `（已压缩 ${formatFileSize(prepared.originalBytes)} → ${formatFileSize(prepared.finalBytes)}）`
        : "";
      setFeedback({
        type: "success",
        text: `封面已上传${compressNote}，点「保存」生效。`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "网络异常，封面上传失败。",
      });
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projects: draft }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        profile?: SiteProfile;
        error?: string;
      };
      if (!res.ok || !json.profile) {
        setFeedback({ type: "error", text: json.error ?? "保存项目失败" });
        return;
      }
      const next = json.profile.projects ?? [];
      setProjects(next);
      setDraft(structuredClone(next));
      setEditing(false);
      setFeedback({ type: "success", text: "多宝格作品已保存生效。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <VerticalPageHeader title="项目" />

      {isOwner && !editing && (
        <div className="mt-6 flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>共 {projects.length} 件</span>
          <button
            type="button"
            onClick={openEditor}
            className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 text-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <PenLine className="h-3 w-3" aria-hidden="true" />
            管理多宝格
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-5 flex items-center justify-between border border-border bg-surface px-4 py-2 text-xs ${
            feedback.type === "success"
              ? "text-accent"
              : "text-red-700 dark:text-red-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="关闭提示"
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 站长在线编辑多宝格 */}
      {isOwner && editing && (
        <section className="mt-6 space-y-4 border border-line-strong bg-surface p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <span className="font-serif text-base font-semibold text-foreground">
              管理个人项目
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addProject}
                className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-accent hover:border-accent cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增作品
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1 border border-accent bg-accent px-3 py-1 text-background hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "保存中…" : "保存"}
              </button>
            </div>
          </div>

          <datalist id="qs-v-project-posts">
            {availablePosts.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </datalist>

          {draft.map((proj, idx) => {
            const previewCover = normalizeMediaUrl(proj.coverUrl);
            return (
              <div
                key={proj.id || idx}
                className="space-y-2.5 border border-border bg-background p-3.5"
              >
                <div className="flex justify-between">
                  <span className="font-mono text-accent">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeProject(idx)}
                    className="inline-flex items-center gap-1 text-muted hover:text-accent cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    删除
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={proj.name}
                    onChange={(e) =>
                      updateProject(idx, { name: e.target.value })
                    }
                    placeholder="项目名称（必填）"
                    className="border border-border bg-background px-2.5 py-1.5 text-sm text-foreground sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={proj.status ?? ""}
                    onChange={(e) =>
                      updateProject(idx, { status: e.target.value })
                    }
                    placeholder="状态（进行中 / 已归档）"
                    className="border border-border bg-background px-2.5 py-1.5 text-foreground"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={proj.period ?? ""}
                    onChange={(e) =>
                      updateProject(idx, { period: e.target.value })
                    }
                    placeholder="时期如 2026.09 — 至今"
                    className="border border-border bg-background px-2.5 py-1.5 font-mono text-foreground"
                  />
                  <input
                    type="text"
                    value={proj.tags.join(", ")}
                    onChange={(e) =>
                      updateProject(idx, {
                        tags: e.target.value
                          .split(/[,，]/)
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="标签，逗号分隔"
                    className="border border-border bg-background px-2.5 py-1.5 text-foreground"
                  />
                </div>
                <textarea
                  rows={2}
                  value={proj.summary}
                  onChange={(e) =>
                    updateProject(idx, { summary: e.target.value })
                  }
                  placeholder="两句简介"
                  className="w-full border border-border bg-background px-2.5 py-1.5 text-foreground"
                />
                <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-foreground hover:border-accent hover:text-accent cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploadingIdx === idx
                        ? "上传中…"
                        : previewCover
                          ? "更换封面"
                          : "+ 上传封面"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadProjectCover(idx, f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {proj.coverUrl && (
                      <button
                        type="button"
                        onClick={() => updateProject(idx, { coverUrl: "" })}
                        className="text-muted hover:text-accent cursor-pointer"
                      >
                        清除
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    list="qs-v-project-posts"
                    value={proj.postSlug ?? ""}
                    onChange={(e) =>
                      updateProject(idx, { postSlug: e.target.value })
                    }
                    placeholder="关联复盘文章 slug（可选）"
                    className="border border-border bg-background px-2.5 py-1.5 font-mono text-foreground"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="url"
                    value={proj.repoUrl ?? ""}
                    onChange={(e) =>
                      updateProject(idx, { repoUrl: e.target.value })
                    }
                    placeholder="GitHub 仓库链接"
                    className="border border-border bg-background px-2.5 py-1.5 font-mono text-foreground"
                  />
                  <input
                    type="url"
                    value={proj.demoUrl ?? ""}
                    onChange={(e) =>
                      updateProject(idx, { demoUrl: e.target.value })
                    }
                    placeholder="在线演示链接"
                    className="border border-border bg-background px-2.5 py-1.5 font-mono text-foreground"
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* 多宝格展示 / 空态 */}
      {projects.length === 0 ? (
        <div className="mt-10 border-y border-border py-12 text-center text-sm text-muted">
          <p>多宝格暂未陈列作品，正在整理中。</p>
          {isOwner && !editing && (
            <button
              type="button"
              onClick={() => {
                openEditor();
                addProject();
              }}
              className="mt-4 inline-flex items-center gap-1 border border-accent px-3 py-1.5 font-mono text-xs text-accent transition-colors hover:bg-accent hover:text-background cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              陈列第一件作品
            </button>
          )}
        </div>
      ) : (
        <div className="qs-v-shelf">
          {projects.map((proj, idx) => {
            const coverSrc = normalizeMediaUrl(proj.coverUrl);
            const archived = isArchivedStatus(proj.status);
            return (
              <article key={proj.id || idx} className="qs-v-cell">
                {coverSrc ? (
                  <button
                    type="button"
                    onClick={(e) =>
                      setLightboxState({
                        item: {
                          src: coverSrc,
                          caption: proj.name,
                          date: proj.period,
                        },
                        trigger: e.currentTarget,
                      })
                    }
                    aria-label={`放大查看 ${proj.name} 封面`}
                    className="qs-v-cover cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="qs-v-cover-inner">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverSrc}
                        alt={proj.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </span>
                  </button>
                ) : (
                  <div className="qs-v-cover" aria-hidden="true">
                    <span className="qs-v-cover-inner qs-v-scene-ink" />
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2.5">
                  <h2 className="qs-v-cell-title truncate">{proj.name}</h2>
                  {proj.status && (
                    <span
                      className={`qs-v-seal-tag${archived ? " is-arch" : ""}`}
                    >
                      {proj.status}
                    </span>
                  )}
                </div>

                {proj.period && (
                  <p className="mt-1.5 font-mono text-[11px] text-ink-muted">
                    {proj.period}
                  </p>
                )}

                {proj.summary && (
                  <p className="mt-2 line-clamp-2 text-xs leading-[1.8] text-muted">
                    {proj.summary}
                  </p>
                )}

                {proj.tags.length > 0 && (
                  <p className="mt-2 font-mono text-[10px] text-ink-muted">
                    {proj.tags.map((t) => `#${t}`).join(" ")}
                  </p>
                )}

                {(proj.repoUrl || proj.demoUrl || proj.postSlug) && (
                  <div className="mt-3 flex flex-wrap gap-3.5 font-mono text-[11px]">
                    {proj.repoUrl && (
                      <a
                        href={proj.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border-b border-line-strong pb-0.5 text-foreground transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        GitHub ↗
                      </a>
                    )}
                    {proj.demoUrl && (
                      <a
                        href={proj.demoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border-b border-line-strong pb-0.5 text-foreground transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        演示 ↗
                      </a>
                    )}
                    {proj.postSlug && (
                      <Link
                        href={`/posts/${encodeURIComponent(proj.postSlug)}`}
                        transitionTypes={["nav-forward"]}
                        className="border-b border-accent pb-0.5 text-accent transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        复盘 ↗
                      </Link>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <VerticalLightbox
        item={lightboxState?.item ?? null}
        returnFocusTo={lightboxState?.trigger ?? null}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
