"use client";

import { useEffect, useRef } from "react";

interface QiushuiBannerProps {
  /** 可选自定义静态横幅图（已转换好的访问路径）；留空时渲染原生动态水墨/秋水星河画幅 */
  bannerUrl?: string;
  /** 画幅比例：默认 16/7（旧首页兼容），竖读扉页使用 21/9 */
  ratio?: "16/7" | "21/9";
  /** 是否显示底部比例与氛围说明条（默认显示；竖读扉页由外层统一排版） */
  showCaption?: boolean;
  /** 是否在离屏时自动暂停 canvas 动画帧（默认开启，节能降耗） */
  pauseOffscreen?: boolean;
}

/**
 * 扉页宽银幕视觉画幅：
 * - 未设置自定义横幅图时，使用原生 <canvas> 绘制缓慢流动的「日间远山微澜 / 夜间星屑秋水」，随明暗模式自动切换；
 * - 设置了静态横幅图时，展示高清横幅并在暗色模式自动应用 brightness(0.82)；
 * - 支持离屏自动暂停 rAF 与 prefers-reduced-motion 静帧模式。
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

  // 原生 <canvas> 动态秋水星河画幅（支持离屏暂停）
  useEffect(() => {
    if (bannerUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const stars = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 73 + 19) % 100) / 100,
      y: ((i * 37 + 11) % 62) / 100,
      r: 0.6 + (i % 3) * 0.45,
      phase: i * 0.7,
    }));

    let rafId: number | null = null;
    let inView = true;
    let t = 0;
    let lastTs = 0;

    const isDarkNow = () =>
      document.documentElement.classList.contains("dark") ||
      document.documentElement.getAttribute("data-theme") === "dark";

    const drawFrame = () => {
      // 限制 DPR 上限至 1.25，显著降低高分屏每帧像素填充负担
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

      if (!isDarkNow()) {
        // 日间：宣纸远山微澜
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#EFECE4");
        bg.addColorStop(0.62, "#E7E2D6");
        bg.addColorStop(1, "#DED8CA");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = "rgba(168, 59, 46, 0.16)";
        ctx.beginPath();
        ctx.arc(w * 0.76, h * 0.3, Math.min(w, h) * 0.085, 0, Math.PI * 2);
        ctx.fill();

        const hills = [
          {
            y: 0.56,
            amp: 18,
            freq: 0.0042,
            speed: 0.16,
            col: "rgba(28, 27, 24, 0.08)",
          },
          {
            y: 0.64,
            amp: 14,
            freq: 0.0056,
            speed: 0.24,
            col: "rgba(28, 27, 24, 0.13)",
          },
          {
            y: 0.72,
            amp: 10,
            freq: 0.0068,
            speed: 0.32,
            col: "rgba(28, 27, 24, 0.19)",
          },
        ];
        for (const hl of hills) {
          ctx.fillStyle = hl.col;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 12) {
            const y =
              h * hl.y +
              Math.sin(x * hl.freq + t * hl.speed) * hl.amp +
              Math.cos(x * hl.freq * 0.45 - t * hl.speed * 0.5) *
                (hl.amp * 0.6);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        }

        ctx.strokeStyle = "rgba(28, 27, 24, 0.12)";
        ctx.lineWidth = 1;
        for (let r = 0; r < 6; r++) {
          const ry = h * (0.77 + r * 0.036);
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const y =
              ry + Math.sin(x * 0.015 + t * (0.5 + r * 0.08) + r) * 2.2;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else {
        // 夜间：星屑秋水
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#171715");
        bg.addColorStop(0.65, "#1C1B19");
        bg.addColorStop(1, "#141413");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const moon = ctx.createRadialGradient(
          w * 0.76,
          h * 0.28,
          4,
          w * 0.76,
          h * 0.28,
          h * 0.35,
        );
        moon.addColorStop(0, "rgba(232, 229, 221, 0.18)");
        moon.addColorStop(1, "rgba(232, 229, 221, 0)");
        ctx.fillStyle = moon;
        ctx.fillRect(0, 0, w, h);

        for (const s of stars) {
          const alpha =
            0.22 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.9 + s.phase));
          ctx.fillStyle = `rgba(232, 229, 221, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = "rgba(12, 12, 11, 0.72)";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 14) {
          const y = h * 0.68 + Math.sin(x * 0.0048 + t * 0.14) * 14;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        for (let r = 0; r < 6; r++) {
          const ry = h * (0.76 + r * 0.036);
          ctx.strokeStyle =
            r === 1
              ? "rgba(212, 101, 85, 0.24)"
              : "rgba(232, 229, 221, 0.11)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const y =
              ry + Math.sin(x * 0.014 - t * (0.45 + r * 0.07) + r) * 2.1;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
    };

    const tick = (ts: number) => {
      rafId = requestAnimationFrame(tick);
      // 限频约 26fps，画幅本身为慢速水墨波动，降低主线程与 GPU 压力
      if (document.hidden || ts - lastTs < 38) return;
      lastTs = ts;
      drawFrame();
      t += 0.024;
    };

    const start = () => {
      if (rafId === null && inView && !reduced && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else if (inView) {
        lastTs = 0;
        drawFrame();
        start();
      }
    };

    let io: IntersectionObserver | null = null;
    if (pauseOffscreen && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0]?.isIntersecting);
          if (inView) {
            drawFrame();
            start();
          } else {
            stop();
          }
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    drawFrame();
    start();

    const themeObserver = new MutationObserver(() => {
      drawFrame();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    const onResize = () => drawFrame();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stop();
      io?.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
              aria-label="秋水星河水墨画幅，随昼夜切换"
              className="block h-full w-full"
            />
          )}
        </div>
      </div>

      {showCaption && (
        <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>
            {bannerUrl ? "扉页画幅" : "日间远山微澜 · 夜间星屑秋水"}
          </span>
          <span>{ratio === "21/9" ? "21 : 9" : "16 : 7"}</span>
        </div>
      )}
    </div>
  );
}
