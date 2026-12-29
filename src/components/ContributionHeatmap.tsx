"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  BlogWritingCalendar,
  ContributionLevel,
  GitHubContributionCalendar,
} from "@/lib/github-contributions";

interface ContributionHeatmapProps {
  github: GitHubContributionCalendar;
  writing: BlogWritingCalendar;
  /** card：旧 Bento 卡片样式；band：手卷竖读上下 1px 细线无外框横带 */
  variant?: "card" | "band";
  /** 可选自定义标题（默认：band 模式用「落笔与留迹」，card 模式显示来源名） */
  heading?: string;
}

const LEVEL_VAR: Record<ContributionLevel, string> = {
  0: "var(--gh-level-0)",
  1: "var(--gh-level-1)",
  2: "var(--gh-level-2)",
  3: "var(--gh-level-3)",
  4: "var(--gh-level-4)",
};

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * 双模式 52 周贡献绿格子（共享增强版）：
 * - 52 周月份轴（每周首个日 <= 7 且换月处标注「X月」）；
 * - roving tabindex + 方向键逐日焦点切换，支持屏幕阅读器读取每日详情；
 * - 模式切换按钮具备 aria-pressed 并与 URL `?heat=github|writing` 同步；
 * - 首视物质化（scale .6→1）+ 数字 count-up（600ms）+ 切换时奇偶列编织；
 * - 严格遵守 prefers-reduced-motion。
 */
