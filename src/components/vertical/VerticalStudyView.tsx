"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ViewTransition,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PostSummary, PostTimelineInfo } from "@/lib/content";
import { VerticalPageHeader } from "./VerticalShell";

export interface VerticalStudyPostItem extends PostSummary {
  timeline: PostTimelineInfo;
  plainBody: string;
}

interface VerticalStudyViewProps {
  posts: VerticalStudyPostItem[];
  isOwner: boolean;
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  initialYear?: string;
  initialMonth?: string;
  initialView?: string;
}

type StudyFilter =
  | { kind: "all" }
  | { kind: "starred" }
  | { kind: "visibility"; value: "public" | "private" | "draft" }
  | { kind: "cat"; value: string }
  | { kind: "year"; value: string }
  | { kind: "yearMonth"; year: string; month: string }
  | { kind: "tag"; value: string };

interface MonthGroup {
  monthKey: string;
  label: string;
  posts: VerticalStudyPostItem[];
}

interface YearGroup {
  year: string;
  total: number;
  months: MonthGroup[];
}

interface CurvePoint {
  x: number;
  y: number;
}

const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

function normalizeMonthKey(raw?: string): string {
  const clean = (raw ?? "").trim();
  if (!clean) return "00";
  const num = Number(clean);
  if (!Number.isInteger(num) || num < 1 || num > 12) return "00";
  return String(num).padStart(2, "0");
}

function formatMonthLabel(monthKey: string): string {
  const num = Number(monthKey);
  if (!Number.isInteger(num) || num < 1 || num > 12) return "未标月份";
  return `${num} 月`;
}

function compareYearKeysDesc(a: string, b: string): number {
  if (a === b) return 0;
  if (a === "未标年份") return 1;
  if (b === "未标年份") return -1;
  return b.localeCompare(a);
}

function compareMonthKeysDesc(a: string, b: string): number {
  if (a === b) return 0;
  if (a === "00") return 1;
  if (b === "00") return -1;
  return b.localeCompare(a);
}

/**
 * 曲水流觞 · 贝塞尔双缕弧线路径生成：
 * - 根据年份玉扣、月份琉璃珠与卷末收束琉璃珠的实时中心坐标，生成 100% 穿过每颗球心的 C1 连续平滑弧线；
 * - 任意长段落（如某月含 5～10 篇文章）按高度自动分段生成柔缓交替水波弧线，绝不在中途截断或僵硬拉直；
 * - 第二缕流光伴丝在珠间舒展缠绕、到每颗琉璃珠球心自然汇合，首尾对称轻收淡出。
 */
