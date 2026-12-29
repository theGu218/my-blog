"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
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
  MemoryEchoItem,
} from "@/lib/github-contributions";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { ContributionHeatmap } from "./ContributionHeatmap";
import { QiushuiBanner } from "./QiushuiBanner";
import { RevealBlock } from "./RevealMotion";

export interface HomeRecentPost extends PostSummary {
  timeline: PostTimelineInfo;
}

export interface HomeMomentPreview {
  id: string;
  content: string;
  createdAt: string;
  location?: string;
  visibility?: "public" | "private";
}

interface BentoHomeViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  githubCalendar: GitHubContributionCalendar;
  writingCalendar: BlogWritingCalendar;
  memoryEcho: MemoryEchoItem | null;
  recentPosts: HomeRecentPost[];
  allVisibleSlugs: string[];
  recentMoments?: HomeMomentPreview[];
}

const DEFAULT_HERO_TITLE = "保持好奇，持续探索，\n慢慢成为自己想成为的人。";

function splitBioParagraphs(bio: string): string[] {
  const lines = bio
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length <= 2) return lines;
  const mid = Math.ceil(lines.length / 2);
  return [lines.slice(0, mid).join(" "), lines.slice(mid).join(" ")];
}

function formatIndex(idx: number): string {
  return String(idx + 1).padStart(2, "0");
}

/**
 * 《秋水记》Bento 模块化首页：
 * 1. 主名片与近况（内部无冗余色块胶囊框） + 动态秋水画幅 / 相纸手账
 * 2. 双模式 52 周贡献绿格子（GitHub 代码贡献 / 博客写作足迹）
 * 3. 浮光短札 + 往昔回响与随机漫步 + 在研项目精选
 * 4. 喜欢的一些东西（2×2 个人爱好分组清单，位于最新落笔正上方）
 * 5. 书房最新落笔（直通 /study 双栏时间轴）
 */