export function ContributionHeatmap({
  github,
  writing,
  variant = "card",
  heading,
}: ContributionHeatmapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [mode, setMode] = useState<"github" | "writing">(
    github.available ? "github" : "writing",
  );
  const [hoverText, setHoverText] = useState<string>("");
  const [activeCol, setActiveCol] = useState<number>(-1);
  const [focusPos, setFocusPos] = useState<{ w: number; d: number }>({
    w: 0,
    d: 0,
  });
  const [displayGhTotal, setDisplayGhTotal] = useState<number>(
    github.totalContributions,
  );
  const hasMaterializedRef = useRef(false);
  const hasCountedRef = useRef(false);
  const switchAnimTriggerRef = useRef(0);

  // 初始化读取 URL 查询参数 ?heat=github|writing（不触发整页重渲）
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlMode = params.get("heat");
      if (urlMode === "github" || urlMode === "writing") {
        // 使用微任务避免同步 setState 触发 lint 警告
        queueMicrotask(() => setMode(urlMode));
      }
    } catch {
      // 忽略异常环境
    }
  }, []);

  const isGh = mode === "github";
  const weeks = isGh ? github.weeks : writing.weeks;

  // 计算 52 周月份轴标签位置
  const monthLabels = useMemo(() => {
    const labels: { weekIdx: number; text: string }[] = [];
    let lastMonth = -1;
    weeks.forEach((week, wIdx) => {
      const firstInMonth = week.days.find((day) => {
        const dom = Number(day.date.slice(8, 10));
        return dom >= 1 && dom <= 7;
      });
      if (!firstInMonth) return;
      const month = Number(firstInMonth.date.slice(5, 7));
      if (month >= 1 && month <= 12 && month !== lastMonth) {
        lastMonth = month;
        labels.push({ weekIdx: wIdx, text: `${month}月` });
      }
    });
    return labels;
  }, [weeks]);

  // 首视物质化 + 贡献总数 count-up（一次触发）
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || hasMaterializedRef.current) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const runReveal = () => {
      if (hasMaterializedRef.current) return;
      hasMaterializedRef.current = true;

      if (!reduced) {
        svg.querySelectorAll<SVGGElement>("g.wk").forEach((g, idx) => {
          g.animate(
            [
              { opacity: 0, transform: "scale(0.6)" },
              { opacity: 1, transform: "scale(1)" },
            ],
            {
              duration: 260,
              delay: idx * 10,
              easing: EASE,
              fill: "backwards",
            },
          );
        });
      }

      if (github.available && !hasCountedRef.current) {
        hasCountedRef.current = true;
        if (reduced) {
          setDisplayGhTotal(github.totalContributions);
          return;
        }
        let t0: number | null = null;
        const target = github.totalContributions;
        const step = (ts: number) => {
          if (t0 === null) t0 = ts;
          const p = Math.min(1, (ts - t0) / 600);
          setDisplayGhTotal(Math.round(target * p));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      runReveal();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect();
          runReveal();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(svg);
    return () => observer.disconnect();
  }, [github.available, github.totalContributions]);

  // 切换模式时执行奇偶列编织动效
  const handleSwitchMode = (nextMode: "github" | "writing") => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setHoverText("");
    setActiveCol(-1);
    setFocusPos({ w: 0, d: 0 });
    switchAnimTriggerRef.current += 1;

    try {
      const url = new URL(window.location.href);
      url.searchParams.set("heat", nextMode);
      window.history.replaceState(null, "", url.toString());
    } catch {
      // 忽略
    }

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!reduced) {
      requestAnimationFrame(() => {
        const svg = svgRef.current;
        if (!svg) return;
        svg.querySelectorAll<SVGGElement>("g.wk").forEach((g, idx) => {
          const offset = idx % 2 === 0 ? 4 : -4;
          g.animate(
            [
              { opacity: 0, transform: `translateY(${offset}px)` },
              { opacity: 1, transform: "none" },
            ],
            {
              duration: 240,
              delay: idx * 8,
              easing: "ease-out",
              fill: "backwards",
            },
          );
        });
      });
    }
  };

  const handleRectKeyDown = (
    e: React.KeyboardEvent<SVGRectElement>,
    w: number,
    d: number,
  ) => {
    let nw = w;
    let nd = d;
    if (e.key === "ArrowRight") nw = Math.min(weeks.length - 1, w + 1);
    else if (e.key === "ArrowLeft") nw = Math.max(0, w - 1);
    else if (e.key === "ArrowDown") nd = Math.min(6, d + 1);
    else if (e.key === "ArrowUp") nd = Math.max(0, d - 1);
    else return;

    e.preventDefault();
    const targetWeek = weeks[nw];
    if (!targetWeek || targetWeek.days.length === 0) return;
    const clampedD = Math.min(nd, targetWeek.days.length - 1);
    setFocusPos({ w: nw, d: clampedD });

    const nextRect = svgRef.current?.querySelector<SVGRectElement>(
      `rect[data-w="${nw}"][data-d="${clampedD}"]`,
    );
    nextRect?.focus();
  };

  const resolvedTitle =
    heading ??
    (variant === "band"
      ? "落笔与留迹"
      : isGh
        ? `GitHub 开源与代码贡献 (@${github.username})`
        : "年度写作与留迹足迹");

  const summaryText = isGh
    ? github.available
      ? `过去一年共 ${displayGhTotal.toLocaleString("zh-CN")} 次 Contributions`
      : `配置 GITHUB_TOKEN 后自动同步 @${github.username} 实时贡献`
    : `累计 ${writing.totalPosts} 篇札记${
        writing.totalMoments > 0 ? ` · ${writing.totalMoments} 条浮光` : ""
      } · 共 ${writing.totalWords.toLocaleString("zh-CN")} 字`;

  const containerClass =
    variant === "band"
      ? "qs-v-heat-band space-y-3.5"
      : "qs-bento-card space-y-3.5 p-5 sm:p-6";

  return (
    <section aria-label={resolvedTitle} className={containerClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-serif text-base font-semibold tracking-wide text-foreground sm:text-lg">
            {resolvedTitle}
          </h2>
          <span className="font-mono text-xs tabular-nums text-muted">
            {summaryText}
          </span>
        </div>

        {/* 纯文字 + 1px 朱砂底线模式切换 */}
        <div
          role="group"
          aria-label="贡献热力图数据源切换"
          className="flex items-center gap-4 font-mono text-xs"
        >
          <button
            type="button"
            aria-pressed={isGh}
            onClick={() => handleSwitchMode("github")}
            className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
              isGh
                ? "border-accent font-semibold text-foreground"
                : "border-transparent text-ink-muted hover:text-foreground"
            }`}
          >
            GitHub 贡献
          </button>
          <button
            type="button"
            aria-pressed={!isGh}
            onClick={() => handleSwitchMode("writing")}
            className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
              !isGh
                ? "border-accent font-semibold text-foreground"
                : "border-transparent text-ink-muted hover:text-foreground"
            }`}
          >
            博客写作足迹
          </button>
        </div>
      </div>

      {/* 52 周 × 7 天 SVG 绿格子矩阵（含月份轴与 roving tabindex） */}
      <div className="w-full overflow-x-auto pb-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${Math.max(weeks.length, 52) * 13} 105`}
          role="group"
          aria-label={
            isGh
              ? "52 周 GitHub 贡献热力图，聚焦后可用方向键逐日查看"
              : "52 周博客写作足迹热力图，聚焦后可用方向键逐日查看"
          }
          onMouseLeave={() => setActiveCol(-1)}
          className="qs-heat-svg block h-auto w-full min-w-[560px]"
        >
          {/* 顶部月份标签 */}
          {monthLabels.map((m) => (
            <text key={`${m.weekIdx}-${m.text}`} x={m.weekIdx * 13} y={8}>
              {m.text}
            </text>
          ))}

          {/* 52 列绿格 */}
          {weeks.map((week, wIdx) => (
            <g
              key={wIdx}
              className={`wk${activeCol === wIdx ? " is-dim" : ""}`}
            >
              {week.days.map((day, dIdx) => {
                const tip = isGh
                  ? `${day.date} · ${
                      day.count > 0
                        ? `${day.count} 次 GitHub 代码贡献`
                        : "无提交"
                    }`
                  : `${day.date} · ${
                      day.count > 0
                        ? `落笔 ${day.count} 次（约 ${(day.words ?? 0).toLocaleString("zh-CN")} 字）`
                        : "未落笔"
                    }`;
                const isTabStop = focusPos.w === wIdx && focusPos.d === dIdx;

                return (
                  <rect
                    key={day.date}
                    data-w={wIdx}
                    data-d={dIdx}
                    x={wIdx * 13}
                    y={14 + dIdx * 13}
                    width={10}
                    height={10}
                    rx={2}
                    fill={LEVEL_VAR[day.level]}
                    tabIndex={isTabStop ? 0 : -1}
                    aria-label={tip}
                    onMouseEnter={() => {
                      setHoverText(tip);
                      setActiveCol(wIdx);
                    }}
                    onFocus={() => {
                      setHoverText(tip);
                      setActiveCol(wIdx);
                    }}
                    onBlur={() => setActiveCol(-1)}
                    onKeyDown={(e) => handleRectKeyDown(e, wIdx, dIdx)}
                  >
                    <title>{tip}</title>
                  </rect>
                );
              })}
            </g>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-muted">
        <span aria-live="polite">
          {hoverText ||
            (isGh && !github.available
              ? "当前为本地离线模式，可点右上角「博客写作足迹」查看本地创作统计"
              : "鼠标移至绿格，或 Tab 聚焦后用方向键查看当日记录")}
        </span>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span>少</span>
          {([0, 1, 2, 3, 4] as const).map((lv) => (
            <span
              key={lv}
              className="inline-block h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: LEVEL_VAR[lv] }}
            />
          ))}
          <span>多</span>
        </div>
      </div>
    </section>
  );
}
