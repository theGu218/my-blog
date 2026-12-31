"use client";

import { useEffect, useRef } from "react";
import { milkyWaySpine, paintScene } from "./ambient-scene";

/**
 * 视觉调参集中配置（后续如想微调日间落霞暖度、星河明暗或梅花花瓣色调，改这里即可）
 */
const AMBIENT_CONFIG = {
  /** 日间飘落梅花花瓣数量 */
  petalCount: 22,
  /** 夜间动态呼吸闪烁繁星数量 */
  twinkleStarCount: 72,
  /** 夜间暖金/银蓝星光萤火数量 */
  fireflyCount: 20,
  /** 动画帧最小间隔（ms，约 30fps，丝滑且省电） */
  frameIntervalMs: 33,
  /** 画布 DPR 上限（防止 2x/3x 高分屏过度填充像素导致卡顿） */
  maxDpr: 1.25,
  /** 朱砂落梅花瓣配色（呼应「秋水」朱砂印章，深浅红梅与宫粉交错） */
  plumPetals: [
    { fill: "rgba(198, 78, 72, 0.68)", stroke: "rgba(162, 48, 42, 0.38)" },
    { fill: "rgba(226, 128, 122, 0.64)", stroke: "rgba(186, 82, 76, 0.32)" },
    { fill: "rgba(245, 192, 188, 0.72)", stroke: "rgba(208, 126, 122, 0.30)" },
  ],
} as const;

interface PetalParticle {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  swayPhase: number;
  swayAmp: number;
  flipPhase: number;
  fill: string;
  stroke: string;
}

interface TwinkleStar {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  sparkle: boolean;
  rgb: string;
}

interface FireflyParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  pulseSpeed: number;
  color: readonly [number, number, number];
}

function isDarkThemeActive(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

/**
 * 绘制静态底层画意（仅在挂载、昼夜切换或窗口尺寸变化时绘一次，零持续 CPU 占用）。
 * 画意唯一事实源见 ./ambient-scene：昼「秋水共长天一色」/ 夜「满船清梦压星河」。
 */
function paintStaticBackdrop(canvas: HTMLCanvasElement, dark: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, AMBIENT_CONFIG.maxDpr);
  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 800;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  paintScene(ctx, w, h, dark);
}

interface AmbientBackdropProps {
  /** 是否静默暂停前景飘落/闪烁动效（静态水彩背景与星河始终保留） */
  muted: boolean;
}

function createGlowSprite(
  rgb: readonly [number, number, number],
): HTMLCanvasElement {
  const size = 36;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const c = off.getContext("2d");
  if (!c) return off;
  const half = size / 2;
  const [r, g, b] = rgb;
  const grad = c.createRadialGradient(half, half, 0.5, half, half, half);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.92)`);
  grad.addColorStop(0.3, `rgba(${r},${g},${b},0.32)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  c.fillStyle = grad;
  c.beginPath();
  c.arc(half, half, half, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "rgba(255,253,246,0.95)";
  c.beginPath();
  c.arc(half, half, 2.2, 0, Math.PI * 2);
  c.fill();
  return off;
}

/**
 * 《秋水记》双层轻量氛围画布：
 * - 静态底层：日间秋水共长天 ↔ 夜间满船清梦压星河（仅主题/尺寸变化时绘一次，零持续耗能）；
 * - 动态前景：日间飘落梅花花瓣 ↔ 夜间闪烁星芒与暖金/银蓝星光萤火（限频 30fps，隐藏标签页自动暂停，遵守 prefers-reduced-motion）。
 */
