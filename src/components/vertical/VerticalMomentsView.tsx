"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { MomentItem, MomentVisibility } from "@/lib/content";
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

interface VerticalMomentsViewProps {
  initialMoments: MomentItem[];
  isOwner: boolean;
}

const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/**
 * 竖读 · 浮光纸条流（/sandbox/moments）：
 * - 每条浮光呈现为微微错落旋转（±0.6°）的宣纸纸条，偶数条右缩进 44px（移动端归 0）；
 * - 站长虚线细线框发布器支持粘贴传图、公开/私密切换，发布成功时新签弹簧落入；
 * - 私密签右上角盖朱砂描边小印「私」；配图点击共用无障碍灯箱。
 */
export function VerticalMomentsView({
  initialMoments,
  isOwner,
}: VerticalMomentsViewProps) {
  const router = useRouter();
  const slipsRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [moments, setMoments] = useState<MomentItem[]>(initialMoments);
  const [content, setContent] = useState("");
  const [location, setLocation] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [visibility, setVisibility] = useState<MomentVisibility>("public");
  const [images, setImages] = useState<string[]>([]);
  const [activeTag, setActiveTag] = useState("");
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    item: LightboxImageItem;
    trigger: HTMLElement | null;
  } | null>(null);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of moments) {
      for (const t of m.tags ?? []) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag)
      .slice(0, 12);
  }, [moments]);

  const filteredMoments = useMemo(() => {
    if (!activeTag) return moments;
    return moments.filter((m) => (m.tags ?? []).includes(activeTag));
  }, [moments, activeTag]);

  const uploadMomentImage = async (file: File) => {
    if (images.length >= 6) {
      setFeedback({ type: "error", text: "单条浮光最多附带 6 张图片。" });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const formData = new FormData();
      formData.append("file", prepared.file);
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
      if (prepared.compressed) {
        setFeedback({
          type: "success",
          text: `大图已自动高清压缩（${formatFileSize(prepared.originalBytes)} → ${formatFileSize(prepared.finalBytes)}）并附带成功。`,
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "网络异常，图片上传失败。",
      });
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
    if (publishing || !content.trim()) return;
    if (
      visibility === "public" &&
      images.some((u) => u.includes("images/private/"))
    ) {
      setFeedback({
        type: "error",
        text: "附带了私密图片，公开发布前请移除并重新上传公开图。",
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
      setActiveTag("");
      setFeedback({ type: "success", text: "新签已落入浮光。" });

      // 新签弹簧落入（遵循 reduced-motion）
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        requestAnimationFrame(() => {
          const firstSlip = slipsRef.current?.firstElementChild as HTMLElement | null;
          firstSlip?.animate(
            [
              { opacity: 0, transform: "translateY(-12px)" },
              { opacity: 1, transform: "rotate(-0.6deg) translateY(0)" },
            ],
            { duration: 240, easing: SPRING },
          );
        });
      }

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

  return (
    <div>
      <VerticalPageHeader title="浮光" />

      {/* 标签纯文字细线筛选条 */}
      {allTags.length > 0 && (
        <div
          role="group"
          aria-label="浮光标签筛选"
          className="mt-7 flex flex-wrap gap-4 font-mono text-xs"
        >
          <button
            type="button"
            aria-pressed={activeTag === ""}
            onClick={() => setActiveTag("")}
            className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
              activeTag === ""
                ? "border-accent font-semibold text-foreground"
                : "border-transparent text-ink-muted hover:text-foreground"
            }`}
          >
            全部
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={activeTag === tag}
              onClick={() => setActiveTag((curr) => (curr === tag ? "" : tag))}
              className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                activeTag === tag
                  ? "border-accent font-semibold text-foreground"
                  : "border-transparent text-ink-muted hover:text-foreground"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-5 flex max-w-[40em] items-center justify-between border border-border bg-surface px-4 py-2 text-xs ${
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

      {/* 站长虚线细线框发布器（访客不可见） */}
      {isOwner && (
        <section className="qs-v-composer" aria-label="落笔写浮光">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={handlePaste}
            placeholder="一闪而过的念头…（支持直接粘贴截图上传）"
            aria-label="落笔写浮光"
            className="min-h-[68px] w-full resize-y bg-transparent text-[13px] leading-[1.8] text-foreground placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />

          {images.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {images.map((imgPath, idx) => {
                const url = normalizeMediaUrl(imgPath);
                return (
                  <div
                    key={`${imgPath}-${idx}`}
                    className="relative h-14 w-20 overflow-hidden border border-border bg-surface-subtle"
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
                      className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center bg-black/70 text-white cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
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
                className="inline-flex items-center gap-1 font-mono text-[11px] text-muted transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {uploading ? "上传中…" : "附图"}
              </button>

              <div
                role="group"
                aria-label="浮光可见性"
                className="flex items-center gap-2.5 font-mono text-[11px]"
              >
                {(["public", "private"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={visibility === v}
                    onClick={() => setVisibility(v)}
                    className={`border-b pb-0.5 cursor-pointer ${
                      visibility === v
                        ? "border-accent font-semibold text-foreground"
                        : "border-transparent text-ink-muted hover:text-foreground"
                    }`}
                  >
                    {v === "public" ? "公开" : "私密"}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="地点（可选）"
                className="w-24 border-b border-border bg-transparent py-0.5 text-[11px] text-foreground placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-accent"
              />
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="标签（可选）"
                className="w-28 border-b border-border bg-transparent py-0.5 text-[11px] text-foreground placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>

            <button
              type="button"
              disabled={publishing || !content.trim()}
              onClick={() => void handlePublish()}
              className="border border-accent bg-accent px-3.5 py-1 text-xs text-background transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              {publishing ? "落笔中…" : "落笔"}
            </button>
          </div>
        </section>
      )}

      {/* 纸条流 */}
      <div ref={slipsRef} className="qs-v-slips">
        {filteredMoments.length === 0 ? (
          <p className="py-10 text-sm text-muted">
            {moments.length === 0
              ? isOwner
                ? "尚无浮光纸条，在上方随手落笔第一条吧。"
                : "暂未发布公开浮光。"
              : "当前标签下暂无纸条。"}
          </p>
        ) : (
          filteredMoments.map((item, idx) => {
            const rot = idx % 2 === 0 ? "-0.6deg" : "0.6deg";
            return (
              <article
                key={item.id}
                className="qs-v-slip"
                style={{ "--rot": rot } as React.CSSProperties}
              >
                <div className="qs-v-slip-head">
                  <span>{item.createdAt}</span>
                  {item.location && (
                    <span className="ml-auto">{item.location}</span>
                  )}
                  {isOwner && item.visibility === "private" && (
                    <span
                      className={`qs-v-slip-priv${item.location ? "" : " ml-auto"}`}
                      title="仅自己可见"
                    >
                      私
                    </span>
                  )}
                  {isOwner && (
                    <span
                      className={
                        !item.location && item.visibility !== "private"
                          ? "ml-auto"
                          : ""
                      }
                    >
                      {confirmDeleteId === item.id ? (
                        <span className="inline-flex items-center gap-2 font-mono text-[11px]">
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => void handleDelete(item.id)}
                            className="text-accent hover:underline cursor-pointer"
                          >
                            {deletingId === item.id ? "删…" : "确认删"}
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
                          className="text-ink-muted transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  )}
                </div>

                <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.85] text-foreground">
                  {item.content}
                </p>

                {item.images && item.images.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2.5">
                    {item.images.map((rawUrl, imgIdx) => {
                      const safeUrl = normalizeMediaUrl(rawUrl);
                      if (!safeUrl) return null;
                      return (
                        <button
                          key={`${rawUrl}-${imgIdx}`}
                          type="button"
                          onClick={(e) =>
                            setLightboxState({
                              item: {
                                src: safeUrl,
                                caption: item.content.slice(0, 48),
                                date: item.createdAt,
                              },
                              trigger: e.currentTarget,
                            })
                          }
                          aria-label="放大查看浮光配图"
                          className="block aspect-[4/3] w-[132px] cursor-zoom-in overflow-hidden border border-border bg-surface-subtle p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={safeUrl}
                            alt="浮光配图"
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2.5 font-mono text-[10px] text-ink-muted">
                    {item.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setActiveTag((curr) => (curr === tag ? "" : tag))
                        }
                        className="transition-colors hover:text-accent cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <VerticalLightbox
        item={lightboxState?.item ?? null}
        returnFocusTo={lightboxState?.trigger ?? null}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
