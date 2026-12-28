"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import type {
  ProfileInterestItem,
  ProfileLink,
  ProfilePhoto,
  ProfileSection,
  SiteProfile,
} from "@/lib/content";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { QiushuiBanner } from "./QiushuiBanner";
import { RevealBlock, RevealHairline } from "./RevealMotion";

interface ProfileViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  publicCount: number;
  privateCount: number;
  draftCount: number;
}

const DEFAULT_HERO_TITLE = "保持好奇，持续探索，\n慢慢成为自己想成为的人。";
const POLAROID_TILTS = [-1.4, 1.1, -0.8, 1.2, -1.0, 0.9];

function splitBioParagraphs(bio: string): string[] {
  const lines = bio
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length <= 2) return lines;
  // 若段落偏碎（如 5-6 句单行），收束合并为 2 个克制短段以保持阅读节奏
  const mid = Math.ceil(lines.length / 2);
  return [lines.slice(0, mid).join(" "), lines.slice(mid).join(" ")];
}

function formatIndex(idx: number): string {
  return String(idx + 1).padStart(2, "0");
}

/**
 * 《秋水记》扉页（个人主页）：
 * - 左右不对称大宋体首屏 + 纯文字外链
 * - 16:7 中段宽幅（原生动态秋水星河 / 可选自定义静态横幅）
 * - 01 关于我与近况（去白框，单行近况状态条）
 * - 02 留存的相纸（纸质相纸手账风格 + 点击放大灯箱）
 * - 03 喜欢的一些东西（2x2 细线陈列网格）
 * - 主人在线可视化编辑面板（支持上传头像、横幅与相纸照片）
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
      setFeedback({ type: "success", text: "个人主页已保存生效。" });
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
      links: [...prev.links, { label: "", url: "", handle: "" }],
    }));
  };

  const copyContact = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // 浏览器不支持剪贴板时静默忽略
    }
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
  const nonEmptySections = profile.sections.filter((s) => s.items.length > 0);

  return (
    <div className="study-wide space-y-14 pb-6">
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

      {/* 主人在线编辑面板（延续宣纸与 1px 细线风格） */}
      {isOwner && editing && (
        <section className="space-y-6 border border-line-strong bg-surface-subtle/40 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                编辑扉页与站点信息
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                保存后直接写入私有仓库 <code className="font-mono">content/profile.json</code>，即时生效。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-[2px] border border-border px-3 py-1.5 text-xs text-muted hover:border-line-strong hover:text-foreground cursor-pointer"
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
                {saving ? "保存中…" : "保存主页"}
              </button>
            </div>
          </div>

          {/* 基本信息 */}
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
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-line-strong focus:outline-none"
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
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">扉页左栏大号宋体主标语（可用回车分行，留空使用默认标语）</span>
              <textarea
                rows={2}
                value={draft.heroTitle ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                }
                placeholder={DEFAULT_HERO_TITLE}
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 font-serif text-sm leading-6 text-foreground focus:border-line-strong focus:outline-none"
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
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">关于我正文</span>
              <textarea
                rows={4}
                value={draft.bio}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, bio: e.target.value }))
                }
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 text-xs leading-6 text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-muted">近况（单行状态条，留空自动隐藏）</span>
              <input
                type="text"
                value={draft.nowDoing ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, nowDoing: e.target.value }))
                }
                placeholder="例如：最近学习 AI 底层内容"
                className="w-full rounded-[2px] border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </label>

            {/* 头像 & 中段横幅图 */}
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 sm:col-span-2">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[2px] border border-border bg-background font-serif text-base text-accent">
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
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer"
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
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent hover:text-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingTarget === "banner"
                  ? "上传中…"
                  : resolvedDraftBanner
                    ? "更换 16:7 静态横幅图"
                    : "上传 16:7 静态横幅图（可选）"}
              </button>
              {draft.bannerUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, bannerUrl: "" }))
                  }
                  className="text-xs text-muted hover:text-accent cursor-pointer"
                >
                  恢复动态水墨秋水画幅
                </button>
              )}
            </div>
          </div>

          {/* 纸质相纸照片管理 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-foreground">
                  留存的相纸（纸质相纸手账照片墙）
                </span>
                <p className="mt-0.5 text-xs text-muted">
                  公开展示，单张图片不超过 4MB；留空时前台自动隐藏。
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
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-border px-3 py-1.5 text-xs text-accent hover:border-accent cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingTarget === "photo" ? "上传中…" : "+ 上传相纸照片"}
                </button>
              </div>
            </div>

            {(draft.photos ?? []).length === 0 ? (
              <p className="text-xs text-muted">
                尚未添加照片，点右上角「+ 上传相纸照片」即可一次选中多张上传。
              </p>
            ) : (
              <div className="space-y-2.5">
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
                        placeholder="相纸底部的一句短注"
                        className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                      <input
                        type="text"
                        value={photo.date ?? ""}
                        onChange={(e) =>
                          updatePhoto(idx, { date: e.target.value })
                        }
                        placeholder="日期如 2026-12"
                        className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label="删除照片"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 社交外链与联系方式编辑 */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-foreground">
                  外部链接与联系方式
                </span>
                <p className="mt-0.5 text-xs text-muted">
                  支持网址（https://...）、邮箱（直接填 xxx@xx.com 即可），或留空网址只填右侧 QQ / 微信号（前台点击可一键复制）。
                </p>
              </div>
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
                    className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <input
                    type="text"
                    value={link.url ?? ""}
                    onChange={(e) => updateLink(idx, { url: e.target.value })}
                    placeholder="网址或邮箱（QQ/微信可留空）"
                    className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <input
                    type="text"
                    value={link.handle ?? ""}
                    onChange={(e) =>
                      updateLink(idx, { handle: e.target.value })
                    }
                    placeholder="QQ号 / 账号 / 备注"
                    className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeLink(idx)}
                    aria-label="删除此项"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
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
                喜欢的一些东西（2×2 细线陈列，空分组前台自动隐藏）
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
                      className="min-w-[160px] flex-1 rounded-[2px] border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground focus:border-line-strong focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => addSectionItem(secIdx)}
                      className="rounded-[2px] border border-border px-2.5 py-1 text-xs text-accent hover:border-accent cursor-pointer"
                    >
                      + 加条目
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(secIdx)}
                      aria-label="删除整个分组"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {sec.items.length === 0 ? (
                    <p className="text-xs text-muted">
                      暂无条目，点「+ 加条目」添加。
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
                            placeholder="名称"
                            className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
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
                            className="rounded-[2px] border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-line-strong focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeSectionItem(secIdx, itemIdx)}
                            aria-label="删除条目"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-border text-muted hover:border-accent hover:text-accent cursor-pointer"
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

      {/* 4.2 首屏 Hero：左右不对称双栏 */}
      <section className="grid grid-cols-1 items-end gap-8 pt-2 md:grid-cols-12 md:gap-10">
        <RevealBlock className="space-y-3 md:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-xs tracking-wider text-accent">
              00 · 扉页
            </p>
            {isOwner && !editing && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1 rounded-[2px] border border-border px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer md:hidden"
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                编辑扉页
              </button>
            )}
          </div>
          <h1 className="whitespace-pre-line font-serif text-3xl font-semibold leading-[1.25] tracking-wide text-foreground sm:text-[42px]">
            {heroTitleText}
          </h1>
        </RevealBlock>

        <RevealBlock delay={1} className="space-y-4 md:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              {resolvedAvatar && (
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[3px] border border-border bg-surface-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolvedAvatar}
                    alt={profile.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="space-y-0.5">
                <p className="font-serif text-lg font-semibold text-foreground">
                  {profile.name}
                </p>
                {profile.tagline && (
                  <p className="text-xs text-muted">{profile.tagline}</p>
                )}
              </div>
            </div>

            {isOwner && !editing && (
              <button
                type="button"
                onClick={openEditor}
                className="hidden items-center gap-1 rounded-[2px] border border-border px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer md:inline-flex"
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                编辑扉页
              </button>
            )}
          </div>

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
                    onClick={() => void copyContact(key, link.handle ?? "")}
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
            <Link
              href="/projects"
              className="qs-ext-link inline-flex items-center gap-1 border-b border-accent pb-0.5 text-accent"
            >
              <span>个人项目</span>
              <span className="qs-ext-arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
          </div>
        </RevealBlock>
      </section>

      {/* 中段 16:7 宽银幕视觉画幅 */}
      <RevealBlock delay={1}>
        <QiushuiBanner bannerUrl={resolvedBanner || undefined} />
      </RevealBlock>

      {/* 01 关于我与近况（去白框，1px 细线收束） */}
      <section className="space-y-6">
        <RevealHairline />
        <RevealBlock className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="space-y-1 md:col-span-4">
            <span className="font-mono text-xs text-ink-muted">01</span>
            <h2 className="font-serif text-xl font-semibold text-foreground">
              关于我与近况
            </h2>
            {isOwner && (
              <p className="pt-1 font-mono text-xs text-ink-muted">
                公开 {publicCount} · 私密 {privateCount} · 草稿 {draftCount}
              </p>
            )}
          </div>

          <div className="space-y-4 text-[15px] leading-[1.85] text-muted md:col-span-8">
            {bioParagraphs.map((para, i) => (
              <p key={i}>{para}</p>
            ))}

            {profile.nowDoing && (
              <div className="flex flex-wrap items-baseline gap-2.5 border-l-2 border-accent bg-surface-subtle py-2.5 pl-3.5 pr-3 text-xs sm:text-sm">
                <span className="font-mono text-xs text-accent">近况</span>
                <span className="text-foreground">{profile.nowDoing}</span>
              </div>
            )}
          </div>
        </RevealBlock>
      </section>

      {/* 02 留存的相纸（纸质相纸手账风格 D） */}
      {(photos.length > 0 || (isOwner && !editing)) && (
        <section className="space-y-6">
          <RevealHairline />
          <RevealBlock className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <span className="font-mono text-xs text-ink-muted">02</span>
                <h2 className="font-serif text-xl font-semibold text-foreground">
                  留存的相纸
                </h2>
              </div>
              {photos.length > 0 && (
                <span className="font-mono text-xs text-ink-muted">
                  {photos.length} 张 · 点击放大
                </span>
              )}
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-1 gap-7 pt-1 sm:grid-cols-3">
                {photos.map((photo, idx) => {
                  const imgSrc = normalizeMediaUrl(photo.url);
                  if (!imgSrc) return null;
                  const tilt = POLAROID_TILTS[idx % POLAROID_TILTS.length];
                  return (
                    <figure
                      key={photo.id || idx}
                      onClick={() => setLightboxPhoto(photo)}
                      style={{ transform: `rotate(${tilt}deg)` }}
                      className="qs-polaroid cursor-zoom-in rounded-[2px] p-2.5 pb-4"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-[2px] bg-surface-subtle">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgSrc}
                          alt={photo.caption}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <figcaption className="mt-3 space-y-1 px-0.5">
                        <p className="line-clamp-1 font-serif text-xs text-foreground sm:text-[13px]">
                          {photo.caption}
                        </p>
                        {photo.date && (
                          <p className="font-mono text-xs text-ink-muted">
                            {photo.date}
                          </p>
                        )}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-line-strong px-4 py-5 text-xs text-muted">
                <span>
                  尚未上传相纸照片（访客不会看到此空白区）。点右侧按钮即可上传你喜欢的照片。
                </span>
                <button
                  type="button"
                  onClick={openEditor}
                  className="font-mono text-accent hover:underline underline-offset-4 cursor-pointer"
                >
                  + 上传照片
                </button>
              </div>
            )}
          </RevealBlock>
        </section>
      )}

      {/* 03 喜欢的一些东西（2x2 细线陈列网格，彻底去白盒子） */}
      {(nonEmptySections.length > 0 || (isOwner && !editing)) && (
        <section className="space-y-6">
          <RevealHairline />
          <RevealBlock className="space-y-6">
            <div className="space-y-1">
              <span className="font-mono text-xs text-ink-muted">
                {photos.length > 0 || isOwner ? "03" : "02"}
              </span>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                喜欢的一些东西
              </h2>
            </div>

            {nonEmptySections.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2">
                {nonEmptySections.map((sec, secIdx) => (
                  <div key={sec.id || secIdx} className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2 border-t border-line-strong pt-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs text-accent">
                          {formatIndex(secIdx)}
                        </span>
                        <h3 className="font-serif text-base font-semibold text-foreground">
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
                          className="flex flex-col gap-0.5 py-2.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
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
              <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-line-strong px-4 py-5 text-xs text-muted">
                <span>尚未填写兴趣清单。</span>
                <button
                  type="button"
                  onClick={openEditor}
                  className="font-mono text-accent hover:underline underline-offset-4 cursor-pointer"
                >
                  + 去填写
                </button>
              </div>
            )}
          </RevealBlock>
        </section>
      )}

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
            className="w-full max-w-3xl overflow-hidden rounded-[3px] border border-line-strong bg-background"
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
                className="shrink-0 rounded-[2px] border border-line-strong px-3 py-1 text-xs text-muted transition-colors hover:text-foreground cursor-pointer"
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