function buildCurvedSilkPath(
  points: readonly CurvePoint[],
  options: {
    phaseSign: number;
    twinOffset: number;
    tailBottom: number;
    gutter: number;
    center: number;
    amp: number;
  },
): string {
  if (points.length === 0) return "";
  const { phaseSign, twinOffset, tailBottom, gutter, center, amp } = options;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const clampX = (x: number) => Math.max(4, Math.min(gutter - 4, x));

  // 顶部柔和入笔短弧
  const startX = clampX(first.x - phaseSign * Math.min(amp * 0.45, 7));
  const startY = Math.max(0, first.y - 18);
  let d = `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${first.x.toFixed(1)} ${(first.y - 9).toFixed(1)} ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;

  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i]!;
    const p1 = points[i + 1]!;
    const dy = p1.y - p0.y;
    const dx = p1.x - p0.x;
    const dir = i % 2 === 0 ? 1 : -1;

    if (dy > 240) {
      // 长段落自动铺开多段 C1 连续柔缓水波，确保从起珠一直优雅蜿蜒到落珠（含卷末收束琉璃珠）
      const p0Side = Math.abs(p0.x - center) < 2 ? 0 : p0.x > center ? 1 : -1;
      const p1Side = Math.abs(p1.x - center) < 2 ? 1 : p1.x > center ? 1 : -1;
      let segments = Math.max(2, Math.min(10, Math.round(dy / 220)));

      // 调整段数奇偶，使相邻折点严格左右交替、衔接最舒展
      if (p0Side !== 0) {
        const wantOdd = p0Side !== p1Side;
        if (wantOdd && segments % 2 === 0) segments += 1;
        if (!wantOdd && segments % 2 === 1) segments += 1;
      }

      const waveAmp = Math.max(amp * 0.72, 8);
      const waypoints: CurvePoint[] = [p0];
      for (let k = 1; k < segments; k += 1) {
        const side = (segments - k) % 2 === 1 ? -p1Side : p1Side;
        const twinWave = twinOffset * 0.55 * (k % 2 === 0 ? 1 : -1);
        waypoints.push({
          x: clampX(center + side * waveAmp + twinWave),
          y: p0.y + (dy * k) / segments,
        });
      }
      waypoints.push(p1);

      for (let k = 0; k < waypoints.length - 1; k += 1) {
        const a = waypoints[k]!;
        const b = waypoints[k + 1]!;
        const segDy = b.y - a.y;
        const startBow = k === 0 ? twinOffset * 0.45 * dir : 0;
        const endBow = k === waypoints.length - 2 ? -twinOffset * 0.45 * dir : 0;
        const c1x = clampX(a.x + startBow);
        const c1y = a.y + segDy * 0.48;
        const c2x = clampX(b.x + endBow);
        const c2y = b.y - segDy * 0.48;
        d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      }
    } else {
      const extraSway =
        Math.abs(dx) < 3 ? dir * Math.max(amp * 0.8, 8) : dx > 0 ? 3 : -3;
      const c1x = clampX(p0.x + extraSway + twinOffset * dir);
      const c1y = p0.y + dy * 0.48;
      const c2x = clampX(p1.x - extraSway - twinOffset * dir);
      const c2y = p1.y - dy * 0.48;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
  }

  // 卷末收束琉璃珠下方对称微弧淡出
  const endY = last.y + tailBottom;
  const endX = clampX(last.x + phaseSign * Math.min(amp * 0.45, 7));
  d += ` Q ${last.x.toFixed(1)} ${(last.y + tailBottom * 0.52).toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
  return d;
}

function buildSnippet(
  plainBody: string,
  summary: string,
  terms: string[],
): string {
  if (plainBody && terms.length > 0) {
    const lower = plainBody.toLowerCase();
    let hitIdx = -1;
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx !== -1 && (hitIdx === -1 || idx < hitIdx)) hitIdx = idx;
    }
    if (hitIdx !== -1) {
      const start = Math.max(0, hitIdx - 28);
      const end = Math.min(plainBody.length, hitIdx + 100);
      return `${start > 0 ? "…" : ""}${plainBody.slice(start, end).trim()}${
        end < plainBody.length ? "…" : ""
      }`;
    }
  }
  return summary || plainBody.slice(0, 120);
}

