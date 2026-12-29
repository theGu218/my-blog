"use client";

import { useState } from "react";
import type {
  BlogWritingCalendar,
  ContributionLevel,
  GitHubContributionCalendar,
} from "@/lib/github-contributions";

interface ContributionHeatmapProps {
  github: GitHubContributionCalendar;
  writing: BlogWritingCalendar;
}

const LEVEL_VAR: Record<ContributionLevel, string> = {
  0: "var(--gh-level-0)",
  1: "var(--gh-level-1)",
  2: "var(--gh-level-2)",
  3: "var(--gh-level-3)",
  4: "var(--gh-level-4)",
};

/**
 * 双模式 52 周贡献绿格子卡片：
 * - 支持一键切换「GitHub 代码贡献」与「博客写作足迹」；
 * - 内部无胶囊灰框，切换开关采用纯文字 + 1px 朱砂底线；
 * - 热力格子采用正宗 GitHub 五阶森林绿，自动适配日间宣纸与夜间书房。
 */
export function ContributionHeatmap({
  github,
  writing,
}: ContributionHeatmapProps) {
  const [mode, setMode] = useState<"github" | "writing">(
    github.available ? "github" : "writing",
  );
  const [hoverText, setHoverText] = useState<string>("");

  const isGh = mode === "github";
  const weeks = isGh ? github.weeks : writing.weeks;

  const summaryText = isGh
    ? github.available
      ? `过去一年共 ${github.totalContributions} 次 Contributions`
      : `配置 GITHUB_TOKEN 后自动同步 @${github.username} 实时贡献`
    : `累计 ${writing.totalPosts} 篇札记${
        writing.totalMoments > 0 ? ` · ${writing.totalMoments} 条浮光` : ""
      } · 共 ${writing.totalWords.toLocaleString("zh-CN")} 字`;

  return (
    <section className="qs-bento-card space-y-3.5 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-serif text-base font-semibold text-foreground sm:text-lg">
            {isGh
              ? `GitHub 开源与代码贡献 (@${github.username})`
              : "年度写作与留迹足迹"}
          </h2>
          <span className="font-mono text-xs text-muted">{summaryText}</span>
        </div>

        {/* 纯文字 + 1px 细底线双模式切换（彻底去胶囊框） */}
        <div
          role="group"
          aria-label="贡献热力图数据源切换"
          className="flex items-center gap-4 font-mono text-xs"
        >
          <button
            type="button"
            onClick={() => {
              setMode("github");
              setHoverText("");
            }}
            className={`border-b pb-0.5 transition-colors cursor-pointer ${
              isGh
                ? "border-accent font-semibold text-foreground"
                : "border-transparent text-ink-muted hover:text-foreground"
            }`}
          >
            GitHub 贡献
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("writing");
              setHoverText("");
            }}
            className={`border-b pb-0.5 transition-colors cursor-pointer ${
              !isGh
                ? "border-accent font-semibold text-foreground"
                : "border-transparent text-ink-muted hover:text-foreground"
            }`}
          >
            博客写作足迹
          </button>
        </div>
      </div>

      {/* 52 周 × 7 天 SVG 绿格子矩阵 */}
      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${Math.max(weeks.length, 52) * 13} 91`}
          role="img"
          aria-label={isGh ? "GitHub 贡献热力图" : "博客写作热力图"}
          className="block h-auto w-full min-w-[540px]"
        >
          {weeks.map((week, wIdx) =>
            week.days.map((day, dIdx) => {
              const tip = isGh
                ? `${day.date} · ${
                    day.count > 0 ? `${day.count} 次 GitHub 代码贡献` : "无提交"
                  }`
                : `${day.date} · ${
                    day.count > 0
                      ? `落笔 ${day.count} 次（约 ${(day.words ?? 0).toLocaleString("zh-CN")} 字）`
                      : "未落笔"
                  }`;
              return (
                <rect
                  key={day.date}
                  x={wIdx * 13}
                  y={dIdx * 13}
                  width={10}
                  height={10}
                  rx={2}
                  fill={LEVEL_VAR[day.level]}
                  onMouseEnter={() => setHoverText(tip)}
                  onFocus={() => setHoverText(tip)}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                >
                  <title>{tip}</title>
                </rect>
              );
            }),
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-muted">
        <span>
          {hoverText ||
            (isGh && !github.available
              ? "当前为本地离线模式，可点右上角「博客写作足迹」查看本地创作统计"
              : "鼠标移至上方绿格可查看当日具体记录")}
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