export function AmbientBackdrop({ muted }: AmbientBackdropProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const inscriptionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!bgCanvas || !fxCanvas) return;
    const fctx = fxCanvas.getContext("2d");
    if (!fctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let dark = isDarkThemeActive();
    let rafId: number | null = null;
    let lastTick = 0;
    let petals: PetalParticle[] = [];
    let twinkleStars: TwinkleStar[] = [];
    let fireflies: FireflyParticle[] = [];
    const mouse = { x: -999, y: -999 };
    // 预渲染暖金与银蓝萤火光晕贴图，避免每帧重复创建 20 个 RadialGradient
    const goldFireflySprite = createGlowSprite([250, 226, 156]);
    const blueFireflySprite = createGlowSprite([182, 214, 252]);

    const updateInscription = () => {
      if (!inscriptionRef.current) return;
      inscriptionRef.current.textContent = dark ? "秋水揽星河" : "秋水共长天";
    };

    const syncFxCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, AMBIENT_CONFIG.maxDpr);
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 800;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (fxCanvas.width !== targetW || fxCanvas.height !== targetH) {
        fxCanvas.width = targetW;
        fxCanvas.height = targetH;
      }
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const initParticles = () => {
      const { w, h } = syncFxCanvasSize();
      petals = [];
      twinkleStars = [];
      fireflies = [];

      if (!dark) {
        const colors = AMBIENT_CONFIG.plumPetals;
        for (let i = 0; i < AMBIENT_CONFIG.petalCount; i++) {
          const c = colors[i % colors.length];
          petals.push({
            x: Math.random() * w,
            y: Math.random() * h,
            size: 4.6 + Math.random() * 4.4,
            vx: -0.3 - Math.random() * 0.4,
            vy: 0.36 + Math.random() * 0.48,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.024,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: 0.42 + Math.random() * 0.62,
            flipPhase: Math.random() * Math.PI * 2,
            fill: c.fill,
            stroke: c.stroke,
          });
        }
      } else {
        for (let i = 0; i < AMBIENT_CONFIG.twinkleStarCount; i++) {
          const inBand = i < Math.floor(AMBIENT_CONFIG.twinkleStarCount * 0.72);
          let sx: number;
          let sy: number;
          if (inBand) {
            const t = Math.random();
            const g = (Math.random() + Math.random() - 1) * 0.9;
            const spread = Math.min(w, h) * 0.2;
            const p = milkyWaySpine(t, w, h);
            sx = p.x + g * spread * 0.55;
            sy = p.y + g * spread;
          } else {
            sx = Math.random() * w;
            sy = Math.random() * h * 0.75;
          }
          const isWarm = i % 5 === 0;
          const isBlue = i % 3 === 0;
          const isBright = i < 16;
          twinkleStars.push({
            x: sx,
            y: sy,
            r: isBright ? 1.05 + Math.random() * 0.85 : 0.6 + Math.random() * 0.8,
            phase: Math.random() * Math.PI * 2,
            speed: 0.018 + Math.random() * 0.04,
            sparkle: isBright,
            rgb: isWarm
              ? "255,241,208"
              : isBlue
                ? "194,220,255"
                : "255,255,255",
          });
        }

        for (let i = 0; i < AMBIENT_CONFIG.fireflyCount; i++) {
          const isGold = i % 3 !== 0;
          fireflies.push({
            x: Math.random() * w,
            y: h * (0.5 + Math.random() * 0.5),
            r: 1.0 + Math.random() * 1.35,
            vx: (Math.random() - 0.5) * 0.26,
            vy: -0.14 - Math.random() * 0.22,
            phase: Math.random() * Math.PI * 2,
            pulseSpeed: 0.02 + Math.random() * 0.025,
            color: isGold ? [250, 226, 156] : [182, 214, 252],
          });
        }
      }
    };

    const drawPlumPetal = (pt: PetalParticle) => {
      fctx.save();
      fctx.translate(pt.x, pt.y);
      fctx.rotate(pt.rot);
      const scaleY = 0.42 + 0.58 * Math.abs(Math.cos(pt.flipPhase));
      fctx.scale(1, scaleY);
      fctx.beginPath();
      const s = pt.size;
      fctx.moveTo(0, s * 0.92);
      fctx.bezierCurveTo(s * 0.95, s * 0.52, s * 1.08, -s * 0.58, 0, -s * 0.92);
      fctx.bezierCurveTo(-s * 1.08, -s * 0.58, -s * 0.95, s * 0.52, 0, s * 0.92);
      fctx.closePath();
      fctx.fillStyle = pt.fill;
      fctx.fill();
      fctx.strokeStyle = pt.stroke;
      fctx.lineWidth = 0.65;
      fctx.stroke();
      fctx.restore();
    };

    const drawFirefly = (pt: FireflyParticle) => {
      const pulse = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(pt.phase));
      const sprite = pt.color[0] > 220 ? goldFireflySprite : blueFireflySprite;
      const drawSize = pt.r * 11;
      fctx.globalAlpha = pulse;
      fctx.drawImage(
        sprite,
        pt.x - drawSize / 2,
        pt.y - drawSize / 2,
        drawSize,
        drawSize,
      );
      fctx.globalAlpha = 1;
    };

    const renderFxStep = (ts: number) => {
      rafId = requestAnimationFrame(renderFxStep);
      if (document.hidden || ts - lastTick < AMBIENT_CONFIG.frameIntervalMs) {
        return;
      }
      lastTick = ts;

      const { w, h } = syncFxCanvasSize();
      fctx.clearRect(0, 0, w, h);

      if (!dark) {
        for (const pt of petals) {
          const dx = pt.x - mouse.x;
          const dy = pt.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < 85) {
            pt.x += (dx / dist) * 0.85;
            pt.y += (dy / dist) * 0.85;
          }

          pt.swayPhase += 0.024;
          pt.flipPhase += 0.028;
          pt.rot += pt.vrot;
          pt.x += pt.vx + Math.sin(pt.swayPhase) * pt.swayAmp;
          pt.y += pt.vy;

          if (pt.y > h + 16) {
            pt.y = -14;
            pt.x = Math.random() * (w + 120);
          }
          if (pt.x < -20) {
            pt.x = w + 16;
          }
          drawPlumPetal(pt);
        }
      } else {
        for (const st of twinkleStars) {
          st.phase += st.speed;
          const a = 0.24 + 0.76 * (0.5 + 0.5 * Math.sin(st.phase));
          fctx.fillStyle = `rgba(${st.rgb},${a.toFixed(2)})`;
          fctx.beginPath();
          fctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          fctx.fill();
          if (st.sparkle && a > 0.62) {
            const sp = 4.6 + st.r * 3;
            fctx.strokeStyle = `rgba(${st.rgb},${(a * 0.56).toFixed(2)})`;
            fctx.lineWidth = 0.65;
            fctx.beginPath();
            fctx.moveTo(st.x - sp, st.y);
            fctx.lineTo(st.x + sp, st.y);
            fctx.moveTo(st.x, st.y - sp);
            fctx.lineTo(st.x, st.y + sp);
            fctx.stroke();
          }
        }

        for (const pt of fireflies) {
          const dx = pt.x - mouse.x;
          const dy = pt.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < 85) {
            pt.x += (dx / dist) * 0.85;
            pt.y += (dy / dist) * 0.85;
          }

          pt.phase += pt.pulseSpeed;
          pt.x += pt.vx + Math.sin(pt.phase * 0.7) * 0.22;
          pt.y += pt.vy;

          if (pt.y < h * 0.3) {
            pt.y = h + 18;
            pt.x = Math.random() * w;
          }
          if (pt.x < -20) pt.x = w + 18;
          if (pt.x > w + 20) pt.x = -18;
          drawFirefly(pt);
        }
      }
    };

    const startFx = () => {
      if (muted || reducedMotion || document.hidden || rafId !== null) return;
      lastTick = 0;
      rafId = requestAnimationFrame(renderFxStep);
    };

    const stopFx = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const clearFx = () => {
      const { w, h } = syncFxCanvasSize();
      fctx.clearRect(0, 0, w, h);
    };

    // 首次绘制静态底层画布
    paintStaticBackdrop(bgCanvas, dark);
    updateInscription();

    if (muted || reducedMotion) {
      clearFx();
    } else {
      initParticles();
      startFx();
    }

    // 监听明暗主题切换（点印章时实时切换秋水 ↔ 星河）
    const themeObserver = new MutationObserver(() => {
      const nextDark = isDarkThemeActive();
      if (nextDark === dark) return;
      dark = nextDark;
      paintStaticBackdrop(bgCanvas, dark);
      updateInscription();
      if (!muted && !reducedMotion) {
        initParticles();
      } else {
        clearFx();
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    let resizeTimer: number | null = null;
    const onResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        paintStaticBackdrop(bgCanvas, dark);
        if (!muted && !reducedMotion) {
          initParticles();
        } else {
          clearFx();
        }
      }, 150);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopFx();
      } else {
        startFx();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onMouseLeave = () => {
      mouse.x = -999;
      mouse.y = -999;
    };

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (!muted && !reducedMotion) {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
      document.addEventListener("mouseleave", onMouseLeave);
    }

    return () => {
      stopFx();
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      themeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [muted]);

  return (
    <>
      <canvas
        ref={bgCanvasRef}
        aria-hidden="true"
        className="qs-v-ambient-bg"
      />
      <div
        ref={inscriptionRef}
        aria-hidden="true"
        className="qs-v-ambient-inscription"
      >
        秋水共长天
      </div>
      <canvas
        ref={fxCanvasRef}
        aria-hidden="true"
        className="qs-v-ambient-fx"
      />
    </>
  );
}