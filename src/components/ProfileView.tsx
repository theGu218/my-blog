"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ImagePlus,
  PenLine,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import type {
  ProfileInterestItem,
  ProfileLink,
  ProfileSection,
  SiteProfile,
} from "@/lib/content";
import { normalizeMediaUrl } from "@/lib/markdown-render";

interface ProfileViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  publicCount: number;
  privateCount: number;
  draftCount: number;
}

const SECTION_ICONS = ["♪", "✦", "✎", "◈", "▶", "★", "·"];

/**
 * 个人主页视图 + 主人在线可视化编辑面板。
 * 支持随时修改网站名称、署名、头像、简介、近况、社交外链与自由增删兴趣板块。
 */
export function ProfileView({
  initialProfile,
  isOwner,
  publicCount,
  privateCount,
  draftCount,
}: ProfileViewProps) {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<SiteProfile>(initialProfile);
  const [draft, setDraft] = useState<SiteProfile>(initialProfile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const openEditor = () => {
    setDraft(structuredClone(profile));
    setFeedback(null);
    setEditing(true);
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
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
        setFeedback({ type: "error", text: json.error ?? "头像上传失败" });
        return;
      }
      setDraft((prev) => ({ ...prev, avatarUrl: json.markdownPath }));
      setFeedback({ type: "success", text: "头像已上传，点「保存主页」后生效。" });
    } catch {
      setFeedback({ type: "error", text: "网络异常，头像上传失败。" });
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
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
        body: JSON.stringify(draft),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        profile?: SiteProfile;
        error?: string;
      };
      if (!res.ok || !json.profile) {
        setFeedback({ type: "error", text: json.error ?? "保存主页失败" });
        return;
      }
      setProfile(json.profile);
      setDraft(structuredClone(json.profile));
      setEditing(false);
      setFeedback({ type: "success", text: "个人主页与网站名称已保存生效。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  };

  const updateLink = (idx: number, patch: Partial<ProfileLink>) => {
    setDraft((prev) => ({
      ...prev,
      links: prev.links.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    }));
  };

  const addLink = () => {
    setDraft((prev) => ({
      ...prev,
      links: [...prev.links, { label: "", url: "https://", handle: "" }],
    }));
  };

  const removeLink = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      links: prev.links.filter((_, i) => i !== idx),
    }));
  };

  const addSection = () => {
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `sec-${Date.now()}`,
          icon: "★",
          title: "新兴趣分组",
          items: [{ name: "", note: "" }],
        },
      ],
    }));
  };

  const updateSection = (idx: number, patch: Partial<ProfileSection>) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === idx ? { ...s, ...patch } : s,
      ),
    }));
  };

  const removeSection = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx),
    }));
  };

  const addSectionItem = (secIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx ? { ...s, items: [...s.items, { name: "", note: "" }] } : s,
      ),
    }));
  };

  const updateSectionItem = (
    secIdx: number,
    itemIdx: number,
    patch: Partial<ProfileInterestItem>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx
          ? {
              ...s,
              items: s.items.map((it, j) =>
                j === itemIdx ? { ...it, ...patch } : it,
              ),
            }
          : s,
      ),
    }));
  };

  const removeSectionItem = (secIdx: number, itemIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx
          ? { ...s, items: s.items.filter((_, j) => j !== itemIdx) }
          : s,
      ),
    }));
  };

  const resolvedAvatar = normalizeMediaUrl(profile.avatarUrl);
  const resolvedDraftAvatar = normalizeMediaUrl(draft.avatarUrl);
  const nonEmptySections = profile.sections.filter((s) => s.items.length > 0);

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-accent/40 bg-accent/10 text-accent"
              : "border-red-300/70 bg-red-50/70 text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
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

      {/* 主人在线编辑面板 */}
      {isOwner && editing && (
        <section className="space-y-6 rounded-xl border border-accent/40 bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                编辑个人主页与网站名称
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后直接写入内容仓库的 <code className="font-mono">content/profile.json</code>，即时生效。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md border border-border px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-1.5 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "保存中…" : "保存主页"}
              </button>
            </div>
          </div>

          {/* 基本信息与头像 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <label className="space-y-1">
              <span className="text-muted">网站名称（同步更新顶部与标签页标题）</span>
              <input
                type="text"
                value={draft.siteTitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, siteTitle: e.target.value }))
                }
                placeholder="格物札记"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="text-muted">你的署名 / 昵称</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="顾梣"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">一句话身份标签</span>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, tagline: e.target.value }))
                }
                placeholder="例如：自动化专业在读 · 偶尔写点思考与随笔"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">个人简介</span>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, bio: e.target.value }))
                }
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs leading-6 text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">近况（留空则隐藏）</span>
              <input
                type="text"
                value={draft.nowDoing ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, nowDoing: e.target.value }))
                }
                placeholder="例如：最近在看某本书、做某个项目…"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            {/* 头像上传 */}
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-border bg-background font-serif text-base text-accent">
                {resolvedDraftAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolvedDraftAvatar}
                    alt="头像预览"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (draft.name.trim() || "顾").slice(0, 1)
                )}
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAvatarUpload(file);
                }}
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingAvatar ? "上传中…" : "上传公开头像"}
              </button>
              {draft.avatarUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, avatarUrl: "" }))
                  }
                  className="text-xs text-muted hover:text-red-600 cursor-pointer"
                >
                  恢复默认文字圆章
                </button>
              )}
            </div>
          </div>

          {/* 社交外链编辑 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                社交账号与外部跳转链接
              </span>
              <button
                type="button"
                onClick={addLink}
                className="inline-flex items-center gap-1 text-xs text-accent hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增链接
              </button>
            </div>
            <div className="space-y-2">
              {draft.links.map((link, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[110px_1fr_130px_32px]"
                >
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => updateLink(idx, { label: e.target.value })}
                    placeholder="平台（如 B站）"
                    className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                  />
                  <input
                    type="url"
                    value={link.url}
                    onChange={(e) => updateLink(idx, { url: e.target.value })}
                    placeholder="https://... 或 mailto:..."
                    className="rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={link.handle ?? ""}
                    onChange={(e) =>
                      updateLink(idx, { handle: e.target.value })
                    }
                    placeholder="轻备注（可选）"
                    className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeLink(idx)}
                    aria-label="删除此链接"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted hover:border-red-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 兴趣板块编辑 */}
          <div className="space-y-4 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                兴趣与喜好板块（空分组在前台自动隐藏）
              </span>
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-1 text-xs text-accent hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增分组
              </button>
            </div>

            <div className="space-y-4">
              {draft.sections.map((sec, secIdx) => (
                <div
                  key={sec.id || secIdx}
                  className="space-y-3 rounded-lg border border-border bg-background/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="分组图标"
                      value={sec.icon ?? "·"}
                      onChange={(e) =>
                        updateSection(secIdx, { icon: e.target.value })
                      }
                      className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground"
                    >
                      {SECTION_ICONS.map((ic) => (
                        <option key={ic} value={ic}>
                          {ic}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) =>
                        updateSection(secIdx, { title: e.target.value })
                      }
                      placeholder="分组标题（如 喜欢的歌手）"
                      className="min-w-[160px] flex-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => addSectionItem(secIdx)}
                      className="rounded-md border border-border px-2.5 py-1 text-xs text-accent hover:border-accent cursor-pointer"
                    >
                      + 加条目
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(secIdx)}
                      aria-label="删除整个分组"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted hover:border-red-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {sec.items.length === 0 ? (
                    <p className="text-[11px] text-muted">
                      暂无条目，点「+ 加条目」添加（留空时访客不会看到此分组）。
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {sec.items.map((item, itemIdx) => (
                        <div
                          key={itemIdx}
                          className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_30px]"
                        >
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              updateSectionItem(secIdx, itemIdx, {
                                name: e.target.value,
                              })
                            }
                            placeholder="名称（如 歌手/作品/游戏名）"
                            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                          />
                          <input
                            type="text"
                            value={item.note ?? ""}
                            onChange={(e) =>
                              updateSectionItem(secIdx, itemIdx, {
                                note: e.target.value,
                              })
                            }
                            placeholder="一句简短印象（可选）"
                            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeSectionItem(secIdx, itemIdx)}
                            aria-label="删除条目"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted hover:border-red-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 个人名片 Hero */}
      <section className="space-y-5 rounded-xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-background font-serif text-2xl font-semibold text-accent">
              {resolvedAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolvedAvatar}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                (profile.name || "顾").slice(0, 1)
              )}
            </div>
            <div className="space-y-1">
              <h1 className="font-serif text-2xl font-semibold tracking-wide text-foreground">
                {profile.name}
              </h1>
              {profile.tagline && (
                <p className="text-xs text-muted">{profile.tagline}</p>
              )}
            </div>
          </div>

          {isOwner && !editing && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex self-start items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15 cursor-pointer"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              编辑主页
            </button>
          )}
        </div>

        {profile.bio && (
          <p className="whitespace-pre-line text-sm leading-8 text-foreground/90 sm:text-base">
            {profile.bio}
          </p>
        )}

        {profile.nowDoing && (
          <div className="rounded-lg border border-border bg-background/70 px-4 py-3 text-xs leading-6 text-muted">
            <span className="mr-2 font-medium text-accent">近况</span>
            <span className="text-foreground/85">{profile.nowDoing}</span>
          </div>
        )}

        {profile.links.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-muted">在别处找到我</p>
            <div className="flex flex-wrap gap-2">
              {profile.links.map((link, idx) => (
                <a
                  key={`${link.label}-${idx}`}
                  href={link.url}
                  target={link.url.startsWith("mailto:") ? undefined : "_blank"}
                  rel={
                    link.url.startsWith("mailto:")
                      ? undefined
                      : "noopener noreferrer"
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/70 px-3 py-1.5 text-xs transition-colors hover:border-accent/60 hover:text-accent"
                >
                  <span className="font-medium text-foreground">
                    {link.label}
                  </span>
                  {link.handle && (
                    <span className="text-muted">{link.handle}</span>
                  )}
                  <ArrowUpRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 兴趣喜好板块 */}
      {nonEmptySections.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-serif text-base font-semibold tracking-wide text-foreground">
            喜欢的一些东西
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {nonEmptySections.map((sec) => (
              <div
                key={sec.id}
                className="space-y-3 rounded-xl border border-border bg-surface p-5"
              >
                <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span className="text-accent">{sec.icon ?? "·"}</span>
                    <span>{sec.title}</span>
                  </h3>
                  <span className="font-mono text-xs text-muted">
                    {sec.items.length}
                  </span>
                </div>
                <ul className="space-y-2.5">
                  {sec.items.map((item, idx) => (
                    <li
                      key={`${item.name}-${idx}`}
                      className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
                    >
                      <span className="text-sm font-medium text-foreground">
                        {item.name}
                      </span>
                      {item.note && (
                        <span className="text-xs text-muted">{item.note}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : (
        isOwner &&
        !editing && (
          <div className="rounded-xl border border-dashed border-border bg-surface/50 px-5 py-6 text-center text-xs text-muted">
            尚未填写兴趣清单。点击上方「编辑主页」，即可添加你喜欢的歌手、动漫、作家、游戏或自定义分组。
          </div>
        )
      )}

      {/* 底部轻统计与回书房链接 */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/80 pt-5 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-4">
          <span>公开札记：{publicCount} 篇</span>
          {isOwner && (
            <span className="text-accent">
              私密 {privateCount} 篇 · 草稿 {draftCount} 篇
            </span>
          )}
        </div>
        <Link href="/" className="font-medium text-accent hover:underline">
          回到双栏书房翻看时间轴 →
        </Link>
      </div>
    </div>
  );
}
