"use client";

import { useRouter } from "next/navigation";
import { PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { ProfileProject, SiteProfile } from "@/lib/content";
import { RevealBlock, RevealHairline } from "./RevealMotion";

interface ProjectsViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
}

function formatIndex(idx: number): string {
  return String(idx + 1).padStart(2, "0");
}

/**
 * 独立「项目」窗口（/projects）：
 * - 严格延续《秋水记》去白卡片化、1px 细实线编目骨架、大宋体 + 小等宽与克制朱砂红点缀；
 * - 主人登录后可直接在线新增、编辑与删除个人项目，保存至 content/profile.json。
 */
export function ProjectsView({ initialProfile, isOwner }: ProjectsViewProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProfileProject[]>(
    initialProfile.projects ?? [],
  );
  const [draft, setDraft] = useState<ProfileProject[]>(
    initialProfile.projects ?? [],
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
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
    <div className="study-wide space-y-10 pb-6">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between border px-4 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-accent/40 bg-surface-subtle text-accent"
              : "border-red-400/60 bg-surface-subtle text-red-700 dark:text-red-300"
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
            个人项目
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
              className="inline-flex items-center gap-1 rounded-[2px] border border-border px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer"
            >
              <PenLine className="h-3 w-3" aria-hidden="true" />
              管理项目
            </button>
          )}
        </div>
      </RevealBlock>

      <RevealHairline />

      {/* 主人在线项目编辑器 */}
      {isOwner && editing && (
        <section className="space-y-5 border border-line-strong bg-surface-subtle/40 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                管理个人项目
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后写入 <code className="font-mono">content/profile.json</code>，不影响主页其他资料。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addProject}
                className="inline-flex items-center gap-1 rounded-[2px] border border-border px-3 py-1.5 text-xs text-accent hover:border-accent cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增项目
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-[2px] border border-border px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-accent bg-accent px-3.5 py-1.5 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "保存中…" : "保存项目"}
              </button>
            </div>
          </div>

          {draft.length === 0 ? (
            <p className="text-xs text-muted">
              当前还没有项目，点右上角「新增项目」开始添加。
            </p>
          ) : (
            <div className="space-y-4">
              {draft.map((proj, idx) => (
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
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-sm font-medium text-foreground focus:border-line-strong focus:outline-none sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={proj.status ?? ""}
                      onChange={(e) =>
                        updateProject(idx, { status: e.target.value })
                      }
                      placeholder="状态（如 持续迭代 / 已完成）"
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                      placeholder="技术栈标签，用逗号分隔（如 Next.js, Python）"
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={proj.summary}
                    onChange={(e) =>
                      updateProject(idx, { summary: e.target.value })
                    }
                    placeholder="简短介绍这个项目解决了什么问题、做了什么"
                    className="w-full rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs leading-6 text-foreground focus:border-line-strong focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="url"
                      value={proj.repoUrl ?? ""}
                      onChange={(e) =>
                        updateProject(idx, { repoUrl: e.target.value })
                      }
                      placeholder="GitHub 仓库链接（可选）"
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                    />
                    <input
                      type="url"
                      value={proj.demoUrl ?? ""}
                      onChange={(e) =>
                        updateProject(idx, { demoUrl: e.target.value })
                      }
                      placeholder="在线访问 / 演示链接（可选）"
                      className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 去卡片化的 1px 细线编目陈列 */}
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
                className="inline-flex items-center gap-1 rounded-[2px] border border-accent px-3 py-1.5 text-xs text-accent hover:bg-accent hover:text-background transition-colors cursor-pointer"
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
        <RevealBlock delay={1}>
          {projects.map((proj, idx) => (
            <article
              key={proj.id || idx}
              className="qs-row grid grid-cols-1 items-start gap-4 py-7 md:grid-cols-12 md:gap-6"
            >
              {/* 左侧等宽编号与周期 */}
              <div className="space-y-1.5 md:col-span-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-medium text-accent">
                    {formatIndex(idx)}
                  </span>
                  {proj.status && (
                    <span className="rounded-[2px] border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-muted">
                      {proj.status}
                    </span>
                  )}
                </div>
                {proj.period && (
                  <p className="font-mono text-xs text-ink-muted">
                    {proj.period}
                  </p>
                )}
              </div>

              {/* 中间宋体项目名、说明与标签 */}
              <div className="space-y-2.5 md:col-span-7">
                <h2 className="qs-row-title flex items-center gap-2 font-serif text-xl font-semibold text-foreground">
                  <span>{proj.name}</span>
                  <span
                    className="qs-row-arrow font-mono text-sm text-accent"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </h2>
                {proj.summary && (
                  <p className="text-sm leading-[1.8] text-muted sm:text-[15px]">
                    {proj.summary}
                  </p>
                )}
                {proj.tags.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs text-ink-muted">
                    {proj.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* 右侧源码 / 预览链接 */}
              <div className="flex items-start gap-4 pt-0.5 font-mono text-xs md:col-span-2 md:flex-col md:items-end md:gap-2.5">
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
            </article>
          ))}
        </RevealBlock>
      )}
    </div>
  );
}
