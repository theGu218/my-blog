"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Trash2, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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

type TapeTone = "cinnabar" | "ochre" | "mist";

interface ParsedMomentDate {
  monthKey: string;
  cnMonthLabel: string;
  ym: string;
  day: string;
  time: string;
}

interface EnrichedMoment {
  item: MomentItem;
  meta: ParsedMomentDate;
  safeImages: string[];
  tapeTone: TapeTone;
}

interface MonthGroup {
  key: string;
  cnLabel: string;
  items: EnrichedMoment[];
}

type TimelineBeat =
  | {
      kind: "spread";
      key: string;
      entry: EnrichedMoment;
      photoRight: boolean;
    }
  | {
      kind: "notes";
      key: string;
      entries: EnrichedMoment[];
    };

const CN_DIGITS = ["〇", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const CN_MONTHS = [
  "",
  "壹月",
  "贰月",
  "叁月",
  "肆月",
  "伍月",
  "陆月",
  "柒月",
  "捌月",
  "玖月",
  "拾月",
  "拾壹月",
  "拾贰月",
];
const TAPE_TONES: TapeTone[] = ["cinnabar", "ochre", "mist"];

function toCnYear(yearStr: string): string {
  return [...yearStr]
    .map((ch) => {
      const n = Number(ch);
      return Number.isInteger(n) && n >= 0 && n <= 9 ? CN_DIGITS[n] : ch;
    })
    .join("");
}

function parseMomentDate(createdAt: string): ParsedMomentDate {
  const match = createdAt.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/,
  );
  if (!match) {
    return {
      monthKey: "other",
      cnMonthLabel: "往期 · 浮光",
      ym: createdAt.slice(0, 7) || "浮光",
      day: "记",
      time: "",
    };
  }

  const [, year, month, day, time = ""] = match;
  const monthNum = Number(month);
  const cnMonth =
    monthNum >= 1 && monthNum <= 12 ? CN_MONTHS[monthNum] : `${month}月`;

  return {
    monthKey: `${year}-${month}`,
    cnMonthLabel: `${toCnYear(year)} · ${cnMonth}`,
    ym: `${year}.${month}`,
    day,
    time,
  };
}

function pickTapeTone(id: string): TapeTone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return TAPE_TONES[Math.abs(hash) % TAPE_TONES.length] ?? "ochre";
}

function buildMonthBeats(entries: EnrichedMoment[]): TimelineBeat[] {
  const beats: TimelineBeat[] = [];
  let idx = 0;
  let photoOrder = 0;

  while (idx < entries.length) {
    const cur = entries[idx]!;
    if (cur.safeImages.length === 0) {
      const pair: EnrichedMoment[] = [cur];
      while (
        idx + 1 < entries.length &&
        entries[idx + 1]!.safeImages.length === 0 &&
        pair.length < 2
      ) {
        idx += 1;
        pair.push(entries[idx]!);
      }
      beats.push({
        kind: "notes",
        key: pair.map((e) => e.item.id).join("__"),
        entries: pair,
      });
    } else {
      beats.push({
        kind: "spread",
        key: cur.item.id,
        entry: cur,
        photoRight: photoOrder++ % 2 === 1,
      });
    }
    idx += 1;
  }

  return beats;
}

function FoldCornerSvg() {
  return (
    <svg viewBox="0 0 21 21" className="qs-m-fold-corner" aria-hidden="true">
      <polygon points="0,0 21,0 21,21" className="qs-m-fold-cut" />
      <polygon points="0,0 21,21 0,21" className="qs-m-fold-flap" />
      <polyline
        points="0,0 0,21 21,21"
        fill="none"
        className="qs-m-fold-edge"
        strokeWidth="0.9"
      />
    </svg>
  );
}

