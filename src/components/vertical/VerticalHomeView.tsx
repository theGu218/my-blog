"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  PostSummary,
  PostTimelineInfo,
  ProfileInterestItem,
  ProfileLink,
  ProfilePhoto,
  ProfileSection,
  SiteProfile,
} from "@/lib/content";
import type {
  BlogWritingCalendar,
  GitHubContributionCalendar,
} from "@/lib/github-contributions";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { ContributionHeatmap } from "../ContributionHeatmap";
import { QiushuiBanner } from "../QiushuiBanner";
import {
  VerticalLightbox,
  type LightboxImageItem,
} from "./VerticalLightbox";

export interface VerticalHomeRecentPost extends PostSummary {
  timeline: PostTimelineInfo;
}

interface VerticalHomeViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  githubCalendar: GitHubContributionCalendar;
  writingCalendar: BlogWritingCalendar;
  recentPosts: VerticalHomeRecentPost[];
}

const DEFAULT_HERO_TITLE = "保持好奇，持续探索，\n慢慢成为自己想成为的人。";
const POLAROID_ROTS = ["-3deg", "2deg", "-1.5deg"] as const;

/**
 * 将主标语优雅拆分为 1~4 列用于竖排展示：
 * - 默认标语「保持好奇，持续探索，\n慢慢成为自己想成为的人。」自动拆为样张四列；
 * - 用户自定义标语按换行与中文逗号/顿号合理断列（最多 4 列）。
 */
function splitHeroColumns(rawTitle: string): string[] {
  const clean = rawTitle.trim() || DEFAULT_HERO_TITLE;
  if (clean === DEFAULT_HERO_TITLE) {
    return ["保持好奇，", "持续探索，", "慢慢成为", "自己想成为的人。"];
  }

  const lines = clean
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of lines) {
    const parts = line.match(/[^，、；;]+[，、；;]?/g) ?? [line];
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) chunks.push(trimmed);
    }
  }

  if (chunks.length <= 4) return chunks;
  return [...chunks.slice(0, 3), chunks.slice(3).join("")];
}

