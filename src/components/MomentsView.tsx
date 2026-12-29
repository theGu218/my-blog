"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Send, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { MomentItem, MomentVisibility } from "@/lib/content";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { RevealBlock, RevealHairline } from "./RevealMotion";

interface MomentsViewProps {
  initialMoments: MomentItem[];
  isOwner: boolean;
}

/**
 * 「浮光 · 碎碎念」短动态板块（/moments）：
 * - 低门槛随手记录：支持多行短文字、直接粘贴/上传配图、地点短注与标签；
 * - 站长登录态可在页首直接发布与删除，支持公开 / 私密隔离；
 * - 延续宣纸层次卡片与内部去冗余小方框排版。
 */
export function MomentsView({ initialMoments, isOwner }: MomentsViewProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [moments, setMoments] = useState<MomentItem[]>(initialMoments);
  const [content, setContent] = useState("");
  const [location, setLocation] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [visibility, setVisibility] = useState<MomentVisibility>("public");
  const [images, setImages] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [visFilter, setVisFilter] = useState<"all" | "public" | "private">(
    "all",
  );
  const [tagFilter, setTagFilter] = useState<string>("");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const uploadMomentImage = async (file: File) => {
    if (images.length >= 6) {
      setFeedback({ type: "error", text: "单条浮光最多附带 6 张图片。" });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("visibility", visibility);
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
        return;
      }
      setImages((prev) => [...prev, json.markdownPath!]);
    } catch {
      setFeedback({ type: "error", text: "网络异常，图片上传失败。" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void uploadMomentImage(file);
          return;
        }
      }
    }
  };

  const handlePublish = async () => {
    if (publishing) return;
    if (!content.trim()) {
      setFeedback({ type: "error", text: "请先写下几句浮光内容。" });
      return;
    }
    if (
      visibility === "public" &&
      images.some((u) => u.includes("images/private/"))
    ) {
      setFeedback({
        type: "error",
        text: "当前附带了私密状态上传的图片，如需公开发布请先移除并重新上传。",
      });
      return;
    }

    setPublishing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/moments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.trim(),
          visibility,
          location: location.trim() || undefined,
          tags: tagsInput.trim() || undefined,
          images,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        moment?: MomentItem;
        error?: string;
      };
      if (!res.ok || !json.moment) {
        setFeedback({ type: "error", text: json.error ?? "发布失败" });
        return;
      }
      setMoments((prev) => [json.moment!, ...prev]);
      setContent("");
      setLocation("");
      setTagsInput("");
      setImages([]);
      setFeedback({ type: "success", text: "浮光已记录归档。" });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，发布失败。" });
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/moments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "删除失败" });
        return;
      }
      setMoments((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，删除失败。" });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredMoments = useMemo(() => {
    return moments.filter((m) => {
      if (visFilter !== "all" && m.visibility !== visFilter) return false;
      if (tagFilter && !(m.tags ?? []).includes(tagFilter)) return false;
      return true;
    });
  }, [moments, visFilter, tagFilter]);

  return (
    <div className="space-y-8 pb-6">
      {/* 页头 */}
      <RevealBlock className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-wider text-accent">
            MOMENTS · 浮光短札
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-foreground sm:text-4xl">
            浮光 · 碎碎念
          </h1>
          <p className="text-sm text-muted">
            不用正襟危坐写长文，随手记下一闪而过的念头、实验小记或一张日常片段。
          </p>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          {tagFilter && (
            <button
              type="button"
              onClick={() => setTagFilter("")}
              className="text-accent hover:underline cursor-pointer"
            >
              清除 #{tagFilter} ×
            </button>
          )}
          <span className="text-ink-muted">共 {filteredMoments.length} 条</span>
        </div>
      </RevealBlock>

      <RevealHairline />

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

      {/* 站长快捷随手记发布区（未登录访客不可见） */}
      {isOwner && (
        <section className="qs-bento-card space-y-3.5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-muted">
              随手落笔（支持直接粘贴截图上传）
            </span>
            <div
              role="radiogroup"
              aria-label="浮光可见范围"
              className="flex items-center gap-4 font-mono"
            >
              {(["public", "private"] as const).map((v) => {
                const active = visibility === v;
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setVisibility(v)}
                    className={`border-b pb-0.5 transition-colors cursor-pointer ${
                      active
                        ? "border-accent font-semibold text-foreground"
                        : "border-transparent text-ink-muted hover:text-foreground"
                    }`}
                  >
                    {v === "public" ? "公开" : "仅自己可见"}
                  </button>
                );
              })}
            </div>
          </div>

          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={handlePaste}
            placeholder="此刻在想什么？…"
            aria-label="浮光正文"
            className="w-full rounded-[3px] border border-border bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
          />

          {images.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {images.map((imgPath, idx) => {
                const url = normalizeMediaUrl(imgPath);
                return (
                  <div
                    key={`${imgPath}-${idx}`}
                    className="relative h-16 w-24 overflow-hidden rounded-[3px] border border-border bg-surface-subtle"
                  >
                    {url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt="待发布附图"
                        className="h-full w-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="移除图片"
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadMomentImage(file);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-muted transition-colors hover:border-accent hover:text-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploading ? "上传中…" : "附图"}</span>
              </button>

              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="地点/状态（可选，如 实验室）"
                className="w-40 rounded-[3px] border border-border bg-background px-2.5 py-1 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="标签，逗号分隔（可选）"
                className="w-44 rounded-[3px] border border-border bg-background px-2.5 py-1 text-xs text-foreground focus:border-line-strong focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-accent bg-accent px-3.5 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3 w-3" aria-hidden="true" />
              {publishing ? "发布中…" : "发布浮光"}
            </button>
          </div>
        </section>
      )}

      {/* 站长可见范围筛选条（纯文字 + 1px 底线） */}
      {isOwner && moments.length > 0 && (
        <div className="flex items-center gap-5 border-b border-border pb-2 font-mono text-xs">
          {(
            [
              { key: "all", label: "全部" },
              { key: "public", label: "仅看公开" },
              { key: "private", label: "仅看私密" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setVisFilter(tab.key)}
              className={`-mb-[9px] border-b pb-2 transition-colors cursor-pointer ${
                visFilter === tab.key
                  ? "border-accent font-semibold text-foreground"
                  : "border-transparent text-ink-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* 浮光时间流列表 */}
      {filteredMoments.length === 0 ? (
        <RevealBlock className="py-16 text-center text-sm text-muted">
          {moments.length === 0
            ? isOwner
              ? "还没有写下第一条浮光，在上方输入框随手记一句吧。"
              : "暂未发布公开浮光。"
            : "当前筛选条件下暂无记录。"}
        </RevealBlock>
      ) : (
        <RevealBlock delay={1} className="space-y-4">
          {filteredMoments.map((item) => (
            <article
              key={item.id}
              className="qs-bento-card space-y-3 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-muted">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{item.createdAt}</span>
                  {item.location && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.location}</span>
                    </>
                  )}
                  {isOwner && item.visibility === "private" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-accent">仅自己可见</span>
                    </>
                  )}
                </div>

                {isOwner && (
                  <div>
                    {confirmDeleteId === item.id ? (
                      <span className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDelete(item.id)}
                          className="text-accent hover:underline cursor-pointer"
                        >
                          {deletingId === item.id ? "删除中…" : "确认删除"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-muted hover:text-foreground cursor-pointer"
                        >
                          取消
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="删除此条浮光"
                        className="inline-flex items-center gap-1 text-ink-muted transition-colors hover:text-accent cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <p className="whitespace-pre-line text-sm leading-[1.85] text-foreground sm:text-[15px]">
                {item.content}
              </p>

              {item.images && item.images.length > 0 && (
                <div
                  className={`grid gap-2.5 pt-1 ${
                    item.images.length === 1
                      ? "max-w-sm grid-cols-1"
                      : "grid-cols-2 sm:grid-cols-3"
                  }`}
                >
                  {item.images.map((rawUrl, idx) => {
                    const safeUrl = normalizeMediaUrl(rawUrl);
                    if (!safeUrl) return null;
                    return (
                      <div
                        key={`${rawUrl}-${idx}`}
                        onClick={() => setLightboxUrl(safeUrl)}
                        className="aspect-[16/10] cursor-zoom-in overflow-hidden rounded-[3px] border border-border bg-surface-subtle"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={safeUrl}
                          alt="浮光配图"
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {item.tags && item.tags.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-0.5 font-mono text-xs text-ink-muted">
                  {item.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setTagFilter((curr) => (curr === tag ? "" : tag))
                      }
                      className={`transition-colors hover:text-accent cursor-pointer ${
                        tagFilter === tag ? "font-semibold text-accent" : ""
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </RevealBlock>
      )}

      {/* 配图高清放大灯箱 */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="浮光配图放大预览"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-[6px] border border-line-strong bg-background"
          >
            <div className="flex max-h-[75vh] items-center justify-center bg-surface-subtle p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxUrl}
                alt="浮光配图高清预览"
                className="max-h-[70vh] max-w-full rounded-[2px] object-contain"
              />
            </div>
            <div className="flex justify-end border-t border-border px-4 py-2.5">
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="rounded-[3px] border border-line-strong px-3 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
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
