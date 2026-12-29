"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { ProfileProject, SiteProfile } from "@/lib/content";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { RevealBlock, RevealHairline } from "./RevealMotion";

interface ProjectsViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  availablePosts?: { slug: string; title: string }[];
}

function formatIndex(idx: number): string {
  return String(idx + 1).padStart(2, "0");
}

/**
 * 独立「项目」页（/projects）：
 * - 支持上传/展示项目封面图与实验波形图（点击可高清放大）；
 * - 支持绑定站内关联的技术复盘札记，与 GitHub / 在线演示形成完整闭环；
 * - 延续宣纸浅卡片与内部去冗余胶囊框排版。
 */
export function ProjectsView({
  initialProfile,
  isOwner,
  availablePosts = [],
}: ProjectsViewProps) {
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
  const [lightbox, setLightbox] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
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
        status: "持续迭代",
        period: `${new Date().getFullYear()}.${String(new Date().getMonth() + 1).padStart(2, "0")} — 至今`,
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
      const formData = new FormData();
      formData.append("file", file);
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
        setFeedback({ type: "error", text: json.error ?? "封面图上传失败" });
        return;
      }
      updateProject(idx, { coverUrl: json.markdownPath });
      setFeedback({
        type: "success",
        text: "项目封面图已上传，点「保存项目」后生效。",
      });
    } catch {
      setFeedback({ type: "error", text: "网络异常，封面上传失败。" });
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
      const nextProjects = json.profile.projects ?? [];
      setProjects(nextProjects);
      setDraft(structuredClone(nextProjects));
      setEditing(false);
      setFeedback({ type: "success", text: "个人项目列表已保存生效。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="study-wide space-y-8 pb-6">
      {feedback && (
        <div
          role="status"
          className={`qs-bento-card flex items-center justify-between px-4 py-2.5 text-xs ${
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

      {/* 页首标题 */}
      <RevealBlock className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-wider text-accent">
            PROJECTS · 个人项目
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-foreground sm:text-4xl">
            个人项目与实验作品
          </h1>
          <p className="text-sm text-muted">
            安放亲手做过的小作品、课程仿真实验与技术折腾记录。
          </p>
        </div>

        <div className="flex items-center gap-4">
          <span className="font-mono text-xs text-ink-muted">
            共 {projects.length} 项
          </span>
          {isOwner && !editing && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer"
            >
              <PenLine className="h-3 w-3" aria-hidden="true" />
              管理项目
            </button>
          )}
        </div>
      </RevealBlock>

      <RevealHairline />

      {/* 站长在线项目编辑器 */}
      {isOwner && editing && (
        <section className="qs-bento-card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                管理个人项目
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后写入 <code className="font-mono">content/profile.json</code>，支持上传封面/波形截图并关联站内复盘札记。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addProject}
                className="inline-flex items-center gap-1 rounded-[3px] border border-border px-3 py-1.5 text-xs text-accent hover:border-accent cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增项目
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-[3px] border border-border px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-accent bg-accent px-3.5 py-1.5 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "保存中…" : "保存项目"}
              </button>
            </div>
          </div>

          <datalist id="qiushui-project-posts">
            {availablePosts.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </datalist>

          {draft.length === 0 ? (
            <p className="text-xs text-muted">
              当前还没有项目，点右上角「新增项目」开始添加。
            </p>
          ) : (
            <div className="space-y-4">
              {draft.map((proj, idx) => {
                const previewCover = normalizeMediaUrl(proj.coverUrl);
                return (
                  <div
                    key={proj.id || idx}
                    className="space-y-3 border border-border bg-background p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-accent">
                        {formatIndex(idx)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeProject(idx)}
                        aria-label="删除项目"
                        className="inline-flex items-center gap-1 text-muted hover:text-accent cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        删除
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        value={proj.name}
                        onChange={(e) =>
                          updateProject(idx, { name: e.target.value })
                        }
                        placeholder="项目名称（必填）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-sm font-medium text-foreground focus:border-line-strong focus:outline-none sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={proj.status ?? ""}
                        onChange={(e) =>
                          updateProject(idx, { status: e.target.value })
                        }
                        placeholder="状态（如 持续迭代 / 已完成）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={proj.period ?? ""}
                        onChange={(e) =>
                          updateProject(idx, { period: e.target.value })
                        }
                        placeholder="时间范围（如 2026.12 — 至今）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                        placeholder="技术栈标签，逗号分隔（如 Python, MATLAB）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                    </div>

                    <textarea
                      rows={2}
                      value={proj.summary}
                      onChange={(e) =>
                        updateProject(idx, { summary: e.target.value })
                      }
                      placeholder="简短介绍这个项目做了什么、解决了什么问题"
                      className="w-full rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs leading-6 text-foreground focus:border-line-strong focus:outline-none"
                    />

                    {/* 封面图上传 + 关联站内复盘文章 */}
                    <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {previewCover && (
                          <div className="h-10 w-16 overflow-hidden rounded-[2px] border border-border bg-surface-subtle">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={previewCover}
                              alt="封面预览"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <label className="inline-flex items-center gap-1.5 rounded-[3px] border border-border px-2.5 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingIdx === idx
                              ? "上传中…"
                              : previewCover
                                ? "更换封面/波形图"
                                : "+ 上传封面/波形图"}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                            className="hidden"
                            disabled={uploadingIdx !== null}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void uploadProjectCover(idx, file);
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
                            清除封面
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        list="qiushui-project-posts"
                        value={proj.postSlug ?? ""}
                        onChange={(e) =>
                          updateProject(idx, { postSlug: e.target.value })
                        }
                        placeholder="关联站内复盘文章标识（可选，支持下拉选择）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="url"
                        value={proj.repoUrl ?? ""}
                        onChange={(e) =>
                          updateProject(idx, { repoUrl: e.target.value })
                        }
                        placeholder="GitHub 仓库链接（可选）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                      <input
                        type="url"
                        value={proj.demoUrl ?? ""}
                        onChange={(e) =>
                          updateProject(idx, { demoUrl: e.target.value })
                        }
                        placeholder="在线访问 / 演示链接（可选）"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 项目陈列列表 */}
      {projects.length === 0 ? (
        <RevealBlock className="py-16 text-center text-sm text-muted">
          {isOwner ? (
            <div className="space-y-3">
              <p>还没有收录个人项目。</p>
              <button
                type="button"
                onClick={() => {
                  openEditor();
                  addProject();
                }}
                className="inline-flex items-center gap-1 rounded-[3px] border border-accent px-3 py-1.5 text-xs text-accent transition-colors hover:bg-accent hover:text-background cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                添加第一个项目
              </button>
            </div>
          ) : (
            <p>个人项目正在整理中，敬请期待。</p>
          )}
        </RevealBlock>
      ) : (
        <RevealBlock delay={1} className="space-y-4">
          {projects.map((proj, idx) => {
            const coverSrc = normalizeMediaUrl(proj.coverUrl);
            return (
              <article
                key={proj.id || idx}
                className="qs-bento-card grid grid-cols-1 items-center gap-5 p-5 sm:p-6 md:grid-cols-12"
              >
                {coverSrc && (
                  <div
                    onClick={() =>
                      setLightbox({ src: coverSrc, title: proj.name })
                    }
                    className="aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-[4px] border border-border bg-surface-subtle md:col-span-4"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverSrc}
                      alt={proj.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                    />
                  </div>
                )}

                <div
                  className={`space-y-3 ${
                    coverSrc ? "md:col-span-8" : "md:col-span-12"
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="font-mono text-xs font-semibold text-accent">
                        {formatIndex(idx)}
                      </span>
                      <h2 className="font-serif text-xl font-semibold text-foreground">
                        {proj.name}
                      </h2>
                    </div>

                    {(proj.status || proj.period) && (
                      <span className="font-mono text-xs text-ink-muted">
                        {[proj.status, proj.period].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </div>

                  {proj.summary && (
                    <p className="text-sm leading-[1.8] text-muted sm:text-[15px]">
                      {proj.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {proj.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-3 font-mono text-xs text-ink-muted">
                        {proj.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    ) : (
                      <span />
                    )}

                    <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
                      {proj.postSlug && (
                        <Link
                          href={`/posts/${encodeURIComponent(proj.postSlug)}`}
                          className="border-b border-accent pb-0.5 font-medium text-accent transition-opacity hover:opacity-80"
                        >
                          阅读站内复盘札记 →
                        </Link>
                      )}
                      {proj.repoUrl && (
                        <a
                          href={proj.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="qs-ext-link inline-flex items-center gap-1 border-b border-line-strong pb-0.5 text-foreground transition-colors hover:border-accent hover:text-accent"
                        >
                          <span>GitHub</span>
                          <span className="qs-ext-arrow" aria-hidden="true">
                            ↗
                          </span>
                        </a>
                      )}
                      {proj.demoUrl && (
                        <a
                          href={proj.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="qs-ext-link inline-flex items-center gap-1 border-b border-accent pb-0.5 text-accent"
                        >
                          <span>在线访问</span>
                          <span className="qs-ext-arrow" aria-hidden="true">
                            ↗
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </RevealBlock>
      )}

      {/* 项目封面图放大灯箱 */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-[6px] border border-line-strong bg-background"
          >
            <div className="flex max-h-[75vh] items-center justify-center bg-surface-subtle p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.src}
                alt={lightbox.title}
                className="max-h-[70vh] max-w-full rounded-[2px] object-contain"
              />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-3">
              <p className="truncate font-serif text-sm text-foreground">
                {lightbox.title}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="rounded-[3px] border border-line-strong px-3 py-1 font-mono text-xs text-muted hover:text-foreground cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