export function BentoHomeView({
  initialProfile,
  isOwner,
  githubCalendar,
  writingCalendar,
  memoryEcho,
  recentPosts,
  allVisibleSlugs,
  recentMoments = [],
}: BentoHomeViewProps) {
  const router = useRouter();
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
  const [lightboxPhoto, setLightboxPhoto] = useState<ProfilePhoto | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const openEditor = () => {
    const cloned = structuredClone(profile);
    cloned.photos = cloned.photos ?? [];
    cloned.projects = cloned.projects ?? [];
    setDraft(cloned);
    setFeedback(null);
    setEditing(true);
  };

  const handleRandomWalk = () => {
    if (allVisibleSlugs.length === 0) return;
    const slug =
      allVisibleSlugs[Math.floor(Math.random() * allVisibleSlugs.length)];
    router.push(`/posts/${encodeURIComponent(slug)}`);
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
        setFeedback({
          type: "success",
          text: "头像已上传，点「保存主页」后生效。",
        });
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
          text: "静态横幅图已上传，点「保存主页」后生效（清空即可恢复动态水墨秋水画幅）。",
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
        const defaultCaption =
          file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "留存瞬间";
        const newPhoto: ProfilePhoto = {
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: path,
          caption: defaultCaption,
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
          text: `已添加 ${added} 张相纸照片，可补充配文后点「保存主页」。`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "网络异常，照片上传中断。" });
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
      setEditing(false);
      setFeedback({ type: "success", text: "主页信息已保存生效。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  };

  const copyContact = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // 忽略不支持剪贴板权限的环境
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
      links: [...prev.links, { label: "", url: "", handle: "" }],
    }));
  };

  const removeLink = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      links: prev.links.filter((_, i) => i !== idx),
    }));
  };

  const updatePhoto = (idx: number, patch: Partial<ProfilePhoto>) => {
    setDraft((prev) => ({
      ...prev,
      photos: (prev.photos ?? []).map((p, i) =>
        i === idx ? { ...p, ...patch } : p,
      ),
    }));
  };

  const removePhoto = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      photos: (prev.photos ?? []).filter((_, i) => i !== idx),
    }));
  };

  const addSection = () => {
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
  const resolvedBanner = normalizeMediaUrl(profile.bannerUrl);
  const resolvedDraftBanner = normalizeMediaUrl(draft.bannerUrl);

  const heroTitleText = profile.heroTitle?.trim() || DEFAULT_HERO_TITLE;
  const bioParagraphs = splitBioParagraphs(profile.bio);
  const photos = profile.photos ?? [];
  const projects = profile.projects ?? [];
  const featuredProject = projects[0] ?? null;
  const nonEmptySections = profile.sections.filter((s) => s.items.length > 0);

  return (
    <div className="study-wide space-y-5 pb-6">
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

      {/* 站长在线编辑面板 */}
      {isOwner && editing && (
        <section className="qs-bento-card space-y-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                编辑个人主页与站点信息
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后直接写入私有仓库 <code className="font-mono">content/profile.json</code>，即时生效。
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
                placeholder="秋水记"
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-line-strong focus:outline-none"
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
                placeholder="顾梣"
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">
                主名片大号思源宋体标语（可用回车分行，留空使用默认标语）
              </span>
              <textarea
                rows={2}
                value={draft.heroTitle ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                }
                placeholder={DEFAULT_HERO_TITLE}
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 font-serif text-sm leading-6 text-foreground focus:border-line-strong focus:outline-none"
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
                placeholder="自动化大三在读，深度思考中"
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">关于我正文</span>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, bio: e.target.value }))
                }
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-xs leading-6 text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">近况（单行纯文字展示，留空自动隐藏）</span>
              <input
                type="text"
                value={draft.nowDoing ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, nowDoing: e.target.value }))
                }
                placeholder="例如：最近在学现代控制状态观测器与 AI 底层原理"
                className="w-full rounded-[3px] border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 sm:col-span-2">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-border bg-background font-serif text-base text-accent">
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

              <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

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
                    ? "更换静态横幅图"
                    : "上传静态横幅图（可选）"}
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

          {/* 相纸照片管理 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-foreground">
                  留存的相纸手账
                </span>
                <p className="mt-0.5 text-xs text-muted">
                  公开展示，单张不超过 4MB；留空时前台仅展示动态秋水画幅。
                </p>
              </div>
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
                  {uploadingTarget === "photo" ? "上传中…" : "+ 上传相纸照片"}
                </button>
              </div>
            </div>

            {(draft.photos ?? []).length > 0 && (
              <div className="space-y-2">
                {(draft.photos ?? []).map((photo, idx) => {
                  const thumbUrl = normalizeMediaUrl(photo.url);
                  return (
                    <div
                      key={photo.id || idx}
                      className="grid grid-cols-1 items-center gap-2.5 border border-border bg-background p-2.5 sm:grid-cols-[64px_1fr_130px_32px]"
                    >
                      <div className="h-12 w-16 overflow-hidden rounded-[2px] border border-border bg-surface-subtle">
                        {thumbUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumbUrl}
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
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                      <input
                        type="text"
                        value={photo.date ?? ""}
                        onChange={(e) =>
                          updatePhoto(idx, { date: e.target.value })
                        }
                        placeholder="日期如 2026-12"
                        className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label="删除照片"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 外部链接与联系方式编辑 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                外部链接与联系方式
              </span>
              <button
                type="button"
                onClick={addLink}
                className="inline-flex items-center gap-1 text-xs text-accent hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                新增一项
              </button>
            </div>
            <div className="space-y-2">
              {draft.links.map((link, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[110px_1fr_160px_32px]"
                >
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => updateLink(idx, { label: e.target.value })}
                    placeholder="名称（如 QQ/邮箱）"
                    className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <input
                    type="text"
                    value={link.url ?? ""}
                    onChange={(e) => updateLink(idx, { url: e.target.value })}
                    placeholder="网址或邮箱（QQ/微信可留空）"
                    className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <input
                    type="text"
                    value={link.handle ?? ""}
                    onChange={(e) =>
                      updateLink(idx, { handle: e.target.value })
                    }
                    placeholder="账号 / 备注"
                    className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeLink(idx)}
                    aria-label="删除此项"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 喜欢的一些东西（兴趣爱好分组编辑） */}
          <div className="space-y-4 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                喜欢的一些东西（位于主页底部「书房最新落笔」正上方，空分组自动隐藏）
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

            <div className="space-y-3">
              {draft.sections.map((sec, secIdx) => (
                <div
                  key={sec.id || secIdx}
                  className="space-y-3 border border-border bg-background p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-accent">
                      {formatIndex(secIdx)}
                    </span>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) =>
                        updateSection(secIdx, { title: e.target.value })
                      }
                      placeholder="分组标题（如 喜欢的歌手）"
                      className="min-w-[160px] flex-1 rounded-[3px] border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground focus:border-line-strong focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => addSectionItem(secIdx)}
                      className="rounded-[3px] border border-border px-2.5 py-1 text-xs text-accent hover:border-accent cursor-pointer"
                    >
                      + 加条目
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(secIdx)}
                      aria-label="删除整个分组"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {sec.items.length > 0 && (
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
                            placeholder="名称"
                            className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                          />
                          <input
                            type="text"
                            value={item.note ?? ""}
                            onChange={(e) =>
                              updateSectionItem(secIdx, itemIdx, {
                                note: e.target.value,
                              })
                            }
                            placeholder="简短个人短评（可选）"
                            className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeSectionItem(secIdx, itemIdx)}
                            aria-label="删除条目"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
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

          {/* 可选：公开文章 Giscus 表情共鸣与评论配置 */}
          <details
            open={Boolean(draft.giscus?.repo)}
            className="border-t border-border pt-4 text-xs"
          >
            <summary className="cursor-pointer select-none font-medium text-foreground">
              公开文章评论与表情共鸣设置（Giscus · 可选，留空则不开启）
            </summary>
            <p className="mt-1.5 text-muted">
              前往 <code className="font-mono">giscus.app/zh-CN</code> 选择一个公开 GitHub Discussions 仓库后，将生成的 4 项参数填入下方即可（私密文章与草稿自动物理隔离，绝不加载评论框）。
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                placeholder="data-repo-id（如 R_kgDO...）"
                className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                placeholder="Discussion 分类名（如 General / Announcements）"
                className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                placeholder="data-category-id（如 DIC_kwDO...）"
                className="rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </div>
          </details>
        </section>
      )}

      {/* 第一行：主名片与近况(7列) + 动态秋水画幅与留存相纸(5列) */}
      <RevealBlock className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="qs-bento-card flex flex-col justify-between space-y-5 p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                {resolvedAvatar ? (
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvedAvatar}
                      alt={profile.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line-strong font-serif text-base font-semibold text-accent">
                    {(profile.name.trim() || "顾").slice(0, 1)}
                  </div>
                )}
                <div>
                  <p className="font-serif text-lg font-semibold text-foreground">
                    {profile.name}
                  </p>
                  {profile.tagline && (
                    <p className="mt-0.5 text-xs text-muted">
                      {profile.tagline}
                    </p>
                  )}
                </div>
              </div>

              {isOwner && !editing && (
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer"
                >
                  <PenLine className="h-3 w-3" aria-hidden="true" />
                  编辑主页
                </button>
              )}
            </div>

            <h1 className="whitespace-pre-line pt-1 font-serif text-2xl font-semibold leading-[1.32] tracking-wide text-foreground sm:text-[32px]">
              {heroTitleText}
            </h1>

            <div className="space-y-2.5 text-xs leading-[1.85] text-muted sm:text-sm">
              {bioParagraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </div>

          {/* 底部近况（纯文字细线，不套灰色长条方框）与外部联系方式 */}
          <div className="space-y-3 border-t border-border pt-3.5">
            {profile.nowDoing && (
              <p className="text-xs leading-relaxed text-muted">
                <span className="mr-2 font-mono text-accent">近况 ·</span>
                <span className="text-foreground">{profile.nowDoing}</span>
              </p>
            )}

            {profile.links.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-foreground">
                {profile.links.map((link, idx) => {
                  const key = `${link.label}-${idx}`;
                  if (link.url) {
                    const isMail = link.url.startsWith("mailto:");
                    return (
                      <a
                        key={key}
                        href={link.url}
                        target={isMail ? undefined : "_blank"}
                        rel={isMail ? undefined : "noopener noreferrer"}
                        title={link.handle || link.url}
                        className="qs-ext-link inline-flex items-center gap-1 border-b border-line-strong pb-0.5 transition-colors hover:border-accent hover:text-accent"
                      >
                        <span>
                          {isMail && link.handle
                            ? `${link.label} ${link.handle}`
                            : link.label}
                        </span>
                        <span className="qs-ext-arrow" aria-hidden="true">
                          ↗
                        </span>
                      </a>
                    );
                  }
                  if (link.handle) {
                    const isCopied = copiedKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          void copyContact(key, link.handle ?? "")
                        }
                        title="点击复制"
                        className="inline-flex items-center gap-1.5 border-b border-dashed border-line-strong pb-0.5 text-foreground transition-colors hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <span>{link.label}</span>
                        <span className="text-muted">{link.handle}</span>
                        {isCopied && (
                          <span className="text-accent">已复制</span>
                        )}
                      </button>
                    );
                  }
                  return null;
                })}
              </div>
            )}
          </div>
        </section>

        {/* 右侧：动态秋水画幅 & 留存的相纸手账 */}
        <section className="qs-bento-card flex flex-col justify-between overflow-hidden p-4 sm:p-5 lg:col-span-5">
          <QiushuiBanner bannerUrl={resolvedBanner || undefined} />

          {photos.length > 0 ? (
            <div className="mt-4 space-y-2.5 border-t border-border pt-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-serif font-semibold text-foreground">
                  留存的相纸手账
                </span>
                <span className="font-mono text-ink-muted">
                  {photos.length} 张 · 点击放大
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
                {photos.slice(0, 2).map((photo, idx) => {
                  const imgSrc = normalizeMediaUrl(photo.url);
                  if (!imgSrc) return null;
                  return (
                    <figure
                      key={photo.id || idx}
                      onClick={() => setLightboxPhoto(photo)}
                      className="cursor-zoom-in space-y-1.5"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-[3px] border border-border bg-surface-subtle">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgSrc}
                          alt={photo.caption}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                      </div>
                      <figcaption className="truncate font-serif text-xs text-muted">
                        {photo.caption}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </div>
          ) : (
            isOwner &&
            !editing && (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-ink-muted">
                <span>可上传喜欢的日常相纸（访客不显示此提示）</span>
                <button
                  type="button"
                  onClick={openEditor}
                  className="font-mono text-accent hover:underline cursor-pointer"
                >
                  + 上传相纸
                </button>
              </div>
            )
          )}
        </section>
      </RevealBlock>

      {/* 第二行：全宽双模式 52 周贡献绿格子 */}
      <RevealBlock delay={1}>
        <ContributionHeatmap
          github={githubCalendar}
          writing={writingCalendar}
        />
      </RevealBlock>

      {/* 第三行：浮光短札 + 往昔回响与随机漫步 + 在研项目精选 */}
      <RevealBlock
        delay={1}
        className="grid grid-cols-1 gap-4 md:grid-cols-12"
      >
        {/* 1. 浮光 · 碎碎念 */}
        <section className="qs-bento-card flex flex-col justify-between space-y-3 p-5 md:col-span-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-border pb-2 text-xs">
              <h2 className="font-serif text-sm font-semibold text-foreground">
                浮光 · 碎碎念
              </h2>
              <Link
                href="/moments"
                className="font-mono text-accent transition-opacity hover:opacity-80"
              >
                全部 →
              </Link>
            </div>

            {recentMoments.length === 0 ? (
              <p className="py-4 text-xs leading-relaxed text-muted">
                随手记下一闪而过的念头或实验小记，无需长篇大论。
              </p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {recentMoments.slice(0, 2).map((m) => (
                  <div key={m.id} className="space-y-1 py-2.5 first:pt-1 last:pb-0">
                    <p className="line-clamp-2 leading-relaxed text-foreground">
                      {m.content}
                    </p>
                    <p className="font-mono text-ink-muted">
                      {m.createdAt}
                      {m.location ? ` · ${m.location}` : ""}
                      {isOwner && m.visibility === "private" ? " · 私密" : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-2.5 font-mono text-xs">
            <Link
              href="/moments"
              className="text-muted transition-colors hover:text-accent"
            >
              {isOwner ? "去写一条新浮光 →" : "浏览浮光时间流 →"}
            </Link>
          </div>
        </section>

        {/* 2. 往昔回响 & 随机漫步 */}
        <section className="qs-bento-card flex flex-col justify-between space-y-3 p-5 md:col-span-4">
          {memoryEcho ? (
            <div className="space-y-2">
              <span className="font-mono text-xs text-accent">
                往昔回响 · {memoryEcho.kindLabel}
              </span>
              <p className="font-mono text-xs text-ink-muted">
                {memoryEcho.displayTime}
              </p>
              <Link
                href={`/posts/${encodeURIComponent(memoryEcho.post.slug)}`}
                className="block font-serif text-base font-semibold leading-snug text-foreground transition-colors hover:text-accent"
              >
                {memoryEcho.post.title}
              </Link>
              {memoryEcho.post.summary && (
                <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                  {memoryEcho.post.summary}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <span className="font-mono text-xs text-accent">往昔回响</span>
              <p className="py-3 text-xs leading-relaxed text-muted">
                随着札记慢慢积累，这里会自动打捞往年今日与深藏的记忆片段。
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 font-mono text-xs">
            {memoryEcho ? (
              <Link
                href={`/posts/${encodeURIComponent(memoryEcho.post.slug)}`}
                className="text-muted transition-colors hover:text-foreground"
              >
                重温此篇 →
              </Link>
            ) : (
              <span className="text-ink-muted">记忆档案</span>
            )}
            {allVisibleSlugs.length > 0 && (
              <button
                type="button"
                onClick={handleRandomWalk}
                className="border-b border-accent pb-0.5 font-medium text-accent transition-opacity hover:opacity-80 cursor-pointer"
              >
                随机漫步一篇 →
              </button>
            )}
          </div>
        </section>

        {/* 3. 正在折腾的项目 */}
        <section className="qs-bento-card flex flex-col justify-between space-y-3 p-5 md:col-span-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-border pb-2 text-xs">
              <h2 className="font-serif text-sm font-semibold text-foreground">
                正在折腾的项目
              </h2>
              <Link
                href="/projects"
                className="font-mono text-accent transition-opacity hover:opacity-80"
              >
                全部{projects.length > 0 ? ` (${projects.length})` : ""} →
              </Link>
            </div>

            {featuredProject ? (
              <div className="space-y-2 pt-0.5">
                {featuredProject.coverUrl &&
                  normalizeMediaUrl(featuredProject.coverUrl) && (
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-[3px] border border-border bg-surface-subtle">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={normalizeMediaUrl(featuredProject.coverUrl)}
                        alt={featuredProject.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-serif text-base font-semibold text-foreground">
                    {featuredProject.name}
                  </h3>
                  {featuredProject.status && (
                    <span className="font-mono text-xs text-ink-muted">
                      {featuredProject.status}
                    </span>
                  )}
                </div>
                {featuredProject.summary && (
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                    {featuredProject.summary}
                  </p>
                )}
              </div>
            ) : (
              <p className="py-4 text-xs leading-relaxed text-muted">
                安放亲手做过的小作品、课程仿真实验与技术折腾记录。
              </p>
            )}
          </div>

          <div className="border-t border-border pt-2.5 font-mono text-xs">
            {featuredProject?.postSlug ? (
              <Link
                href={`/posts/${encodeURIComponent(featuredProject.postSlug)}`}
                className="text-accent transition-opacity hover:opacity-80"
              >
                阅读关联复盘文章 →
              </Link>
            ) : (
              <Link
                href="/projects"
                className="text-muted transition-colors hover:text-accent"
              >
                前往项目陈列室 →
              </Link>
            )}
          </div>
        </section>
      </RevealBlock>

      {/* 第四行（按约定置于「书房最新落笔」正上方）：喜欢的一些东西（个人爱好 2×2 分组清单） */}
      {(nonEmptySections.length > 0 || (isOwner && !editing)) && (
        <RevealBlock delay={2}>
          <section className="qs-bento-card space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2 className="font-serif text-lg font-semibold text-foreground">
                  喜欢的一些东西
                </h2>
                <span className="font-mono text-xs text-ink-muted">
                  个人爱好与精神角落
                </span>
              </div>
              {nonEmptySections.length > 0 && (
                <span className="font-mono text-xs text-accent">
                  {formatIndex(nonEmptySections.length)} 分组
                </span>
              )}
            </div>

            {nonEmptySections.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-10 gap-y-7 md:grid-cols-2">
                {nonEmptySections.map((sec, secIdx) => (
                  <div key={sec.id || secIdx} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 border-b border-line-strong pb-1.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs text-accent">
                          {formatIndex(secIdx)}
                        </span>
                        <h3 className="font-serif text-sm font-semibold text-foreground sm:text-base">
                          {sec.title}
                        </h3>
                      </div>
                      <span className="font-mono text-xs text-ink-muted">
                        {sec.items.length}
                      </span>
                    </div>

                    <ul className="divide-y divide-border">
                      {sec.items.map((item, idx) => (
                        <li
                          key={`${item.name}-${idx}`}
                          className="flex flex-col gap-0.5 py-2 text-xs sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:text-sm"
                        >
                          <span className="shrink-0 font-medium text-foreground">
                            {item.name}
                          </span>
                          {item.note && (
                            <span className="text-xs text-muted sm:text-right">
                              {item.note}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs text-muted">
                <span>尚未填写个人爱好清单（访客不会看到此空白模块）。</span>
                <button
                  type="button"
                  onClick={openEditor}
                  className="font-mono text-accent hover:underline cursor-pointer"
                >
                  + 去填写爱好清单
                </button>
              </div>
            )}
          </section>
        </RevealBlock>
      )}

      {/* 第五行：书房最新落笔（直接连通保留的 /study 双栏时间轴） */}
      <RevealBlock delay={2}>
        <section className="qs-bento-card space-y-3 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-serif text-lg font-semibold text-foreground">
                书房最新落笔
              </h2>
              <span className="font-mono text-xs text-ink-muted">
                近期札记速览
              </span>
            </div>
            <Link
              href="/study"
              className="font-mono text-xs font-medium text-accent transition-opacity hover:opacity-80"
            >
              查看完整书房时间轴 →
            </Link>
          </div>

          {recentPosts.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">
              书房暂未发布公开札记。
            </p>
          ) : (
            <div>
              {recentPosts.map((post) => (
                <article
                  key={`${post.visibility}-${post.slug}`}
                  className="qs-row py-3.5 last:border-b-0"
                >
                  <Link
                    href={`/posts/${encodeURIComponent(post.slug)}`}
                    className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 flex-wrap items-baseline gap-3">
                      <span
                        className={`shrink-0 font-mono text-xs ${
                          post.timeline.isFuzzy
                            ? "italic text-accent"
                            : "text-ink-muted"
                        }`}
                      >
                        {post.timeline.displayDate}
                      </span>
                      <h3 className="qs-row-title truncate font-serif text-base font-semibold text-foreground">
                        {post.title}
                      </h3>
                      {isOwner && post.visibility !== "public" && (
                        <span className="shrink-0 font-mono text-xs text-accent">
                          [{post.visibility === "private" ? "私密" : "草稿"}]
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3 font-mono text-xs text-ink-muted">
                      <span>
                        {post.category} · 约 {post.readingMinutes} 分钟
                      </span>
                      <span
                        className="qs-row-arrow text-accent"
                        aria-hidden="true"
                      >
                        →
                      </span>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      </RevealBlock>

      {/* 相纸照片高清灯箱 */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.caption}
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-[6px] border border-line-strong bg-background"
          >
            <div className="flex max-h-[70vh] items-center justify-center bg-surface-subtle p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={normalizeMediaUrl(lightboxPhoto.url)}
                alt={lightboxPhoto.caption}
                className="max-h-[65vh] max-w-full rounded-[2px] object-contain"
              />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-serif text-sm text-foreground">
                  {lightboxPhoto.caption}
                </p>
                {lightboxPhoto.date && (
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    {lightboxPhoto.date}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="shrink-0 rounded-[3px] border border-line-strong px-3 py-1 text-xs text-muted transition-colors hover:text-foreground cursor-pointer"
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
