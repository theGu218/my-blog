/**
 * 《秋水记》背景画意唯一事实源（定稿 v1，2026-12-31 用户确认）：
 * - 昼「秋水共长天一色」：水天同族色羽化相接、远山如黛双层脊线、倒影入水、
 *   长横波光、一线落霞余温、帆影孤鹜、两角芦花；中央留白供文字。
 * - 夜「满船清梦压星河」：藏青斜贯羽化星河 + 水面镜像倒影（压暗拉宽、暗纹切断）、
 *   右岸远方灯火入水、孤舟银灰轮廓光与一盏暖灯；中央留暗供文字。
 * 供 AmbientBackdrop（全屏静态层）与 QiushuiBanner（扉页裁幅）共用，保证同源。
 * 画法为一次性静态绘制（零持续 CPU），粒子动效由各调用方自行叠加。
 */

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 羽化椭圆水彩晕染（无硬边） */
function wash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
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
}

function puff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rad: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  gr.addColorStop(0, `rgba(${r},${g},${b},${a})`);
  gr.addColorStop(0.48, `rgba(${r},${g},${b},${(a * 0.36).toFixed(3)})`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();
}

/** 夜间星河主轴（左下近水面 → 右上天空，微 S 形），粒子层亦用它聚拢星芒 */
export function milkyWaySpine(
  t: number,
  w: number,
  h: number,
): { x: number; y: number } {
  return {
    x: t * w,
    y: h * (0.72 - t * 0.64) + Math.sin(t * Math.PI * 1.3) * h * 0.045,
  };
}

