"use client";

import { useEffect, useRef } from "react";
import { paintScene } from "./vertical/ambient-scene";

interface QiushuiBannerProps {
  /** 可选自定义静态横幅图（已转换好的访问路径）；留空时渲染与背景同源的秋水/星河画幅 */
  bannerUrl?: string;
  /** 画幅比例：默认 16/7（旧首页兼容），竖读扉页使用 21/9 */
  ratio?: "16/7" | "21/9";
  /** 是否显示底部比例与氛围说明条（默认显示；竖读扉页由外层统一排版） */
  showCaption?: boolean;
  /** 是否在离屏时跳过重绘（默认开启；静态画意本身零持续耗能） */
  pauseOffscreen?: boolean;
}

/**
 * 扉页宽银幕视觉画幅：
 * - 未设置自定义横幅图时，使用与全站背景同源的画意（./vertical/ambient-scene）
 *   绘制「昼 · 秋水共长天一色 / 夜 · 满船清梦压星河」，随明暗模式自动切换；
 * - 设置了静态横幅图时，展示高清横幅并在暗色模式自动应用 brightness(0.82)；
 * - 画意为一次性静态绘制，仅主题/尺寸/入屏时重绘；保留 ≤22px 轻微视差与 reduced-motion 静帧。
 */
export function QiushuiBanner({
  bannerUrl,
  ratio = "16/7",
  showCaption = true,
  pauseOffscreen = true,
}: QiushuiBannerProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 轻微视差滚动（幅度严格控制在 22px 以内）
  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) return;

    let ticking = false;
    const updateParallax = () => {
      ticking = false;
      const wrap = wrapRef.current;
      const inner = innerRef.current;
      if (!wrap || !inner) return;
      const rect = wrap.getBoundingClientRect();
      const progress =
        (rect.top - window.innerHeight * 0.4) / window.innerHeight;
      const shift = Math.max(-22, Math.min(22, progress * 24));
      inner.style.transform = `translateY(${shift.toFixed(1)}px) scale(1.06)`;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateParallax);
      }
    };

    updateParallax();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // 同源静态画意：仅挂载 / 昼夜 / 尺寸 / 入屏时重绘一次
  useEffect(() => {
    if (bannerUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDarkNow = () =>
      document.documentElement.classList.contains("dark") ||
      document.documentElement.getAttribute("data-theme") === "dark";

    const draw = () => {
      // 限制 DPR 上限至 1.25，降低高分屏像素填充负担
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = canvas.clientWidth || 900;
      const h = canvas.clientHeight || 380;
      if (w === 0 || h === 0) return;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      paintScene(ctx, w, h, isDarkNow());
    };

    let io: IntersectionObserver | null = null;
    if (pauseOffscreen && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) draw();
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    draw();

    const themeObserver = new MutationObserver(() => {
      draw();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    window.addEventListener("resize", draw);

    return () => {
      io?.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, [bannerUrl, pauseOffscreen]);

  const aspectClass =
    ratio === "21/9"
      ? "aspect-[16/9] sm:aspect-[21/9]"
      : "aspect-[16/9] sm:aspect-[16/7]";

  return (
    <div className={showCaption ? "space-y-2" : ""}>
      <div
        ref={wrapRef}
        className={`relative ${aspectClass} w-full overflow-hidden rounded-[3px] border border-border bg-surface`}
      >
        <div
          ref={innerRef}
          className="h-full w-full will-change-transform"
          style={{ transform: "scale(1.06)" }}
        >
          {bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={bannerUrl}
              alt="扉页横幅画幅"
              className="qs-banner-static block h-full w-full object-cover"
            />
          ) : (
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="秋水星河画幅，昼为秋水共长天、夜为满船清梦压星河，随昼夜切换"
              className="block h-full w-full"
            />
          )}
        </div>
      </div>

      {showCaption && (
        <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>
            {bannerUrl ? "扉页画幅" : "昼 · 秋水共长天 / 夜 · 满船清梦压星河"}
          </span>
          <span>{ratio === "21/9" ? "21 : 9" : "16 : 7"}</span>
        </div>
      )}
    </div>
  );
}