function HighlightedText({
  text,
  terms,
}: {
  text: string;
  terms: string[];
}) {
  if (!text || terms.length === 0) return <>{text}</>;
  const pattern = terms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const re = new RegExp(`(${pattern})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={`${part}-${i}`} className="qs-v-mark">
            {part}
          </mark>
        ) : (
          <span key={`${part}-${i}`}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * 竖读 · 书房（/study）：
 * - 完整保留双栏目录骨架（全文检索、分类、珍藏、可见范围、时间轴/精简列表切换、随机漫步）；
 * - 升级为「发表日优先 + 年 → 月倒序」时间轴，以双缕流光贝塞尔弧线串起年份玉扣与清透玻璃星璃珠；
 * - 支持点击月份/琉璃珠丝滑折叠展开（60fps SVG 弧线实时跟随弯曲）与左侧年份→月份抽屉联动。
 */
export function VerticalStudyView({
  posts,
  isOwner,
  initialQuery = "",
  initialCategory = "",
  initialTag = "",
  initialYear = "",
  initialMonth = "",
  initialView = "",
}: VerticalStudyViewProps) {
  const router = useRouter();
  const rawGradId = useId();
  const gradId = `qs-silk-grad-${rawGradId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const rowsRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const glowPathRef = useRef<SVGPathElement>(null);
  const twinPathRef = useRef<SVGPathElement>(null);
  const mainPathRef = useRef<SVGPathElement>(null);
  const shimmerPathRef = useRef<SVGPathElement>(null);
  const walkIconRef = useRef<HTMLSpanElement>(null);
  const animRafRef = useRef<number>(0);

  const [query, setQuery] = useState(initialQuery);
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [compact, setCompact] = useState(initialView === "compact");
  const [collapsedMonths, setCollapsedMonths] = useState<
    Record<string, boolean>
  >({});
  const [filter, setFilter] = useState<StudyFilter>(() => {
    if (initialCategory) return { kind: "cat", value: initialCategory };
    if (initialTag) return { kind: "tag", value: initialTag };
    if (initialYear && initialMonth) {
      const normalized = normalizeMonthKey(initialMonth);
      if (normalized !== "00") {
        return { kind: "yearMonth", year: initialYear, month: normalized };
      }
    }
    if (initialYear) return { kind: "year", value: initialYear };
    return { kind: "all" };
  });

  // 检索防抖：输入停顿 180ms 后才落地到过滤与地址栏
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput), 180);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  // 将检索、筛选（含年/月）与视图态同步至地址栏，刷新不丢状态
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (query.trim()) url.searchParams.set("q", query.trim());
      else url.searchParams.delete("q");

      url.searchParams.delete("category");
      url.searchParams.delete("tag");
      url.searchParams.delete("year");
      url.searchParams.delete("month");
      if (filter.kind === "cat") url.searchParams.set("category", filter.value);
      if (filter.kind === "tag") url.searchParams.set("tag", filter.value);
      if (filter.kind === "year") url.searchParams.set("year", filter.value);
      if (filter.kind === "yearMonth") {
        url.searchParams.set("year", filter.year);
        url.searchParams.set("month", filter.month);
      }

      if (compact) url.searchParams.set("view", "compact");
      else url.searchParams.delete("view");

      window.history.replaceState(null, "", url.toString());
    } catch {
      // 忽略异常环境
    }
  }, [query, filter, compact]);

  const stats = useMemo(() => {
    const categories = new Map<string, number>();
    const yearsMap = new Map<
      string,
      { count: number; months: Map<string, number> }
    >();
    let starred = 0;
    let publicCount = 0;
    let privateCount = 0;
    let draftCount = 0;

    for (const p of posts) {
      categories.set(p.category, (categories.get(p.category) ?? 0) + 1);

      const y = p.timeline.year;
      const m = normalizeMonthKey(p.timeline.month);
      let yEntry = yearsMap.get(y);
      if (!yEntry) {
        yEntry = { count: 0, months: new Map<string, number>() };
        yearsMap.set(y, yEntry);
      }
      yEntry.count += 1;
      yEntry.months.set(m, (yEntry.months.get(m) ?? 0) + 1);

      if (p.starred) starred++;
      if (p.visibility === "public") publicCount++;
      else if (p.visibility === "private") privateCount++;
      else draftCount++;
    }

    const years = [...yearsMap.entries()]
      .sort((a, b) => compareYearKeysDesc(a[0], b[0]))
      .map(([year, info]) => ({
        year,
        count: info.count,
        months: [...info.months.entries()].sort((a, b) =>
          compareMonthKeysDesc(a[0], b[0]),
        ),
      }));

    return {
      categories: [...categories.entries()].sort((a, b) => b[1] - a[1]),
      years,
      starred,
      publicCount,
      privateCount,
      draftCount,
    };
  }, [posts]);

  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (filter.kind === "starred" && !p.starred) return false;
      if (filter.kind === "visibility" && p.visibility !== filter.value)
        return false;
      if (filter.kind === "cat" && p.category !== filter.value) return false;
      if (filter.kind === "year" && p.timeline.year !== filter.value)
        return false;
      if (
        filter.kind === "yearMonth" &&
        (p.timeline.year !== filter.year ||
          normalizeMonthKey(p.timeline.month) !== filter.month)
      ) {
        return false;
      }
      if (filter.kind === "tag" && !p.tags.includes(filter.value)) return false;

      if (terms.length === 0) return true;
      const hay = [
        p.title,
        p.summary,
        p.category,
        p.slug,
        p.date,
        p.eventDate ?? "",
        p.eventFuzzyDate ?? "",
        p.toldDate ?? "",
        p.timeline.year,
        p.timeline.month,
        ...p.tags,
        p.plainBody,
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [posts, filter, terms]);

  // 年 → 月双层倒序分组（例：2027 -> 1 月；2026 -> 12 月 -> 11 月 -> 10 月）
  const groupedTimeline = useMemo<YearGroup[]>(() => {
    const yearMap = new Map<
      string,
      { total: number; months: Map<string, VerticalStudyPostItem[]> }
    >();

    for (const p of filteredPosts) {
      const y = p.timeline.year;
      const m = normalizeMonthKey(p.timeline.month);
      let yEntry = yearMap.get(y);
      if (!yEntry) {
        yEntry = { total: 0, months: new Map() };
        yearMap.set(y, yEntry);
      }
      yEntry.total += 1;
      const list = yEntry.months.get(m) ?? [];
      list.push(p);
      yEntry.months.set(m, list);
    }

    return [...yearMap.entries()]
      .sort((a, b) => compareYearKeysDesc(a[0], b[0]))
      .map(([year, info]) => ({
        year,
        total: info.total,
        months: [...info.months.entries()]
          .sort((a, b) => compareMonthKeysDesc(a[0], b[0]))
          .map(([monthKey, mPosts]) => ({
            monthKey,
            label: formatMonthLabel(monthKey),
            posts: mPosts,
          })),
      }));
  }, [filteredPosts]);

  // 实时同步左侧双缕流光贝塞尔弧线，确保 0px 精准穿过每颗玉扣与琉璃珠球心
  const syncSilkCurves = useCallback(() => {
    const track = trackRef.current;
    const svg = svgRef.current;
    if (!track || !svg) return;

    const styles = window.getComputedStyle(track);
    const gutter = parseFloat(styles.getPropertyValue("--qs-gutter")) || 64;
    const center = parseFloat(styles.getPropertyValue("--qs-center")) || 30;
    const amp = parseFloat(styles.getPropertyValue("--qs-amp")) || 17;

    const trackRect = track.getBoundingClientRect();
    const nodes = track.querySelectorAll<HTMLElement>("[data-silk-node]");
    const points: CurvePoint[] = [];
    nodes.forEach((node) => {
      const r = node.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      points.push({
        x: r.left - trackRect.left + r.width / 2,
        y: r.top - trackRect.top + r.height / 2,
      });
    });

    const h = Math.max(track.scrollHeight, 80);
    svg.setAttribute("viewBox", `0 0 ${gutter} ${h}`);
    svg.style.height = `${h}px`;

    // 底部已有卷末收束琉璃珠，尾丝与顶部入笔对称轻收 18px 即可
    const tailBottom = 18;

    const mainD = buildCurvedSilkPath(points, {
      phaseSign: 1,
      twinOffset: 0,
      tailBottom,
      gutter,
      center,
      amp,
    });
    const twinD = buildCurvedSilkPath(points, {
      phaseSign: -1,
      twinOffset: Math.max(5, amp * 0.48),
      tailBottom,
      gutter,
      center,
      amp,
    });

    glowPathRef.current?.setAttribute("d", mainD);
    mainPathRef.current?.setAttribute("d", mainD);
    shimmerPathRef.current?.setAttribute("d", mainD);
    twinPathRef.current?.setAttribute("d", twinD);
  }, []);

  const animateSilkDuringTransition = useCallback(
    (durationMs = 400) => {
      if (animRafRef.current) {
        window.cancelAnimationFrame(animRafRef.current);
        animRafRef.current = 0;
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        window.requestAnimationFrame(syncSilkCurves);
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        syncSilkCurves();
        if (now - start < durationMs) {
          animRafRef.current = window.requestAnimationFrame(step);
        } else {
          animRafRef.current = 0;
        }
      };
      animRafRef.current = window.requestAnimationFrame(step);
    },
    [syncSilkCurves],
  );

  // 布局变动、窗口缩放、异步字体就绪时自动重绘贴合弧线
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    syncSilkCurves();
    const raf = window.requestAnimationFrame(syncSilkCurves);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        syncSilkCurves();
      });
      observer.observe(track);
    }

    window.addEventListener("resize", syncSilkCurves, { passive: true });
    let cancelled = false;
    document.fonts?.ready
      .then(() => {
        if (!cancelled) syncSilkCurves();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", syncSilkCurves);
    };
  }, [groupedTimeline, compact, collapsedMonths, terms.length, syncSilkCurves]);

  useEffect(() => {
    return () => {
      if (animRafRef.current) {
        window.cancelAnimationFrame(animRafRef.current);
      }
    };
  }, []);

  // 列表变更时的轻量逐行 stagger（仅在筛选/视图切换时触发，打字防抖不重跑）
  useEffect(() => {
    const el = rowsRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.querySelectorAll<HTMLElement>(".qs-v-entry").forEach((row, idx) => {
      row.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 200,
          delay: Math.min(idx * 4, 80),
          easing: "ease-out",
          fill: "backwards",
        },
      );
    });
  }, [compact, filter]);

  const toggleMonth = (monthId: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthId]: !prev[monthId],
    }));
    animateSilkDuringTransition(400);
  };

  const headingLabel = useMemo(() => {
    if (terms.length > 0) return "检索结果";
    switch (filter.kind) {
      case "all":
        return "全部文章";
      case "starred":
        return "特别珍藏";
      case "visibility":
        return filter.value === "public"
          ? "仅看公开"
          : filter.value === "private"
            ? "仅看私密"
            : "仅看草稿";
      case "cat":
        return `分类 · ${filter.value}`;
      case "year":
        return filter.value === "未标年份" ? "未标年份" : `${filter.value} 年`;
      case "yearMonth":
        return filter.year === "未标年份"
          ? formatMonthLabel(filter.month)
          : `${filter.year} 年 ${formatMonthLabel(filter.month)}`;
      case "tag":
        return `#${filter.value}`;
    }
  }, [filter, terms.length]);

  const handleRandomWalk = () => {
    const pool = filteredPosts.length > 0 ? filteredPosts : posts;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!reduced && walkIconRef.current) {
      walkIconRef.current.animate(
        [{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }],
        { duration: 320, easing: SPRING },
      );
      window.setTimeout(() => {
        router.push(`/posts/${encodeURIComponent(picked.slug)}`, {
          transitionTypes: ["nav-forward"],
        });
      }, 180);
      return;
    }

    router.push(`/posts/${encodeURIComponent(picked.slug)}`);
  };

  const resetFilters = () => {
    setQuery("");
    setQueryInput("");
    setFilter({ kind: "all" });
  };

  // 为跨年份所有月份分配连续递增序号，并计算卷末收束琉璃珠的左右落位（与末月错落对称）
  const { yearMonthIndexed, totalMonthOrbs } = useMemo(() => {
    let orbOrder = 0;
    const list = groupedTimeline.map((yg) => ({
      ...yg,
      months: yg.months.map((mg) => ({
        ...mg,
        orbIndex: orbOrder++,
      })),
    }));
    return { yearMonthIndexed: list, totalMonthOrbs: orbOrder };
  }, [groupedTimeline]);

  return (
    <div>
      <VerticalPageHeader title="书房" />

      <div className="qs-v-study-grid">
        {/* 左侧目录抽屉（支持年份展开对应月份直达） */}
        <aside className="qs-v-drawer" aria-label="目录抽屉">
          <div className="qs-v-search-wrap">
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={isOwner ? "搜索标题、标签或正文…" : "搜索公开文章…"}
              aria-label="全文检索札记"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilter({ kind: "all" })}
            className={`qs-v-drawer-btn${filter.kind === "all" ? " is-sel" : ""}`}
          >
            <span>全部文章</span>
            <span className="n">{posts.length}</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => setFilter({ kind: "starred" })}
              className={`qs-v-drawer-btn${filter.kind === "starred" ? " is-sel" : ""}`}
            >
              <span>★ 特别珍藏</span>
              <span className="n">{stats.starred}</span>
            </button>
          )}

          {isOwner && (
            <>
              <p className="qs-v-drawer-grp">可见范围</p>
              {(
                [
                  { v: "public", label: "公开", count: stats.publicCount },
                  { v: "private", label: "私密", count: stats.privateCount },
                  { v: "draft", label: "草稿", count: stats.draftCount },
                ] as const
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => setFilter({ kind: "visibility", value: item.v })}
                  className={`qs-v-drawer-btn${
                    filter.kind === "visibility" && filter.value === item.v
                      ? " is-sel"
                      : ""
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="n">{item.count}</span>
                </button>
              ))}
            </>
          )}

          {stats.years.length > 0 && (
            <>
              <p className="qs-v-drawer-grp">时间线跳转</p>
              {stats.years.map(({ year, count, months }) => {
                const isYearSel =
                  filter.kind === "year" && filter.value === year;
                const isExpanded =
                  isYearSel ||
                  (filter.kind === "yearMonth" && filter.year === year);
                const validMonths = months.filter(([m]) => m !== "00");

                return (
                  <div key={year}>
                    <button
                      type="button"
                      onClick={() => setFilter({ kind: "year", value: year })}
                      className={`qs-v-drawer-btn${isYearSel ? " is-sel" : ""}`}
                    >
                      <span>{year === "未标年份" ? year : `${year} 年`}</span>
                      <span className="n">{count}</span>
                    </button>

                    {isExpanded && validMonths.length > 0 && (
                      <div className="qs-v-drawer-submonths">
                        {validMonths.map(([mo, moCount]) => {
                          const isMoSel =
                            filter.kind === "yearMonth" &&
                            filter.year === year &&
                            filter.month === mo;
                          return (
                            <button
                              key={`${year}-${mo}`}
                              type="button"
                              onClick={() =>
                                setFilter({
                                  kind: "yearMonth",
                                  year,
                                  month: mo,
                                })
                              }
                              className={`qs-v-drawer-subbtn${
                                isMoSel ? " is-sel" : ""
                              }`}
                            >
                              <span>{formatMonthLabel(mo)}</span>
                              <span className="n">{moCount}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {stats.categories.length > 0 && (
            <>
              <p className="qs-v-drawer-grp">内容分类</p>
              {stats.categories.map(([cat, count]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter({ kind: "cat", value: cat })}
                  className={`qs-v-drawer-btn${
                    filter.kind === "cat" && filter.value === cat
                      ? " is-sel"
                      : ""
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="n">{count}</span>
                </button>
              ))}
            </>
          )}
        </aside>

        {/* 右侧文章流：年 → 月倒序 + 双缕流光缠丝 + 清透玻璃星璃珠 */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-serif text-[26px] font-semibold tracking-[0.04em] text-foreground">
                {headingLabel}
              </h2>
              <span className="font-mono text-xs text-ink-muted">
                {filteredPosts.length} 篇
              </span>
              {(filter.kind !== "all" || query.trim() !== "") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-mono text-xs text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                >
                  清除筛选
                </button>
              )}
            </div>

            <div className="flex items-baseline gap-4 font-mono text-xs">
              {posts.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleRandomWalk}
                    className="border-b border-transparent pb-0.5 text-accent transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <span
                      ref={walkIconRef}
                      className="mr-1 inline-block"
                      aria-hidden="true"
                    >
                      ⇆
                    </span>
                    随机漫步
                  </button>
                  <span className="text-line-strong" aria-hidden="true">
                    |
                  </span>
                </>
              )}

              <div role="group" aria-label="视图切换" className="flex gap-4">
                <button
                  type="button"
                  aria-pressed={!compact}
                  onClick={() => setCompact(false)}
                  className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                    !compact
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  时间轴
                </button>
                <button
                  type="button"
                  aria-pressed={compact}
                  onClick={() => setCompact(true)}
                  className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                    compact
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  精简列表
                </button>
              </div>
            </div>
          </div>

          <div
            ref={rowsRef}
            className={`qs-v-study-rows${compact ? " is-compact" : ""}`}
          >
            {yearMonthIndexed.length === 0 ? (
              <p className="py-10 text-sm text-muted">
                {posts.length === 0
                  ? "书桌已摆好，尚待落笔。"
                  : "无命中札记。"}
                {posts.length > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ml-2.5 border-b border-dashed border-line-strong pb-0.5 text-accent cursor-pointer"
                  >
                    清空检索与筛选
                  </button>
                )}
              </p>
            ) : (
              <div ref={trackRef} className="qs-v-curve-track mt-6 space-y-8">
                {/* 双缕流光贝塞尔弧线（随月份折叠、视口缩放实时贴合每颗玉扣与琉璃珠球心） */}
                <svg
                  ref={svgRef}
                  className="qs-v-silk-svg"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="var(--qs-silk-c1)"
                        stopOpacity="0"
                      />
                      <stop
                        offset="6%"
                        stopColor="var(--qs-silk-c1)"
                        stopOpacity="1"
                      />
                      <stop
                        offset="52%"
                        stopColor="var(--qs-silk-c2)"
                        stopOpacity="1"
                      />
                      <stop
                        offset="96%"
                        stopColor="var(--qs-silk-c3)"
                        stopOpacity="1"
                      />
                      <stop
                        offset="100%"
                        stopColor="var(--qs-silk-c3)"
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>
                  <path
                    ref={glowPathRef}
                    fill="none"
                    stroke="var(--qs-silk-glow)"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    ref={twinPathRef}
                    fill="none"
                    stroke="var(--qs-silk-twin)"
                    strokeWidth="0.95"
                    strokeLinecap="round"
                  />
                  <path
                    ref={mainPathRef}
                    fill="none"
                    stroke={`url(#${gradId})`}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    ref={shimmerPathRef}
                    className="qs-v-silk-shimmer"
                    fill="none"
                    stroke="var(--qs-silk-c1)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    opacity="0.65"
                  />
                </svg>

                {yearMonthIndexed.map((yearGroup, yIdx) => {
                  const datedMonthCount = yearGroup.months.filter(
                    (m) => m.monthKey !== "00",
                  ).length;
                  return (
                    <section
                      key={yearGroup.year}
                      aria-label={
                        yearGroup.year === "未标年份"
                          ? "未标年份"
                          : `${yearGroup.year} 年`
                      }
                      className={`space-y-5${yIdx > 0 ? " pt-2" : ""}`}
                    >
                      {/* 年份大标题 + 菱形玉扣 */}
                      <div className="relative flex items-baseline justify-between gap-3 border-b border-border pb-2">
                        <span
                          className="qs-v-year-knot"
                          data-silk-node="year"
                          aria-hidden="true"
                        />
                        <h3 className="font-serif text-[30px] font-semibold tracking-[0.02em] text-foreground">
                          {yearGroup.year}
                        </h3>
                        <span className="font-mono text-[11px] text-ink-muted">
                          {yearGroup.total} 篇
                          {datedMonthCount > 0 ? ` · ${datedMonthCount} 个月` : ""}
                        </span>
                      </div>

                    {/* 该年份下按月份倒序串起的琉璃珠小节 */}
                    <div className="space-y-6">
                      {yearGroup.months.map((monthGroup) => {
                        const monthId = `${yearGroup.year}-${monthGroup.monthKey}`;
                        // 有搜索词时自动展开所有命中月份，不隐藏检索结果
                        const isCollapsed =
                          terms.length > 0
                            ? false
                            : Boolean(collapsedMonths[monthId]);
                        const orbSideClass =
                          monthGroup.orbIndex % 2 === 0
                            ? "is-left"
                            : "is-right";

                        return (
                          <div
                            key={monthId}
                            className={`qs-v-month-block relative${
                              isCollapsed ? " is-folded" : ""
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={!isCollapsed}
                              onClick={() => toggleMonth(monthId)}
                              className="qs-v-month-btn"
                            >
                              <span
                                className={`qs-v-liuli-orb ${orbSideClass}`}
                                data-silk-node="month"
                                aria-hidden="true"
                              />
                              <span className="qs-v-month-label font-serif text-[17px] font-semibold tracking-wider text-foreground transition-colors">
                                {monthGroup.label}
                              </span>
                              <span className="font-mono text-[11px] text-ink-muted">
                                {monthGroup.posts.length} 篇
                              </span>
                              <span
                                className="h-px flex-1 bg-border"
                                aria-hidden="true"
                              />
                              <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                                {isCollapsed ? "＋ 展开" : "− 收起"}
                              </span>
                            </button>

                            <div
                              className={`qs-v-month-drawer${
                                isCollapsed ? " is-collapsed" : ""
                              }`}
                            >
                              <div className="qs-v-month-drawer-inner">
                                {monthGroup.posts.map((post) => {
                                  const preview = buildSnippet(
                                    post.plainBody,
                                    post.summary,
                                    terms,
                                  );
                                  return (
                                    <div
                                      key={`${post.visibility}-${post.slug}`}
                                      className="qs-v-entry"
                                    >
                                      <Link
                                        href={`/posts/${encodeURIComponent(post.slug)}`}
                                        transitionTypes={["nav-forward"]}
                                        className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                      >
                                        <span
                                          className="qs-v-entry-go"
                                          aria-hidden="true"
                                        >
                                          →
                                        </span>
                                        <span className="qs-v-entry-meta">
                                          <span
                                            className={
                                              post.timeline.isFuzzy
                                                ? "italic text-accent"
                                                : undefined
                                            }
                                          >
                                            {post.timeline.displayDate}
                                          </span>
                                          {post.timeline.subDateLabel && (
                                            <span
                                              className={
                                                post.timeline.isMemoryNote
                                                  ? "ml-1 italic text-accent"
                                                  : "ml-1"
                                              }
                                            >
                                              ({post.timeline.subDateLabel})
                                            </span>
                                          )}
                                          {" · "}
                                          {post.category}
                                          {" · "}约 {post.readingMinutes} 分钟
                                          {isOwner &&
                                            post.visibility !== "public" && (
                                              <span className="ml-1.5 text-accent">
                                                [
                                                {post.visibility === "private"
                                                  ? "私密"
                                                  : "草稿"}
                                                ]
                                              </span>
                                            )}
                                          {isOwner && post.starred && (
                                            <span className="ml-1.5 text-accent">
                                              ★
                                            </span>
                                          )}
                                        </span>

                                        <ViewTransition
                                          name={`post-title-${post.slug}`}
                                          share="qs-title"
                                          default="none"
                                        >
                                          <span className="qs-v-entry-title">
                                            <HighlightedText
                                              text={post.title}
                                              terms={terms}
                                            />
                                          </span>
                                        </ViewTransition>

                                        {preview && (
                                          <p className="qs-v-entry-pv">
                                            <HighlightedText
                                              text={preview}
                                              terms={terms}
                                            />
                                          </p>
                                        )}
                                      </Link>

                                      {post.tags.length > 0 && (
                                        <div className="qs-v-entry-tags mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-ink-muted">
                                          {post.tags.map((tag) => (
                                            <button
                                              key={tag}
                                              type="button"
                                              onClick={() =>
                                                setFilter({
                                                  kind: "tag",
                                                  value: tag,
                                                })
                                              }
                                              className="transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                                            >
                                              #{tag}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                  );
                })}

                {/* 卷末收束琉璃珠：无论末月有多少篇文章、下方有无更早月份，双缕弧线始终蜿蜒贯通至此收尾 */}
                <div className="qs-v-track-tail" aria-hidden="true">
                  <span
                    className={`qs-v-liuli-orb ${
                      totalMonthOrbs % 2 === 0 ? "is-left" : "is-right"
                    }`}
                    data-silk-node="tail"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