/** 昼 · 秋水共长天一色 */
export function paintDayScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const rand = mulberry32(202609);
  const horizon = h * 0.62;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#E2E6E4");
  sky.addColorStop(0.5, "#ECE8DC");
  sky.addColorStop(0.85, "#F4E8D4");
  sky.addColorStop(1, "#F7EBD8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 2);

  const water = ctx.createLinearGradient(0, horizon, 0, h);
  water.addColorStop(0, "#EFE4D1");
  water.addColorStop(0.45, "#E4DDCC");
  water.addColorStop(1, "#D7D3C6");
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, w, h - horizon);

  // 地平线羽化融合带（水天不必分明）
  wash(ctx, w * 0.5, horizon, w * 0.78, h * 0.05, 247, 235, 216, 0.5);

  // 一线极淡落霞余温（右侧，克制）
  wash(ctx, w * 0.74, horizon - h * 0.02, w * 0.22, h * 0.1, 250, 206, 160, 0.2);
  wash(ctx, w * 0.74, horizon - h * 0.01, w * 0.1, h * 0.05, 255, 228, 190, 0.22);

  // 远山如黛：羽化底 + 稍清晰脊线双层，左右两簇、中央留空
  const range = (
    x0: number,
    x1: number,
    peak: number,
    alpha: number,
    blur: number,
    sharp: boolean,
  ) => {
    ctx.save();
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = `rgba(116,112,124,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(x0, horizon + 2);
    const span = x1 - x0;
    for (let x = x0; x <= x1; x += 6) {
      const t = (x - x0) / span;
      const ridge = sharp
        ? Math.pow(Math.sin(t * Math.PI), 0.7)
        : 0.35 + 0.65 * Math.sin(t * Math.PI);
      const y =
        horizon - peak * ridge * (0.7 + 0.3 * Math.sin(t * 9.7 + x0));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(x1, horizon + 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  range(-20, w * 0.34, h * 0.075, 0.18, 5, false);
  range(-20, w * 0.26, h * 0.052, 0.26, 1.6, true);
  range(w * 0.8, w + 20, h * 0.05, 0.15, 5, false);
  range(w * 0.84, w + 20, h * 0.034, 0.2, 1.6, true);

  // 远山入水倒影（更淡更糊）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon, w, h - horizon);
  ctx.clip();
  ctx.translate(0, horizon * 2);
  ctx.scale(1, -1);
  ctx.globalAlpha = 0.45;
  range(-20, w * 0.34, h * 0.075, 0.2, 4, false);
  range(w * 0.8, w + 20, h * 0.05, 0.16, 4, false);
  ctx.restore();

  // 水面长横细纹：暖白与冷灰交错，越近越疏
  for (let i = 0; i < 96; i++) {
    const t = rand();
    const y = horizon + 5 + Math.pow(t, 1.55) * (h - horizon - 10);
    const x = rand() * w;
    const len = 26 + rand() * (60 + t * 130);
    const a = (0.07 + rand() * 0.09) * (1 - t * 0.4);
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(196,202,204,${a.toFixed(3)})`
        : `rgba(255,249,238,${a.toFixed(3)})`;
    ctx.fillRect(x - len / 2, y, len, 0.8 + t * 1.2);
  }
  // 余温在水面的碎光
  for (let i = 0; i < 26; i++) {
    const t = rand();
    const y = horizon + 6 + t * t * (h - horizon) * 0.7;
    const x = w * 0.74 + (rand() - 0.5) * (70 + t * 220);
    ctx.fillStyle = `rgba(255,240,214,${(0.26 * (1 - t * 0.6)).toFixed(3)})`;
    ctx.fillRect(x - 14, y, 28 + rand() * 30, 0.9);
  }

  // 一点帆影（远水左侧，极小）
  const bx = w * 0.3;
  const by = horizon + h * 0.045;
  ctx.fillStyle = "rgba(70,64,58,0.34)";
  ctx.beginPath();
  ctx.moveTo(bx - 8, by);
  ctx.quadraticCurveTo(bx, by + 3.4, bx + 8, by);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(88,80,72,0.28)";
  ctx.beginPath();
  ctx.moveTo(bx + 1, by - 1);
  ctx.lineTo(bx + 1, by - 12);
  ctx.lineTo(bx + 7, by - 2);
  ctx.closePath();
  ctx.fill();

  // 孤鹜三两（右上天空，笔意两点）
  const bird = (x: number, y: number, s: number) => {
    ctx.strokeStyle = "rgba(64,58,52,0.4)";
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.62, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.62, x + s, y);
    ctx.stroke();
  };
  bird(w * 0.6, h * 0.16, 6);
  bird(w * 0.645, h * 0.135, 4.6);
  bird(w * 0.575, h * 0.12, 3.8);

  // 芦花几笔（左下 / 右下角落，不扰中央）
  const reeds = (
    x0: number,
    n: number,
    lean: number,
    hMin: number,
    hMax: number,
  ) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (7 + rand() * 6);
      const rh = h * (hMin + rand() * (hMax - hMin));
      const tipX = x + lean * (10 + rand() * 16);
      const tipY = h + 4 - rh;
      ctx.strokeStyle = `rgba(74,66,58,${(0.26 + rand() * 0.16).toFixed(2)})`;
      ctx.lineWidth = 1.15;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, h + 4);
      ctx.quadraticCurveTo(x + lean * 3, h + 4 - rh * 0.55, tipX, tipY);
      ctx.stroke();
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(lean * 0.22);
      ctx.fillStyle = `rgba(216,202,184,${(0.4 + rand() * 0.2).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, -6, 2.4, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  reeds(26, 6, 1, 0.13, 0.2);
  reeds(w - 84, 4, -1, 0.1, 0.16);
}

/** 夜 · 满船清梦压星河 */
export function paintNightScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const rand = mulberry32(202612);
  const horizon = h * 0.78;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#05080F");
  sky.addColorStop(0.55, "#0A1122");
  sky.addColorStop(1, "#0E1728");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 2);

  // 水面提亮半档，让舟影可读
  const water = ctx.createLinearGradient(0, horizon, 0, h);
  water.addColorStop(0, "#0A1220");
  water.addColorStop(1, "#060B14");
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, w, h - horizon);

  // 星河羽化光带（记录光斑供倒影复用）
  const puffs: {
    cx: number;
    cy: number;
    rad: number;
    r: number;
    g: number;
    b: number;
    a: number;
  }[] = [];
  const addPuff = (
    cx: number,
    cy: number,
    rad: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ) => {
    puffs.push({ cx, cy, rad, r, g, b, a });
    puff(ctx, cx, cy, rad, r, g, b, a);
  };
  for (let i = 0; i < 52; i++) {
    const t = i / 51;
    const p = milkyWaySpine(t, w, h);
    const cx = p.x + (rand() - 0.5) * 70;
    const cy = p.y + (rand() - 0.5) * 60;
    const rad = 110 + rand() * 145;
    if (i % 3 === 0) addPuff(cx, cy, rad, 142, 128, 212, 0.068);
    else addPuff(cx, cy, rad, 98, 142, 224, 0.075);
  }
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    const p = milkyWaySpine(t, w, h);
    const cx = p.x + (rand() - 0.5) * 40;
    const cy = p.y + (rand() - 0.5) * 30;
    const rad = 52 + rand() * 72;
    const warm = t > 0.25 && t < 0.72 && i % 2 === 0;
    if (warm) addPuff(cx, cy, rad, 248, 226, 190, 0.072);
    else addPuff(cx, cy, rad, 204, 224, 255, 0.082);
  }
  for (let i = 0; i < 22; i++) {
    const t = 0.14 + (i / 21) * 0.74;
    const p = milkyWaySpine(t, w, h);
    addPuff(
      p.x + (rand() - 0.5) * 26,
      p.y + (rand() - 0.5) * 18,
      24 + rand() * 32,
      6,
      9,
      18,
      0.2,
    );
  }

  // 静态星尘（76% 聚拢银河主轴），记录亮星供倒影
  const stars: { x: number; y: number; a: number; tint: string }[] = [];
  const total = 640;
  const bandCount = Math.floor(total * 0.76);
  for (let i = 0; i < total; i++) {
    const inBand = i < bandCount;
    let sx: number;
    let sy: number;
    if (inBand) {
      const t = rand();
      const g = (rand() + rand() + rand() - 1.5) * 0.72;
      const spread = Math.min(w, h) * 0.2;
      const p = milkyWaySpine(t, w, h);
      sx = p.x + g * spread * 0.55;
      sy = p.y + g * spread;
    } else {
      sx = rand() * w;
      sy = rand() * horizon;
    }
    const sr = 0.35 + rand() * (inBand ? 0.95 : 0.85);
    const a = 0.18 + rand() * 0.65;
    const tint =
      i % 7 === 0 ? "255,238,200" : i % 3 === 0 ? "190,218,255" : "255,255,255";
    ctx.fillStyle = `rgba(${tint},${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    if (inBand && sr > 0.8) stars.push({ x: sx, y: sy, a, tint });
  }

  // 远岸细线与一盏远方灯火（右侧近岸）
  ctx.save();
  ctx.filter = "blur(2px)";
  ctx.fillStyle = "rgba(4,6,12,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, horizon + 1);
  for (let x = 0; x <= w; x += 36) {
    ctx.lineTo(
      x,
      horizon -
        1.5 -
        Math.abs(Math.sin(x * 0.006) * 3 + Math.cos(x * 0.017) * 1.6),
    );
  }
  ctx.lineTo(w, horizon + 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  puff(ctx, w * 0.86, horizon - 5, 130, 240, 190, 120, 0.06);
  puff(ctx, w * 0.86, horizon - 5, 42, 250, 214, 150, 0.08);

  // 水映星河：镜像光斑压暗拉宽
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon, w, h - horizon);
  ctx.clip();
  ctx.translate(0, horizon * 2);
  ctx.scale(1, -1);
  for (const p of puffs) {
    if (p.cy > horizon) continue;
    puff(ctx, p.cx, p.cy, p.rad * 1.14, p.r, p.g, p.b, p.a * 0.38);
  }
  ctx.restore();
  // 倒影星尘：短横微光，似水波碎星
  for (const s of stars) {
    if (s.y > horizon) continue;
    const ry = horizon + (horizon - s.y) * 0.92;
    if (ry > h - 3) continue;
    const j = (rand() - 0.5) * 6;
    ctx.fillStyle = `rgba(${s.tint},${(s.a * 0.34).toFixed(2)})`;
    ctx.fillRect(s.x + j - 1.4, ry, 2.8 + rand() * 2.4, 0.7);
  }
  // 水面暗纹切断倒影 + 银鳞微光
  for (let i = 0; i < 46; i++) {
    const t = rand();
    const y = horizon + 3 + t * (h - horizon - 5);
    const x = rand() * w;
    const len = 30 + rand() * 130;
    ctx.fillStyle = `rgba(3,5,10,${(0.16 + rand() * 0.2).toFixed(2)})`;
    ctx.fillRect(x - len / 2, y, len, 0.9 + t);
  }
  for (let i = 0; i < 26; i++) {
    const t = rand();
    const y = horizon + 4 + t * (h - horizon - 6);
    const x = rand() * w;
    ctx.fillStyle = `rgba(170,200,240,${(0.06 + rand() * 0.07).toFixed(3)})`;
    ctx.fillRect(x - 12, y, 24 + rand() * 26, 0.7);
  }
  // 灯火入水的一缕暖光
  wash(
    ctx,
    w * 0.86,
    horizon + (h - horizon) * 0.4,
    60,
    (h - horizon) * 0.42,
    240,
    200,
    130,
    0.07,
  );

  // 孤舟与一盏暖灯（压星河之处），银灰轮廓光让剪影可读
  const bx = w * 0.6;
  const by = horizon + (h - horizon) * 0.44;
  ctx.fillStyle = "#04060B";
  ctx.beginPath();
  ctx.moveTo(bx - 15, by);
  ctx.quadraticCurveTo(bx, by + 5.5, bx + 15, by);
  ctx.lineTo(bx + 11, by - 1.6);
  ctx.quadraticCurveTo(bx, by + 2.2, bx - 11, by - 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(190,210,240,0.2)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(bx - 14, by - 0.4);
  ctx.quadraticCurveTo(bx, by + 4.6, bx + 14, by - 0.4);
  ctx.stroke();
  ctx.fillStyle = "#04060B";
  ctx.beginPath();
  ctx.moveTo(bx - 6, by - 1.4);
  ctx.quadraticCurveTo(bx, by - 7.5, bx + 6, by - 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(190,210,240,0.14)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(bx - 6, by - 1.4);
  ctx.quadraticCurveTo(bx, by - 7.5, bx + 6, by - 1.4);
  ctx.stroke();
  puff(ctx, bx + 9, by - 4, 9, 250, 214, 150, 0.34);
  ctx.fillStyle = "rgba(255,232,180,0.9)";
  ctx.beginPath();
  ctx.arc(bx + 9, by - 4, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(250,214,150,0.22)";
  ctx.fillRect(bx + 8.2, by + 4, 1.6, 7);
  ctx.fillStyle = "rgba(250,214,150,0.12)";
  ctx.fillRect(bx + 8.6, by + 12, 1.2, 5);

  // 水天交接羽化
  wash(ctx, w * 0.5, horizon, w * 0.7, 11, 150, 182, 232, 0.09);
}

/** 按当前主题绘制整幅画意（调用方负责画布尺寸与 DPR） */
export function paintScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dark: boolean,
): void {
  if (dark) paintNightScene(ctx, w, h);
  else paintDayScene(ctx, w, h);
}