/**
 * 竖读 · 浮光「一根时间串 × 杂志折叠手账」（/moments）：
 * - 方向 A：按月分组并支持中文月份卷轴丝滑抽屉折叠；左侧一根完整时间串（不脱链），
 *   带图浮光全部采用「大幅拍立得 + 折角宣纸便签轻叠」的杂志跨页左右交替，相邻纯文字短签并排收紧留白；
 * - 方式 1 动效：首次滚动交错双层落桌（播一次不回闪）+ 左侧朱砂墨线随上下滚实时伸缩 +
 *   相纸日光扫光 / 双图微张 / 折角轻掀 / 标签滑标游走 / 无障碍高清灯箱。
 */
export function VerticalMomentsView({
  initialMoments,
  isOwner,
}: VerticalMomentsViewProps) {
  const router = useRouter();
  const streamRef = useRef<HTMLDivElement>(null);
  const tagBarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [moments, setMoments] = useState<MomentItem[]>(initialMoments);
  const [content, setContent] = useState("");
  const [location, setLocation] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [visibility, setVisibility] = useState<MomentVisibility>("public");
  const [images, setImages] = useState<string[]>([]);
  const [activeTag, setActiveTag] = useState("");
  const [collapsedMonths, setCollapsedMonths] = useState<
    Record<string, boolean>
  >({});
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    items: LightboxImageItem[];
    index: number;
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

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const groups: MonthGroup[] = [];
    const byKey = new Map<string, MonthGroup>();

    for (const item of filteredMoments) {
      const meta = parseMomentDate(item.createdAt);
      const safeImages = (item.images ?? [])
        .map((raw) => normalizeMediaUrl(raw))
        .filter((u): u is string => Boolean(u));
      const enriched: EnrichedMoment = {
        item,
        meta,
        safeImages,
        tapeTone: pickTapeTone(item.id),
      };

      let group = byKey.get(meta.monthKey);
      if (!group) {
        group = {
          key: meta.monthKey,
          cnLabel: meta.cnMonthLabel,
          items: [],
        };
        byKey.set(meta.monthKey, group);
        groups.push(group);
      }
      group.items.push(enriched);
    }

    return groups;
  }, [filteredMoments]);

  // 标签滑标位置同步（纯 transform 游走）
  const syncTagIndicator = useCallback(() => {
    const bar = tagBarRef.current;
    if (!bar) return;
    const activeEl = bar.querySelector<HTMLButtonElement>(
      '[data-active="true"]',
    );
    if (!activeEl) return;
    setIndicatorStyle({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, []);

  useLayoutEffect(() => {
    syncTagIndicator();
  }, [activeTag, allTags, syncTagIndicator]);

  useEffect(() => {
    window.addEventListener("resize", syncTagIndicator, { passive: true });
    return () => window.removeEventListener("resize", syncTagIndicator);
  }, [syncTagIndicator]);

  // 动效 1 & 2：单次双层落桌入场（方式 1：只播一次不回闪）+ 左侧朱砂墨线随上下滚实时伸缩
  useEffect(() => {
    const root = streamRef.current;
    if (!root) return;

    const beats = [...root.querySelectorAll<HTMLElement>(".qs-m-beat")];
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const updateInkLines = () => {
      const tracks = root.querySelectorAll<HTMLElement>(".qs-m-track");
      const vh = window.innerHeight || 900;
      tracks.forEach((track) => {
        const ink = track.querySelector<HTMLElement>(".qs-m-ink-progress");
        if (!ink) return;
        const rect = track.getBoundingClientRect();
        if (rect.height <= 0) return;
        const p = reduced
          ? 1
          : Math.min(1, Math.max(0.14, (vh * 0.78 - rect.top) / rect.height));
        ink.style.setProperty("--ink-p", p.toFixed(3));
      });
    };

    if (reduced || typeof IntersectionObserver === "undefined") {
      beats.forEach((b) => b.classList.add("is-in"));
      updateInkLines();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: "0px 0px -24px 0px" },
    );

    let immediateIdx = 0;
    const timers: number[] = [];
    beats.forEach((beat) => {
      if (beat.classList.contains("is-in")) return;
      const rect = beat.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        const delay = immediateIdx++ * 85;
        timers.push(
          window.setTimeout(() => {
            beat.classList.add("is-in");
          }, delay),
        );
      } else {
        observer.observe(beat);
      }
    });

    updateInkLines();
    // 月份抽屉折叠/展开 460ms 过渡结束后再校准一次墨线高度
    timers.push(window.setTimeout(updateInkLines, 480));

    let rafId = 0;
    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateInkLines();
      });
    };

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      observer.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [monthGroups, activeTag, collapsedMonths]);

  const toggleMonth = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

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

      const newMonthKey = parseMomentDate(json.moment.createdAt).monthKey;
      setCollapsedMonths((prev) => ({ ...prev, [newMonthKey]: false }));
      setMoments((prev) => [json.moment!, ...prev]);
      setContent("");
      setLocation("");
      setTagsInput("");
      setImages([]);
      setActiveTag("");
      setFeedback({ type: "success", text: "新签已落入浮光。" });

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

  const openPhotoLightbox = (
    urls: string[],
    index: number,
    item: MomentItem,
    trigger: HTMLElement,
  ) => {
    const caption = item.content.slice(0, 64);
    const date = item.location
      ? `${item.createdAt} · ${item.location}`
      : item.createdAt;
    setLightboxState({
      items: urls.map((src) => ({ src, caption, date })),
      index,
      trigger,
    });
  };

  const renderOwnerActions = (item: MomentItem) => {
    if (!isOwner) return null;
    return (
      <span className="inline-flex items-center gap-2 shrink-0">
        {item.visibility === "private" && (
          <span className="qs-v-slip-priv" title="仅自己可见">
            私
          </span>
        )}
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
    );
  };

  const renderPhotoStage = (entry: EnrichedMoment, photoRight: boolean) => {
    const { item, meta, safeImages, tapeTone } = entry;
    const tapeClass = `qs-m-tape qs-m-layer-tape qs-m-tape-${tapeTone}`;

    // 1 张：大幅拍立得（16:10 电影画幅 + 午后斜阳扫光 + 和纸胶带）
    if (safeImages.length === 1) {
      const url = safeImages[0]!;
      return (
        <button
          type="button"
          onClick={(e) => openPhotoLightbox(safeImages, 0, item, e.currentTarget)}
          aria-label="放大查看浮光配图"
          className="qs-m-polaroid block w-full cursor-zoom-in p-2.5 pb-6 text-left sm:p-3 sm:pb-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          style={
            {
              "--pr": photoRight ? "1.1deg" : "-1.1deg",
            } as React.CSSProperties
          }
        >
          <span
            aria-hidden="true"
            className={`${tapeClass} -top-2 ${photoRight ? "right-9" : "left-9"}`}
            style={
              {
                "--tr": photoRight ? "4deg" : "-4deg",
              } as React.CSSProperties
            }
          />
          <span className="qs-m-photo-frame block aspect-[16/10] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={item.location ? `${item.location} · 浮光配图` : "浮光配图"}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </span>
          <span className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
            <span className="truncate font-serif text-xs italic text-ink-muted">
              {item.location || "浮光一瞬"}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted opacity-80">
              {meta.ym}.{meta.day}
            </span>
          </span>
        </button>
      );
    }

    // 2 张：双图叠放拍立得（悬停整组时两张相纸轻柔张开）
    if (safeImages.length === 2) {
      return (
        <div className="qs-m-photo-pair grid grid-cols-12 items-start pb-2">
          <button
            type="button"
            onClick={(e) =>
              openPhotoLightbox(safeImages, 0, item, e.currentTarget)
            }
            aria-label="放大查看第 1 张浮光配图"
            className="qs-m-polaroid qs-m-pair-back col-span-7 col-start-1 row-start-1 block cursor-zoom-in p-2 pb-5 text-left sm:p-2.5 sm:pb-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span
              aria-hidden="true"
              className={`${tapeClass} -top-2 left-7`}
              style={{ "--tr": "-4deg" } as React.CSSProperties}
            />
            <span className="qs-m-photo-frame block aspect-[4/3] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeImages[0]!}
                alt="浮光配图 1"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[10px] text-ink-muted">
              <span className="truncate font-serif italic">
                {item.location || "浮光"}
              </span>
              <span>01 / 02</span>
            </span>
          </button>

          <button
            type="button"
            onClick={(e) =>
              openPhotoLightbox(safeImages, 1, item, e.currentTarget)
            }
            aria-label="放大查看第 2 张浮光配图"
            className="qs-m-polaroid qs-m-pair-front col-span-6 col-start-7 row-start-1 -ml-5 mt-9 block cursor-zoom-in p-2 pb-5 text-left sm:mt-10 sm:p-2.5 sm:pb-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="qs-m-photo-frame block aspect-[4/3] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeImages[1]!}
                alt="浮光配图 2"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="mt-1.5 flex items-center justify-end px-0.5 font-mono text-[10px] text-ink-muted">
              02 / 02
            </span>
          </button>
        </div>
      );
    }

    // 3 张：1 大主图 + 2 小副图错落拼贴
    if (safeImages.length === 3) {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={(e) =>
              openPhotoLightbox(safeImages, 0, item, e.currentTarget)
            }
            aria-label="放大查看第 1 张浮光配图"
            className="qs-m-polaroid block w-full cursor-zoom-in p-2.5 pb-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            style={
              {
                "--pr": photoRight ? "0.9deg" : "-0.9deg",
              } as React.CSSProperties
            }
          >
            <span
              aria-hidden="true"
              className={`${tapeClass} -top-2 left-8`}
              style={{ "--tr": "-3.5deg" } as React.CSSProperties}
            />
            <span className="qs-m-photo-frame block aspect-[16/10] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeImages[0]!}
                alt="浮光配图 1"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </span>
          </button>
          <div className="grid grid-cols-2 gap-3 px-1">
            {safeImages.slice(1).map((url, subIdx) => (
              <button
                key={`${url}-${subIdx}`}
                type="button"
                onClick={(e) =>
                  openPhotoLightbox(safeImages, subIdx + 1, item, e.currentTarget)
                }
                aria-label={`放大查看第 ${subIdx + 2} 张浮光配图`}
                className="qs-m-polaroid block w-full cursor-zoom-in p-2 pb-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                style={
                  {
                    "--pr": subIdx === 0 ? "-1.3deg" : "1.4deg",
                  } as React.CSSProperties
                }
              >
                <span className="qs-m-photo-frame block aspect-[4/3] w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`浮光配图 ${subIdx + 2}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 4~6 张：拍立得底片拼贴格
    return (
      <div
        className={`grid gap-3 ${
          safeImages.length === 4
            ? "grid-cols-2"
            : "grid-cols-2 sm:grid-cols-3"
        }`}
      >
        {safeImages.map((url, imgIdx) => (
          <button
            key={`${url}-${imgIdx}`}
            type="button"
            onClick={(e) =>
              openPhotoLightbox(safeImages, imgIdx, item, e.currentTarget)
            }
            aria-label={`放大查看第 ${imgIdx + 1} 张浮光配图`}
            className="qs-m-polaroid block w-full cursor-zoom-in p-1.5 pb-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            style={
              {
                "--pr": imgIdx % 2 === 0 ? "-1deg" : "1.1deg",
              } as React.CSSProperties
            }
          >
            {imgIdx === 0 && (
              <span
                aria-hidden="true"
                className={`${tapeClass} -top-2 left-5`}
                style={{ "--tr": "-3.5deg" } as React.CSSProperties}
              />
            )}
            <span className="qs-m-photo-frame block aspect-[4/3] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`浮光配图 ${imgIdx + 1}`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <div>
      <VerticalPageHeader title="浮光" />

      {/* 标签筛选栏（底部朱砂细线滑标游走） */}
      {allTags.length > 0 && (
        <div
          ref={tagBarRef}
          role="group"
          aria-label="浮光标签筛选"
          className="relative mt-7 flex flex-wrap gap-4 border-b border-border pb-2 font-mono text-xs"
        >
          <button
            type="button"
            aria-pressed={activeTag === ""}
            data-active={activeTag === ""}
            onClick={() => setActiveTag("")}
            className={`pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
              activeTag === ""
                ? "font-semibold text-foreground"
                : "text-ink-muted hover:text-foreground"
            }`}
          >
            全部
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={activeTag === tag}
              data-active={activeTag === tag}
              onClick={() => setActiveTag((curr) => (curr === tag ? "" : tag))}
              className={`pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                activeTag === tag
                  ? "font-semibold text-foreground"
                  : "text-ink-muted hover:text-foreground"
              }`}
            >
              {tag}
            </button>
          ))}
          {indicatorStyle.ready && (
            <span
              aria-hidden="true"
              className="qs-m-tag-indicator"
              style={{
                width: `${indicatorStyle.width}px`,
                transform: `translate3d(${indicatorStyle.left}px, 0, 0)`,
              }}
            />
          )}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-5 flex max-w-[780px] items-center justify-between border border-border bg-surface px-4 py-2 text-xs ${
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
            placeholder="一闪而过的念头…（支持直接粘贴截图上传，超过 3.5MB 自动高清压缩）"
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

      {/* 浮光「时间串 × 杂志折叠手账」正文流 */}
      <div ref={streamRef} className="qs-m-stream mt-8 space-y-10">
        {monthGroups.length === 0 ? (
          <p className="py-10 text-sm text-muted">
            {moments.length === 0
              ? isOwner
                ? "尚无浮光记录，在上方随手落笔第一条吧。"
                : "暂未发布公开浮光。"
              : "当前标签下暂无浮光记录。"}
          </p>
        ) : (
          monthGroups.map((group, groupIdx) => {
            // 筛选标签时自动展开；默认展开最近 3 个月，更早月份可随时点击平滑展开
            const isCollapsed = activeTag
              ? false
              : (collapsedMonths[group.key] ?? groupIdx >= 3);
            const beats = buildMonthBeats(group.items);

            return (
              <section key={group.key} aria-label={group.cnLabel}>
                {/* 可点击丝滑折叠的中文月份卷首 */}
                <div className="mb-5 flex items-center gap-3">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleMonth(group.key)}
                    className="qs-m-month-btn inline-flex items-center gap-2.5 bg-transparent p-0 font-serif text-xs tracking-[0.24em] text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="inline-flex h-5 w-5 items-center justify-center border border-line-strong font-mono text-xs text-accent">
                      <span className="qs-m-fold-sign inline-block leading-none">
                        {isCollapsed ? "+" : "−"}
                      </span>
                    </span>
                    <span>{group.cnLabel}</span>
                    <span className="font-mono text-xs tracking-normal text-ink-muted">
                      （{group.items.length} 帧 ·{" "}
                      {isCollapsed ? "点此展开" : "点此折叠"}）
                    </span>
                  </button>
                  <span className="h-px flex-1 bg-border" />
                </div>

                {/* CSS Grid 0fr <-> 1fr 丝滑卷轴抽屉 */}
                <div
                  className={`qs-m-drawer${isCollapsed ? " is-collapsed" : ""}`}
                >
                  <div className="qs-m-drawer-inner">
                    <div className="qs-m-drawer-body">
                      {/* 左侧完整时间主线 + 随滚绘出的朱砂进度墨线 */}
                      <div className="qs-m-track relative space-y-10 pl-6 sm:pl-10">
                        <div
                          aria-hidden="true"
                          className="qs-m-ink-progress pointer-events-none absolute w-[1.5px]"
                        />

                        {beats.map((beat) => {
                          if (beat.kind === "notes") {
                            const { entries } = beat;
                            const first = entries[0]!;
                            const second = entries[1];
                            const dateHeading = second
                              ? `${first.meta.ym}.${first.meta.day} — ${second.meta.day}`
                              : `${first.meta.ym}.${first.meta.day}`;

                            return (
                              <article
                                key={beat.key}
                                className="qs-m-beat relative"
                              >
                                <span
                                  aria-hidden="true"
                                  className="qs-m-dot absolute top-2.5 -left-[28.5px] h-2.5 w-2.5 rounded-full sm:-left-[44.5px]"
                                />

                                <div className="mb-3 flex flex-wrap items-center gap-2.5 font-mono text-xs text-ink-muted">
                                  <span className="font-serif text-base font-semibold text-foreground">
                                    {dateHeading}
                                  </span>
                                  {!second && first.meta.time && (
                                    <span>{first.meta.time}</span>
                                  )}
                                  {!second && first.item.location && (
                                    <span>· {first.item.location}</span>
                                  )}
                                  {second && <span>· 随笔折笺</span>}
                                </div>

                                <div
                                  className={`grid grid-cols-1 gap-6 items-start ${
                                    entries.length === 2
                                      ? "md:grid-cols-2"
                                      : "max-w-[740px]"
                                  }`}
                                >
                                  {entries.map((entry, idx) => {
                                    const { item, meta, tapeTone } = entry;
                                    const rot =
                                      entries.length === 1
                                        ? "-0.4deg"
                                        : idx === 0
                                          ? "-0.55deg"
                                          : "0.6deg";
                                    const enterX =
                                      idx === 0 ? "-14px" : "14px";
                                    return (
                                      <div
                                        key={item.id}
                                        className="qs-m-layer-note"
                                        style={
                                          {
                                            "--enter-x": enterX,
                                          } as React.CSSProperties
                                        }
                                      >
                                        <div
                                          className={`qs-m-fold-note qs-m-note-paper qs-m-ruled p-5 pr-8 sm:p-6 sm:pr-8 ${
                                            idx === 1 ? "md:mt-3" : ""
                                          }`}
                                          style={
                                            {
                                              "--r": rot,
                                            } as React.CSSProperties
                                          }
                                        >
                                          <FoldCornerSvg />
                                          <span
                                            aria-hidden="true"
                                            className={`qs-m-tape qs-m-layer-tape qs-m-tape-${tapeTone} -top-2 ${
                                              idx === 0
                                                ? "left-8"
                                                : "right-10"
                                            }`}
                                            style={
                                              {
                                                "--tr":
                                                  idx === 0
                                                    ? "-3.5deg"
                                                    : "3.5deg",
                                              } as React.CSSProperties
                                            }
                                          />

                                          <div className="mb-3 flex items-start justify-between gap-2 border-b border-dashed border-border pb-2.5 pr-2">
                                            <div className="flex flex-wrap items-baseline gap-2">
                                              <span className="font-serif text-2xl font-semibold leading-none text-accent">
                                                {meta.day}
                                              </span>
                                              <span className="font-mono text-xs text-ink-muted">
                                                {meta.time || meta.ym}
                                                {item.location
                                                  ? ` · ${item.location}`
                                                  : ""}
                                              </span>
                                            </div>
                                            {renderOwnerActions(item)}
                                          </div>

                                          <div className="border-l-2 border-accent pl-3.5">
                                            <p className="whitespace-pre-line font-serif text-[14px] leading-[1.95] text-foreground">
                                              {item.content}
                                            </p>
                                          </div>

                                          {item.tags &&
                                            item.tags.length > 0 && (
                                              <div className="mt-3.5 flex flex-wrap gap-2.5 font-mono text-xs text-ink-muted">
                                                {item.tags.map((tag) => (
                                                  <button
                                                    key={tag}
                                                    type="button"
                                                    onClick={() =>
                                                      setActiveTag((curr) =>
                                                        curr === tag ? "" : tag,
                                                      )
                                                    }
                                                    className="border-b border-dashed border-line-strong pb-0.5 transition-colors hover:text-accent cursor-pointer"
                                                  >
                                                    #{tag}
                                                  </button>
                                                ))}
                                              </div>
                                            )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </article>
                            );
                          }

                          // 带图浮光：12 栏杂志折叠跨页（照片 7 栏完整大气 + 折角便签 5 栏轻搭边缘，左右交替）
                          const { entry, photoRight } = beat;
                          const { item, meta } = entry;

                          return (
                            <article
                              key={beat.key}
                              className="qs-m-beat relative"
                            >
                              <span
                                aria-hidden="true"
                                className="qs-m-dot absolute top-2.5 -left-[28.5px] h-2.5 w-2.5 rounded-full sm:-left-[44.5px]"
                              />

                              <div className="mb-3 flex flex-wrap items-center gap-2.5 font-mono text-xs text-ink-muted">
                                <span className="font-serif text-base font-semibold text-foreground">
                                  {meta.ym}.{meta.day}
                                </span>
                                {meta.time && <span>{meta.time}</span>}
                                {item.location && (
                                  <span>· {item.location}</span>
                                )}
                              </div>

                              <div className="relative grid grid-cols-1 items-center gap-y-4 md:grid-cols-12">
                                <div
                                  className={`qs-m-layer-photo md:col-span-7 md:row-start-1 ${
                                    photoRight
                                      ? "md:col-start-6"
                                      : "md:col-start-1"
                                  }`}
                                >
                                  {renderPhotoStage(entry, photoRight)}
                                </div>

                                <div
                                  className={`qs-m-layer-note relative z-10 md:col-span-5 md:row-start-1 ${
                                    photoRight
                                      ? "md:col-start-1 md:-mr-5"
                                      : "md:col-start-8 md:-ml-5"
                                  }`}
                                  style={
                                    {
                                      "--enter-x": photoRight
                                        ? "-20px"
                                        : "20px",
                                    } as React.CSSProperties
                                  }
                                >
                                  <div
                                    className="qs-m-fold-note qs-m-card-paper qs-m-ruled p-5 pr-8 sm:p-6 sm:pr-8"
                                    style={
                                      {
                                        "--r": photoRight
                                          ? "-0.7deg"
                                          : "0.7deg",
                                      } as React.CSSProperties
                                    }
                                  >
                                    <FoldCornerSvg />

                                    <div className="mb-3 flex items-start justify-between gap-2 border-b border-dashed border-border pb-2.5 pr-2">
                                      <div className="flex flex-wrap items-baseline gap-2">
                                        <span className="font-serif text-3xl font-semibold leading-none text-accent">
                                          {meta.day}
                                        </span>
                                        <span className="font-mono text-xs text-ink-muted">
                                          {meta.ym}
                                          {item.location
                                            ? ` · ${item.location}`
                                            : ""}
                                        </span>
                                      </div>
                                      {renderOwnerActions(item)}
                                    </div>

                                    <p className="whitespace-pre-line text-[13.5px] leading-[1.95] text-foreground">
                                      {item.content}
                                    </p>

                                    {item.tags && item.tags.length > 0 && (
                                      <div className="mt-4 flex flex-wrap gap-3 border-t border-dashed border-border pt-2.5 font-mono text-xs text-ink-muted">
                                        {item.tags.map((tag) => (
                                          <button
                                            key={tag}
                                            type="button"
                                            onClick={() =>
                                              setActiveTag((curr) =>
                                                curr === tag ? "" : tag,
                                              )
                                            }
                                            className="border-b border-dashed border-line-strong pb-0.5 transition-colors hover:text-accent cursor-pointer"
                                          >
                                            #{tag}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>

      <VerticalLightbox
        item={null}
        items={lightboxState?.items}
        index={lightboxState?.index ?? 0}
        onIndexChange={(next) =>
          setLightboxState((curr) => (curr ? { ...curr, index: next } : curr))
        }
        returnFocusTo={lightboxState?.trigger ?? null}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