function legacyCopyText(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/**
 * 《秋水记》手卷 · 竖读主页视图（/sandbox）：
 * 顺序：竖排四列 Hero → 21:9 扉页画幅与下缘夹贴相纸（最多 3 张，无照片不留白）
 * → 无外框 52 周双模式热力图横带 → 书房最新落笔 3 行 → 书末无编号双列爱好版权页。
 */
export function VerticalHomeView({
  initialProfile,
  isOwner,
  githubCalendar,
  writingCalendar,
  recentPosts,
}: VerticalHomeViewProps) {
  const router = useRouter();
  const stripRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<SiteProfile>(initialProfile);
  const [draft, setDraft] = useState<SiteProfile>(initialProfile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<
    "avatar" | "banner" | "photo" | null
  >(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [copiedState, setCopiedState] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    item: LightboxImageItem;
    trigger: HTMLElement | null;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const photos = useMemo(
    () => (profile.photos ?? []).filter((p) => Boolean(normalizeMediaUrl(p.url))),
    [profile.photos],
  );
  const topPhotos = photos.slice(0, 3);
  const heroCols = useMemo(
    () => splitHeroColumns(profile.heroTitle?.trim() || DEFAULT_HERO_TITLE),
    [profile.heroTitle],
  );
  const nonEmptySections = useMemo(
    () => profile.sections.filter((s) => s.items.length > 0),
    [profile.sections],
  );

  // 相纸首视撒落动效（IO 0.2 仅触发一次，reduced-motion 自动跳过）
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || topPhotos.length === 0) return;
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let done = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || done) return;
        done = true;
        observer.disconnect();
        strip
          .querySelectorAll<HTMLButtonElement>(".qs-v-polaroid")
          .forEach((btn, idx) => {
            const rot = btn.style.getPropertyValue("--rot") || "0deg";
            btn.animate(
              [
                { opacity: 0, transform: "rotate(-8deg) translateY(-14px)" },
                { opacity: 1, transform: `rotate(${rot}) translateY(0)` },
              ],
              {
                duration: 420,
                delay: idx * 90,
                easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
                fill: "backwards",
              },
            );
          });
      },
      { threshold: 0.2 },
    );

    observer.observe(strip);
    return () => observer.disconnect();
  }, [topPhotos.length]);

  const handleCopyContact = (key: string, text: string) => {
    const show = (msg: string) => {
      setCopiedState({ key, text: msg });
      window.setTimeout(() => {
        setCopiedState((curr) => (curr?.key === key ? null : curr));
      }, 1800);
    };

    const runFallback = () => {
      show(legacyCopyText(text) ? "已复制" : "复制失败");
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => show("已复制"),
        () => runFallback(),
      );
    } else {
      runFallback();
    }
  };

  // --- 站长在线编辑逻辑（复用原主页完整能力） ---
  const openEditor = () => {
    const cloned = structuredClone(profile);
    cloned.photos = cloned.photos ?? [];
    cloned.projects = cloned.projects ?? [];
    setDraft(cloned);
    setFeedback(null);
    setEditing(true);
  };

  const uploadPublicImage = async (file: File): Promise<string | null> => {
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
      setFeedback({ type: "error", text: json.error ?? "图片上传失败" });
      return null;
    }
    return json.markdownPath;
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingTarget("avatar");
    setFeedback(null);
    try {
      const path = await uploadPublicImage(file);
      if (path) {
        setDraft((prev) => ({ ...prev, avatarUrl: path }));
        setAvatarBroken(false);
        setFeedback({ type: "success", text: "头像已上传，点「保存主页」后生效。" });
      }
    } catch {
      setFeedback({ type: "error", text: "网络异常，头像上传失败。" });
    } finally {
      setUploadingTarget(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleBannerUpload = async (file: File) => {
    setUploadingTarget("banner");
    setFeedback(null);
    try {
      const path = await uploadPublicImage(file);
      if (path) {
        setDraft((prev) => ({ ...prev, bannerUrl: path }));
        setFeedback({
          type: "success",
          text: "静态横幅图已上传，点「保存主页」后生效（清空可恢复动态秋水画幅）。",
        });
      }
    } catch {
      setFeedback({ type: "error", text: "网络异常，横幅图上传失败。" });
    } finally {
      setUploadingTarget(null);
      if (bannerInputRef.current) bannerInputRef.current.value = "";
    }
  };

  const handlePhotoUpload = async (files: FileList) => {
    const list = Array.from(files).slice(0, 6);
    if (list.length === 0) return;
    setUploadingTarget("photo");
    setFeedback(null);
    const today = new Date().toISOString().slice(0, 10);
    let added = 0;
    try {
      for (const file of list) {
        const path = await uploadPublicImage(file);
        if (!path) continue;
        const caption =
          file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "留存瞬间";
        const newPhoto: ProfilePhoto = {
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: path,
          caption,
          date: today,
        };
        setDraft((prev) => ({
          ...prev,
          photos: [...(prev.photos ?? []), newPhoto],
        }));
        added++;
      }
      if (added > 0) {
        setFeedback({
          type: "success",
          text: `已添加 ${added} 张相纸，补充短注后点「保存主页」即可夹贴到扉页。`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "网络异常，相纸上传中断。" });
    } finally {
      setUploadingTarget(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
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
      setAvatarBroken(false);
      setEditing(false);
      setFeedback({ type: "success", text: "主页信息已保存生效。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  };

  const updateLink = (idx: number, patch: Partial<ProfileLink>) =>
    setDraft((prev) => ({
      ...prev,
      links: prev.links.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    }));
  const addLink = (preset?: Partial<ProfileLink>) =>
    setDraft((prev) => ({
      ...prev,
      links: [
        ...prev.links,
        {
          label: preset?.label ?? "",
          url: preset?.url ?? "",
          handle: preset?.handle ?? "",
        },
      ],
    }));
  const removeLink = (idx: number) =>
    setDraft((prev) => ({
      ...prev,
      links: prev.links.filter((_, i) => i !== idx),
    }));
  const updatePhoto = (idx: number, patch: Partial<ProfilePhoto>) =>
    setDraft((prev) => ({
      ...prev,
      photos: (prev.photos ?? []).map((p, i) =>
        i === idx ? { ...p, ...patch } : p,
      ),
    }));
  const removePhoto = (idx: number) =>
    setDraft((prev) => ({
      ...prev,
      photos: (prev.photos ?? []).filter((_, i) => i !== idx),
    }));
  const addSection = () =>
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `sec-${Date.now()}`,
          icon: "·",
          title: "新兴趣分组",
          items: [{ name: "", note: "" }],
        },
      ],
    }));
  const updateSection = (idx: number, patch: Partial<ProfileSection>) =>
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === idx ? { ...s, ...patch } : s,
      ),
    }));
  const removeSection = (idx: number) =>
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx),
    }));
  const addSectionItem = (secIdx: number) =>
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx ? { ...s, items: [...s.items, { name: "", note: "" }] } : s,
      ),
    }));
  const updateSectionItem = (
    secIdx: number,
    itemIdx: number,
    patch: Partial<ProfileInterestItem>,
  ) =>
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
  const removeSectionItem = (secIdx: number, itemIdx: number) =>
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx
          ? { ...s, items: s.items.filter((_, j) => j !== itemIdx) }
          : s,
      ),
    }));

  const resolvedAvatar = normalizeMediaUrl(profile.avatarUrl);
  const resolvedDraftAvatar = normalizeMediaUrl(draft.avatarUrl);
  const resolvedBanner = normalizeMediaUrl(profile.bannerUrl);
  const resolvedDraftBanner = normalizeMediaUrl(draft.bannerUrl);

  return (
    <div>
      {feedback && (
        <div
          role="status"
          className={`mb-6 flex items-center justify-between border border-border bg-surface px-4 py-2.5 text-xs ${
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

      {/* 站长在线编辑面板 */}
      {isOwner && editing && (
        <section className="mb-10 space-y-6 border border-line-strong bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                编辑主页与扉页资料
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后直接写入私有仓库 <code className="font-mono">content/profile.json</code>。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-[3px] border border-border px-3 py-1.5 text-xs text-muted hover:border-line-strong hover:text-foreground cursor-pointer"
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
                {saving ? "保存中…" : "保存主页"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-muted">网站名称</span>
              <input
                type="text"
                value={draft.siteTitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, siteTitle: e.target.value }))
                }
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">署名 / 昵称</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">首屏竖排大字标语（按逗号或回车自然分列）</span>
              <textarea
                rows={2}
                value={draft.heroTitle ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                }
                placeholder={DEFAULT_HERO_TITLE}
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 font-serif text-sm leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">序言简介</span>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, bio: e.target.value }))
                }
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-xs leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">近况（留空自动隐藏）</span>
              <input
                type="text"
                value={draft.nowDoing ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, nowDoing: e.target.value }))
                }
                placeholder="例如：最近学习 AI 底层内容"
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 sm:col-span-2">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border bg-background font-serif text-sm text-accent">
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
                disabled={uploadingTarget !== null}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingTarget === "avatar" ? "上传中…" : "上传头像"}
              </button>
              {draft.avatarUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, avatarUrl: "" }))
                  }
                  className="text-xs text-muted hover:text-accent cursor-pointer"
                >
                  清除头像
                </button>
              )}

              <input
                ref={bannerInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleBannerUpload(file);
                }}
              />
              <button
                type="button"
                disabled={uploadingTarget !== null}
                onClick={() => bannerInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingTarget === "banner"
                  ? "上传中…"
                  : resolvedDraftBanner
                    ? "更换扉页静图"
                    : "上传扉页静图（可选）"}
              </button>
              {draft.bannerUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, bannerUrl: "" }))
                  }
                  className="text-xs text-muted hover:text-accent cursor-pointer"
                >
                  恢复动态秋水画幅
                </button>
              )}
            </div>
          </div>

          {/* 扉页夹贴相纸管理 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                扉页夹贴相纸（主页展示前 3 张）
              </span>
              <div>
                <input
                  ref={photoInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handlePhotoUpload(e.target.files);
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingTarget !== null}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-border px-3 py-1.5 text-xs text-accent hover:border-accent cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingTarget === "photo" ? "上传中…" : "+ 上传相纸"}
                </button>
              </div>
            </div>
            {(draft.photos ?? []).map((photo, idx) => (
              <div
                key={photo.id || idx}
                className="grid grid-cols-1 items-center gap-2 border border-border bg-background p-2 sm:grid-cols-[56px_1fr_120px_30px]"
              >
                <div className="h-10 w-14 overflow-hidden border border-border bg-surface-subtle">
                  {normalizeMediaUrl(photo.url) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={normalizeMediaUrl(photo.url)}
                      alt={photo.caption}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <input
                  type="text"
                  value={photo.caption}
                  onChange={(e) =>
                    updatePhoto(idx, { caption: e.target.value })
                  }
                  placeholder="相纸短注"
                  className="border border-border bg-background px-2 py-1 text-xs text-foreground"
                />
                <input
                  type="text"
                  value={photo.date ?? ""}
                  onChange={(e) => updatePhoto(idx, { date: e.target.value })}
                  placeholder="2026-12"
                  className="border border-border bg-background px-2 py-1 font-mono text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(idx)}
                  aria-label="删除相纸"
                  className="inline-flex h-7 w-7 items-center justify-center border border-border text-muted hover:text-accent cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          {/* 联系方式 */}
          <div className="space-y-2.5 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-foreground">
                  联系方式与外链
                </span>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  QQ / 微信 / 邮箱直接填「账号或邮箱」（前台一键复制，不弹窗跳转）；GitHub 等网站填「跳转网址」。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => addLink({ label: "QQ" })}
                  className="text-accent hover:underline cursor-pointer"
                >
                  + QQ
                </button>
                <button
                  type="button"
                  onClick={() => addLink({ label: "邮箱" })}
                  className="text-accent hover:underline cursor-pointer"
                >
                  + 邮箱
                </button>
                <button
                  type="button"
                  onClick={() => addLink({ label: "微信" })}
                  className="text-accent hover:underline cursor-pointer"
                >
                  + 微信
                </button>
                <button
                  type="button"
                  onClick={() => addLink()}
                  className="inline-flex items-center gap-0.5 text-accent hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  网站 / 其他
                </button>
              </div>
            </div>
            {draft.links.length > 0 && (
              <div className="hidden grid-cols-[100px_1fr_1fr_30px] gap-2 font-mono text-[11px] text-ink-muted sm:grid">
                <span>名称</span>
                <span>账号 / 邮箱（点击复制）</span>
                <span>跳转网址（仅网站选填）</span>
                <span />
              </div>
            )}
            {draft.links.map((link, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 sm:grid-cols-[100px_1fr_1fr_30px]"
              >
                <input
                  type="text"
                  value={link.label}
                  onChange={(e) => updateLink(idx, { label: e.target.value })}
                  placeholder="如 QQ / 邮箱 / GitHub"
                  className="border border-border bg-background px-2 py-1 text-xs text-foreground"
                />
                <input
                  type="text"
                  value={link.handle ?? ""}
                  onChange={(e) => updateLink(idx, { handle: e.target.value })}
                  placeholder="QQ号 / 邮箱 / 微信号"
                  className="border border-border bg-background px-2 py-1 font-mono text-xs text-foreground"
                />
                <input
                  type="text"
                  value={link.url ?? ""}
                  onChange={(e) => updateLink(idx, { url: e.target.value })}
                  placeholder="https://...（QQ/邮箱留空）"
                  className="border border-border bg-background px-2 py-1 font-mono text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() => removeLink(idx)}
                  aria-label="删除链接"
                  className="inline-flex h-7 w-7 items-center justify-center border border-border text-muted hover:text-accent cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          {/* 爱好分组 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                喜欢的一些东西（书末版权页，空分组自动隐藏）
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
            {draft.sections.map((sec, secIdx) => (
              <div
                key={sec.id || secIdx}
                className="space-y-2 border border-border bg-background p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) =>
                      updateSection(secIdx, { title: e.target.value })
                    }
                    placeholder="分组名称"
                    className="flex-1 border border-border bg-background px-2 py-1 text-xs font-medium text-foreground"
                  />
                  <button
                    type="button"
                    onClick={() => addSectionItem(secIdx)}
                    className="border border-border px-2 py-1 text-xs text-accent cursor-pointer"
                  >
                    + 加条目
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSection(secIdx)}
                    aria-label="删除分组"
                    className="inline-flex h-7 w-7 items-center justify-center border border-border text-muted hover:text-accent cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                {sec.items.map((it, itIdx) => (
                  <div
                    key={itIdx}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_28px]"
                  >
                    <input
                      type="text"
                      value={it.name}
                      onChange={(e) =>
                        updateSectionItem(secIdx, itIdx, {
                          name: e.target.value,
                        })
                      }
                      placeholder="名称"
                      className="border border-border bg-background px-2 py-1 text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={it.note ?? ""}
                      onChange={(e) =>
                        updateSectionItem(secIdx, itIdx, {
                          note: e.target.value,
                        })
                      }
                      placeholder="旁注（可选）"
                      className="border border-border bg-background px-2 py-1 text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => removeSectionItem(secIdx, itIdx)}
                      aria-label="删除条目"
                      className="inline-flex h-7 w-7 items-center justify-center border border-border text-muted hover:text-accent cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* 可选：公开文章 Giscus 表情共鸣与评论配置 */}
          <details
            open={Boolean(draft.giscus?.repo)}
            className="border-t border-border pt-4 text-xs"
          >
            <summary className="cursor-pointer select-none font-medium text-foreground">
              公开文章评论与表情共鸣设置（Giscus · 可选，留空则不开启）
            </summary>
            <p className="mt-1.5 text-muted">
              前往 <code className="font-mono">giscus.app/zh-CN</code> 选择公开仓库后填入 4 项参数即可（私密文章与草稿物理隔离，绝不加载）。
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={draft.giscus?.repo ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    giscus: {
                      repo: e.target.value,
                      repoId: prev.giscus?.repoId ?? "",
                      category: prev.giscus?.category ?? "",
                      categoryId: prev.giscus?.categoryId ?? "",
                    },
                  }))
                }
                placeholder="公开仓库（如 theGu218/my-blog-comments）"
                className="border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
              />
              <input
                type="text"
                value={draft.giscus?.repoId ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    giscus: {
                      repo: prev.giscus?.repo ?? "",
                      repoId: e.target.value,
                      category: prev.giscus?.category ?? "",
                      categoryId: prev.giscus?.categoryId ?? "",
                    },
                  }))
                }
                placeholder="data-repo-id"
                className="border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
              />
              <input
                type="text"
                value={draft.giscus?.category ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    giscus: {
                      repo: prev.giscus?.repo ?? "",
                      repoId: prev.giscus?.repoId ?? "",
                      category: e.target.value,
                      categoryId: prev.giscus?.categoryId ?? "",
                    },
                  }))
                }
                placeholder="Discussion 分类名"
                className="border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
              />
              <input
                type="text"
                value={draft.giscus?.categoryId ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    giscus: {
                      repo: prev.giscus?.repo ?? "",
                      repoId: prev.giscus?.repoId ?? "",
                      category: prev.giscus?.category ?? "",
                      categoryId: e.target.value,
                    },
                  }))
                }
                placeholder="data-category-id"
                className="border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
              />
            </div>
          </details>
        </section>
      )}

      {/* 1. 首屏：左横序（简介、联系方式、近况） + 右竖排四列大字 */}
      <section className="qs-v-hero">
        <div className="qs-v-preface qs-v-late">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {resolvedAvatar && !avatarBroken ? (
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-border bg-surface-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolvedAvatar}
                    alt={profile.name}
                    onError={() => setAvatarBroken(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong font-serif text-sm font-semibold text-accent"
                >
                  {(profile.name.trim() || "顾").slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-serif text-sm font-semibold text-foreground">
                  {profile.name}
                </p>
                {profile.tagline && (
                  <p className="truncate font-mono text-[11px] text-ink-muted">
                    {profile.tagline}
                  </p>
                )}
              </div>
            </div>

            {isOwner && !editing && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex shrink-0 items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                编辑主页
              </button>
            )}
          </div>

          <p className="whitespace-pre-line text-sm leading-[1.9] text-muted">
            {profile.bio}
          </p>

          {profile.nowDoing && (
            <p className="mt-4 font-mono text-xs leading-relaxed text-ink-muted">
              <span className="mr-2 text-accent">近况</span>
              <span className="text-foreground">{profile.nowDoing}</span>
            </p>
          )}

          {profile.links.length > 0 && (
            <div className="qs-v-contacts">
              {profile.links.map((link, idx) => {
                const key = `${link.label}-${idx}`;
                const isWebUrl = Boolean(
                  link.url && /^https?:\/\//i.test(link.url),
                );
                if (isWebUrl && link.url) {
                  return (
                    <a
                      key={key}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.handle || link.url}
                      className="qs-ext-link inline-flex items-center gap-1"
                    >
                      <span>{link.label}</span>
                      <span className="qs-ext-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                  );
                }
                const copyValue = (
                  link.handle ||
                  (link.url?.replace(/^mailto:/i, "") ?? "")
                ).trim();
                if (copyValue) {
                  const isHit = copiedState?.key === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleCopyContact(key, copyValue)}
                      title={`点击复制 ${link.label}`}
                    >
                      <span>{link.label} </span>
                      <span className="text-muted">{copyValue}</span>
                      {isHit && (
                        <span role="status" className="ml-1.5 text-accent">
                          {copiedState.text}
                        </span>
                      )}
                    </button>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>

        {/* 右侧竖排四列大字 */}
        <div
          className="qs-v-cols"
          role="heading"
          aria-level={1}
          aria-label={heroCols.join("")}
        >
          {heroCols.map((colText, idx) => (
            <div
              key={`${colText}-${idx}`}
              className="qs-v-col"
              style={{ "--col-i": idx } as React.CSSProperties}
            >
              <span aria-hidden="true">{colText}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. 扉页 21:9 画幅 + 下缘斜夹相纸（无照片时画幅独撑，不渲染空条带） */}
      <section className="qs-v-frontis" aria-label="扉页画幅与留存的相纸">
        <QiushuiBanner
          bannerUrl={resolvedBanner || undefined}
          ratio="21/9"
          showCaption={false}
          pauseOffscreen
        />

        {topPhotos.length > 0 && (
          <div ref={stripRef} className="qs-v-photo-strip">
            {topPhotos.map((photo, idx) => {
              const imgSrc = normalizeMediaUrl(photo.url);
              const rot = POLAROID_ROTS[idx % POLAROID_ROTS.length];
              return (
                <button
                  key={photo.id || idx}
                  type="button"
                  style={{ "--rot": rot } as React.CSSProperties}
                  onClick={(e) =>
                    setLightboxState({
                      item: {
                        src: imgSrc,
                        caption: photo.caption,
                        date: photo.date,
                      },
                      trigger: e.currentTarget,
                    })
                  }
                  className="qs-v-polaroid"
                >
                  <span className="block aspect-[4/3] w-full overflow-hidden border border-border bg-surface-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgSrc}
                      alt={photo.caption}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <span className="mt-2 block truncate font-serif text-xs text-muted">
                    {photo.caption}
                    {photo.date ? ` · ${photo.date}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] tracking-[0.06em] text-ink-muted">
          <span>
            {resolvedBanner
              ? "扉页画幅"
              : "扉页画幅 · 日间远山微澜 / 夜间星屑秋水"}
          </span>
          {topPhotos.length > 0 ? (
            <span>相纸 {topPhotos.length} 张 · 点击放大</span>
          ) : isOwner && !editing ? (
            <button
              type="button"
              onClick={openEditor}
              className="text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              + 夹一张相纸
            </button>
          ) : (
            <span>21 : 9</span>
          )}
        </div>
      </section>

      {/* 3. 无外框 52 周双模式贡献热力图横带 */}
      <ContributionHeatmap
        github={githubCalendar}
        writing={writingCalendar}
        variant="band"
        heading="落笔与留迹"
      />

      {/* 4. 书房最新落笔（3 行） */}
      <section className="mt-9" aria-label="书房最新落笔">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-[17px] font-semibold tracking-[0.06em] text-foreground">
            书房最新落笔
            <small className="ml-2.5 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted">
              近期札记速览
            </small>
          </h2>
          <Link
            href="/study"
            className="font-mono text-xs text-accent transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            进入书房 →
          </Link>
        </div>

        {recentPosts.length === 0 ? (
          <p className="py-6 text-xs text-muted">书房暂未落笔公开札记。</p>
        ) : (
          <div>
            {recentPosts.map((post) => (
              <Link
                key={`${post.visibility}-${post.slug}`}
                href={`/posts/${encodeURIComponent(post.slug)}`}
                className="qs-row flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 py-4 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span
                  className={`shrink-0 font-mono text-xs ${
                    post.timeline.isFuzzy
                      ? "italic text-accent"
                      : "text-ink-muted"
                  }`}
                >
                  {post.timeline.displayDate}
                </span>
                <span
                  className="qs-row-title min-w-0 flex-1 truncate font-serif text-base font-semibold hover:text-accent"
                  style={{ viewTransitionName: `post-title-${post.slug}` }}
                >
                  {post.title}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                  {post.category} · 约 {post.readingMinutes} 分钟
                  {isOwner && post.visibility !== "public"
                    ? ` · ${post.visibility === "private" ? "私密" : "草稿"}`
                    : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 5. 书末版权页：喜欢的一些东西（无装饰编号双列，空分组自动隐藏） */}
      {(nonEmptySections.length > 0 || (isOwner && !editing)) && (
        <section className="mt-10" aria-label="喜欢的一些东西">
          <h2 className="mb-3 font-serif text-[17px] font-semibold tracking-[0.06em] text-foreground">
            喜欢的一些东西
            <small className="ml-2.5 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted">
              个人爱好与精神角落
            </small>
          </h2>

          {nonEmptySections.length > 0 ? (
            <div className="qs-v-colophon">
              {nonEmptySections.map((sec, idx) => (
                <div key={sec.id || idx}>
                  <h3>{sec.title}</h3>
                  <ul>
                    {sec.items.map((item, itemIdx) => (
                      <li key={`${item.name}-${itemIdx}`}>
                        <span>{item.name}</span>
                        {item.note && <em>{item.note}</em>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-4 text-xs text-muted">
              <span>尚未填写个人爱好清单（访客不可见此空白区）。</span>
              <button
                type="button"
                onClick={openEditor}
                className="font-mono text-accent hover:underline cursor-pointer"
              >
                + 填写爱好清单
              </button>
            </div>
          )}
        </section>
      )}

      {/* 无障碍灯箱 */}
      <VerticalLightbox
        item={lightboxState?.item ?? null}
        returnFocusTo={lightboxState?.trigger ?? null}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
