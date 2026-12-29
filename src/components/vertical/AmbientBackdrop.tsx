"use client";

import { useEffect, useRef } from "react";

/**
 * 视觉调参集中配置（后续如想微调日间落霞暖度、星河明暗或梅花花瓣色调，改这里即可）
 */
const AMBIENT_CONFIG = {
  /** 日间飘落梅花花瓣数量 */
  petalCount: 22,
  /** 夜间底层星河静态细腻微星总数（约 76% 集中在斜贯星河光带） */
  staticStarCount: 640,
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

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isDarkThemeActive(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

/** 优雅斜贯星河脊线函数（左下 → 右上微呈 S 形弧线） */
function milkyWaySpineY(t: number, h: number): number {
  return h * (0.94 - t * 0.9) + Math.sin(t * Math.PI * 1.35) * h * 0.055;
}

/**
 * 绘制底层静态水彩写意背景（仅在挂载、昼夜切换或窗口尺寸变化时重绘一次，零持续 CPU 占用）：
 * - 日间：参考落霞秋水色调的羽化水彩云霞、柔和阳光、远岸细影与开阔秋水日光波纹；
 * - 夜间：深蓝藏青夜空 + 羽化无硬边的斜贯星河（多层星云 + 尘埃暗带 + 640 颗静态星尘）。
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

  if (!dark) {
    const rand = mulberry32(202609);
    const horizonY = h * 0.54;
    const sunX = w * 0.8;
    const sunY = horizonY - h * 0.08;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0.0, "#D4D9E6");
    skyGrad.addColorStop(0.22, "#E9D6D5");
    skyGrad.addColorStop(0.44, "#F7DFC7");
    skyGrad.addColorStop(0.54, "#FCE9CD");
    skyGrad.addColorStop(0.56, "#F5DEC9");
    skyGrad.addColorStop(0.76, "#E4D2D2");
    skyGrad.addColorStop(1.0, "#CCD4DF");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    const paintCloudWash = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      r: number,
      g: number,
      b: number,
      a: number,
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(${r},${g},${b},${a})`);
      gr.addColorStop(0.55, `rgba(${r},${g},${b},${(a * 0.42).toFixed(3)})`);
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    for (let i = 0; i < 36; i++) {
      const cx = rand() * w;
      const cy = h * (0.04 + rand() * 0.4);
      const rx = 110 + rand() * 240;
      const ry = 28 + rand() * 68;
      const warm = rand();
      if (warm < 0.45) {
        paintCloudWash(cx, cy, rx, ry, 248, 178, 152, 0.2 + rand() * 0.14);
      } else if (warm < 0.78) {
        paintCloudWash(cx, cy, rx, ry, 255, 212, 162, 0.18 + rand() * 0.14);
      } else {
        paintCloudWash(cx, cy, rx, ry, 218, 176, 198, 0.16 + rand() * 0.12);
      }
    }

    // 柔和阳光晕染（自然融进云霞，不生硬）
    paintCloudWash(sunX, sunY, w * 0.34, h * 0.32, 255, 224, 164, 0.5);
    paintCloudWash(sunX, sunY, w * 0.16, h * 0.16, 255, 244, 214, 0.62);
    paintCloudWash(sunX, sunY, w * 0.06, h * 0.06, 255, 253, 244, 0.82);

    // 极开阔远岸细影
    ctx.fillStyle = "rgba(132, 122, 134, 0.18)";
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 4);
    for (let x = 0; x <= w; x += 40) {
      const hill = Math.sin(x * 0.0055) * 4 + Math.cos(x * 0.013) * 2.5;
      ctx.lineTo(x, horizonY - 2 - Math.abs(hill));
    }
    ctx.lineTo(w, horizonY + 4);
    ctx.closePath();
    ctx.fill();

    // 秋水倒影云光与细碎日光水纹
    paintCloudWash(sunX, horizonY + h * 0.15, w * 0.28, h * 0.2, 255, 212, 152, 0.4);
    paintCloudWash(w * 0.22, horizonY + h * 0.22, w * 0.32, h * 0.2, 244, 178, 162, 0.25);
    paintCloudWash(w * 0.84, horizonY + h * 0.34, w * 0.24, h * 0.14, 248, 184, 146, 0.22);

    for (let i = 0; i < 80; i++) {
      const t = rand();
      const ry = horizonY + 6 + t * t * (h - horizonY - 12);
      const nearSun = i < 40;
      const rx = nearSun
        ? sunX + (rand() - 0.5) * (90 + t * 260)
        : rand() * w;
      const rw = (nearSun ? 24 : 36) + rand() * (55 + t * 90);
      const alpha = (nearSun ? 0.36 : 0.15) * (1 - t * 0.45);
      ctx.fillStyle = nearSun
        ? `rgba(255, 246, 224, ${alpha.toFixed(3)})`
        : `rgba(255, 232, 216, ${alpha.toFixed(3)})`;
      ctx.fillRect(rx - rw / 2, ry, rw, 0.9 + t * 1.1);
    }
    return;
  }

  // 夜间：深邃星夜 + 羽化无硬边斜贯星河
  const rand = mulberry32(202612);

  const nightGrad = ctx.createLinearGradient(0, 0, w, h);
  nightGrad.addColorStop(0.0, "#060A15");
  nightGrad.addColorStop(0.45, "#0B1224");
  nightGrad.addColorStop(0.85, "#091020");
  nightGrad.addColorStop(1.0, "#060A13");
  ctx.fillStyle = nightGrad;
  ctx.fillRect(0, 0, w, h);

  const puff = (
    cx: number,
    cy: number,
    r: number,
    cr: number,
    cg: number,
    cb: number,
    a: number,
  ) => {
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    gr.addColorStop(0.48, `rgba(${cr},${cg},${cb},${(a * 0.36).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // 外层蓝紫星云柔光带
  for (let i = 0; i < 52; i++) {
    const t = i / 51;
    const cx = t * w + (rand() - 0.5) * 70;
    const cy = milkyWaySpineY(t, h) + (rand() - 0.5) * 65;
    const rad = 110 + rand() * 145;
    if (i % 3 === 0) puff(cx, cy, rad, 142, 128, 212, 0.068);
    else puff(cx, cy, rad, 98, 142, 224, 0.075);
  }

  // 中层银白/暖金星河核心
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    const cx = t * w + (rand() - 0.5) * 40;
    const cy = milkyWaySpineY(t, h) + (rand() - 0.5) * 32;
    const rad = 52 + rand() * 72;
    const isWarmCore = t > 0.25 && t < 0.72 && i % 2 === 0;
    if (isWarmCore) puff(cx, cy, rad, 248, 226, 190, 0.072);
    else puff(cx, cy, rad, 204, 224, 255, 0.082);
  }

  // 银河中央微弱暗色尘埃带
  for (let i = 0; i < 22; i++) {
    const t = 0.14 + (i / 21) * 0.74;
    const cx = t * w + (rand() - 0.5) * 26;
    const cy = milkyWaySpineY(t, h) + (rand() - 0.5) * 18;
    puff(cx, cy, 24 + rand() * 32, 6, 9, 18, 0.2);
  }

  // 密布静态星河微星尘（高斯分布聚拢于银河主轴）
  const total = AMBIENT_CONFIG.staticStarCount;
  const bandCount = Math.floor(total * 0.76);
  for (let i = 0; i < total; i++) {
    const inBand = i < bandCount;
    let sx: number;
    let sy: number;
    if (inBand) {
      const t = rand();
      const gauss = (rand() + rand() + rand() - 1.5) * 0.72;
      const spread = Math.min(w, h) * 0.23;
      sx = t * w + gauss * spread * 0.55;
      sy = milkyWaySpineY(t, h) + gauss * spread;
    } else {
      sx = rand() * w;
      sy = rand() * h;
    }
    const sr = 0.35 + rand() * (inBand ? 0.95 : 0.85);
    const alpha = 0.18 + rand() * 0.65;
    const tint =
      i % 7 === 0 ? "255,238,200" : i % 3 === 0 ? "190,218,255" : "255,255,255";
    ctx.fillStyle = `rgba(${tint},${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 底部隐约暗夜秋水星光反光
  const waterY = h * 0.88;
  ctx.fillStyle = "rgba(150, 182, 232, 0.08)";
  ctx.fillRect(0, waterY, w, 1);
  puff(w * 0.18, h * 0.94, 180, 118, 158, 232, 0.1);
  puff(w * 0.82, h * 0.95, 160, 240, 214, 172, 0.07);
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
 * - 静态底层：日间落霞秋水 ↔ 夜间羽化斜贯星河（仅主题/尺寸变化时绘一次，零持续耗能）；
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
            const spread = Math.min(w, h) * 0.22;
            sx = t * w + g * spread * 0.55;
            sy = milkyWaySpineY(t, h) + g * spread;
          } else {
            sx = Math.random() * w;
            sy = Math.random() * h;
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
            y: Math.random() * h,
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

          if (pt.y < -20) {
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

    // 监听明暗主题切换（点印章时实时切换日落霞秋水 ↔ 夜间星河）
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
