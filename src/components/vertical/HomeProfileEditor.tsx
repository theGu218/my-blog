"use client";

import { ImagePlus, Plus, Save, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import type {
  ProfileInterestItem,
  ProfileLink,
  ProfilePhoto,
  ProfileSection,
  SiteProfile,
} from "@/lib/content";
import {
  prepareImageForUpload,
  type ImageCompressOptions,
} from "@/lib/client-image-compress";
import { normalizeMediaUrl } from "@/lib/markdown-render";

const DEFAULT_HERO_TITLE = "保持好奇，持续探索，\n慢慢成为自己想成为的人。";

export interface HomeProfileEditorProps {
  /** 当前已生效的主页配置（挂载时深拷贝为可编辑草稿） */
  profile: SiteProfile;
  /** 点击取消时关闭编辑面板 */
  onCancel: () => void;
  /** 保存成功后将最新主页配置回传父组件 */
  onSaved: (nextProfile: SiteProfile) => void;
  /** 将上传或保存反馈同步至父组件顶部提示条 */
  onFeedback: (
    feedback: { type: "success" | "error"; text: string } | null,
  ) => void;
}

function cloneEditableProfile(source: SiteProfile): SiteProfile {
  const cloned = structuredClone(source);
  cloned.photos = cloned.photos ?? [];
  cloned.projects = cloned.projects ?? [];
  return cloned;
}

/**
 * 站长专属主页在线编辑表单（按需懒加载，仅站长点击「编辑主页」后挂载）。
 * 完整保留头像/扉页静图/相纸上传、联系方式快捷按钮、兴趣分组与 Giscus 配置。
 */
export function HomeProfileEditor({
  profile,
  onCancel,
  onSaved,
  onFeedback,
}: HomeProfileEditorProps) {
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<SiteProfile>(() =>
    cloneEditableProfile(profile),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<
    "avatar" | "banner" | "photo" | null
  >(null);

  const uploadPublicImage = async (
    file: File,
    compressOptions?: ImageCompressOptions,
  ): Promise<string | null> => {
    const prepared = await prepareImageForUpload(file, compressOptions);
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
      onFeedback({ type: "error", text: json.error ?? "图片上传失败" });
      return null;
    }
    return json.markdownPath;
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingTarget("avatar");
    onFeedback(null);
    try {
      const path = await uploadPublicImage(file, {
        maxDimension: 640,
        maxBytes: 1.5 * 1024 * 1024,
      });
      if (path) {
        setDraft((prev) => ({ ...prev, avatarUrl: path }));
        onFeedback({
          type: "success",
          text: "头像已上传，点「保存主页」后生效。",
        });
      }
    } catch (err) {
      onFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "网络异常，头像上传失败。",
      });
    } finally {
      setUploadingTarget(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleBannerUpload = async (file: File) => {
    setUploadingTarget("banner");
    onFeedback(null);
    try {
      const path = await uploadPublicImage(file, { maxDimension: 2400 });
      if (path) {
        setDraft((prev) => ({ ...prev, bannerUrl: path }));
        onFeedback({
          type: "success",
          text: "静态横幅图已上传，点「保存主页」后生效（清空可恢复动态秋水画幅）。",
        });
      }
    } catch (err) {
      onFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "网络异常，横幅图上传失败。",
      });
    } finally {
      setUploadingTarget(null);
      if (bannerInputRef.current) bannerInputRef.current.value = "";
    }
  };

  const handlePhotoUpload = async (files: FileList) => {
    const list = Array.from(files).slice(0, 6);
    if (list.length === 0) return;
    setUploadingTarget("photo");
    onFeedback(null);
    const today = new Date().toISOString().slice(0, 10);
    let added = 0;
    try {
      for (const file of list) {
        const path = await uploadPublicImage(file, { maxDimension: 2048 });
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
        onFeedback({
          type: "success",
          text: `已添加 ${added} 张相纸，补充短注后点「保存主页」即可夹贴到扉页。`,
        });
      }
    } catch (err) {
      onFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "网络异常，相纸上传中断。",
      });
    } finally {
      setUploadingTarget(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    onFeedback(null);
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
        onFeedback({ type: "error", text: json.error ?? "保存主页失败" });
        return;
      }
      onSaved(json.profile);
    } catch {
      onFeedback({ type: "error", text: "网络异常，保存失败。" });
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

  const resolvedDraftAvatar = normalizeMediaUrl(draft.avatarUrl);
  const resolvedDraftBanner = normalizeMediaUrl(draft.bannerUrl);

  return (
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
            onClick={onCancel}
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
              onChange={(e) => updatePhoto(idx, { caption: e.target.value })}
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
  );
}
