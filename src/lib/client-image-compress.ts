/**
 * 浏览器端无感图片智能压缩工具：
 * - 解决 Vercel Serverless 4.5MB 单次请求体硬上限，让站长可直接选择 5MB～20MB+ 手机原图上传；
 * - 保留小图与 GIF 动图原样；超过阈值的大图自动等比缩放到高清分辨率并转为高画质 WebP（不支持时自动回退 JPEG）；
 * - 逐步调优画质与尺寸，确保最终体积安全落在 3.5MB 以内，同时大幅提升访客加载速度。
 */

export interface ImageCompressOptions {
  /** 允许的最长边像素（默认 2048px，高清屏展示清晰且体积轻巧） */
  maxDimension?: number;
  /** 目标上传大小上限（字节，默认 3.5MB，安全低于后端 4MB 与 Vercel 4.5MB 上限） */
  maxBytes?: number;
  /** 超过该体积或尺寸才触发压缩（字节，默认 1.2MB，保留小截图原始像素锐度） */
  compressAboveBytes?: number;
  /** 初始压缩画质（默认 0.86） */
  initialQuality?: number;
}

export interface PreparedImageResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

const DEFAULT_MAX_DIMENSION = 2048;
const DEFAULT_MAX_BYTES = Math.floor(3.5 * 1024 * 1024);
const DEFAULT_COMPRESS_ABOVE_BYTES = Math.floor(1.2 * 1024 * 1024);
const HARD_SERVER_BYTES = Math.floor(3.9 * 1024 * 1024);

/**
 * 纯函数：按最长边上限计算等比缩放后的目标宽高（绝不放大原图）。
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number; resized: boolean } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(1, width), height: Math.max(1, height), resized: false };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height), resized: false };
  }
  const ratio = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    resized: true,
  };
}

/**
 * 纯函数：根据编码后的 MIME 类型替换文件名后缀，确保与后端扩展名白名单一致。
 */
export function rewriteImageFileName(fileName: string, mimeType: string): string {
  const ext =
    mimeType === "image/webp"
      ? ".webp"
      : mimeType === "image/jpeg"
        ? ".jpg"
        : mimeType === "image/png"
          ? ".png"
          : ".webp";
  const cleaned = (fileName || "image").trim() || "image";
  const base = cleaned.replace(/\.[^./\\]+$/, "") || "image";
  return `${base}${ext}`;
}

/**
 * 纯函数：将字节数格式化为易读中文体积（如 640 KB、8.4 MB）。
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isGifFile(file: Pick<File, "type" | "name">): boolean {
  return (
    file.type.toLowerCase() === "image/gif" ||
    /\.gif$/i.test(file.name || "")
  );
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function loadImageSource(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // 回退到 <img> 解码
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("无法解码该图片，请确认文件未损坏或换用 JPG / PNG / WebP 格式。"));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function encodeCanvasPreferWebp(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{ blob: Blob; mimeType: string } | null> {
  const webp = await canvasToBlob(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") {
    return { blob: webp, mimeType: "image/webp" };
  }
  const jpeg = await canvasToBlob(canvas, "image/jpeg", quality);
  if (jpeg) {
    return { blob: jpeg, mimeType: "image/jpeg" };
  }
  return null;
}

/**
 * 浏览器端上传前预处理：
 * - GIF 动图 ≤ 3.9MB 保持原样，> 3.9MB 友好提示避免丢帧；
 * - 普通图片若体积较小（≤ compressAboveBytes）且不超尺寸，直接原图上传；
 * - 大图或高分辨率照片自动在本地压缩为高清 WebP（必要时逐档调优质量与尺寸），安全压到 maxBytes 以内。
 */
export async function prepareImageForUpload(
  file: File,
  options?: ImageCompressOptions,
): Promise<PreparedImageResult> {
  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const compressAboveBytes =
    options?.compressAboveBytes ?? DEFAULT_COMPRESS_ABOVE_BYTES;
  const initialQuality = options?.initialQuality ?? 0.86;

  // GIF 动图不走 Canvas，防止丢帧变静态图
  if (isGifFile(file)) {
    if (file.size > HARD_SERVER_BYTES) {
      throw new Error(
        `GIF 动图体积为 ${formatFileSize(file.size)}，超过 4MB 上限且压缩会丢失动画，请先适当裁剪动图后再上传。`,
      );
    }
    return {
      file,
      compressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  // 非浏览器环境或 Canvas 不可用时直接透传
  if (typeof document === "undefined") {
    return {
      file,
      compressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  const source = await loadImageSource(file);
  try {
    const firstDim = computeScaledDimensions(
      source.width,
      source.height,
      maxDimension,
    );

    // 既未超过体积阈值、又未超过分辨率上限的小图（如清晰界面截图），保留原图
    const needsResize = firstDim.resized && file.size > 600 * 1024;
    if (file.size <= compressAboveBytes && !needsResize) {
      return {
        file,
        compressed: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (file.size > HARD_SERVER_BYTES) {
        throw new Error("当前浏览器不支持图片压缩，请先将图片压至 4MB 以下再上传。");
      }
      return {
        file,
        compressed: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    // 阶梯压缩策略：优先保高清尺寸微调画质；超巨图再适度降分辨率，直到安全落在目标上限内
    const attempts: { scale: number; quality: number }[] = [
      { scale: 1, quality: initialQuality },
      { scale: 1, quality: 0.78 },
      { scale: 1, quality: 0.68 },
      { scale: 0.78, quality: 0.76 },
      { scale: 0.62, quality: 0.7 },
      { scale: 0.5, quality: 0.62 },
    ];

    let best: { blob: Blob; mimeType: string } | null = null;
    let lastW = 0;
    let lastH = 0;

    for (const step of attempts) {
      const targetW = Math.max(1, Math.round(firstDim.width * step.scale));
      const targetH = Math.max(1, Math.round(firstDim.height * step.scale));

      if (targetW !== lastW || targetH !== lastH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.clearRect(0, 0, targetW, targetH);
        source.draw(ctx, targetW, targetH);
        lastW = targetW;
        lastH = targetH;
      }

      const encoded = await encodeCanvasPreferWebp(canvas, step.quality);
      if (!encoded) continue;

      if (!best || encoded.blob.size < best.blob.size) {
        best = encoded;
      }

      if (encoded.blob.size <= maxBytes) {
        best = encoded;
        break;
      }
    }

    // 若压缩反而比原图更大且原图本身未超上限，直接保留原图
    if (!best || (file.size <= maxBytes && best.blob.size >= file.size)) {
      if (file.size > HARD_SERVER_BYTES) {
        throw new Error(
          `图片压缩后仍超过 4MB（原图 ${formatFileSize(file.size)}），请先裁剪后再上传。`,
        );
      }
      return {
        file,
        compressed: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    if (best.blob.size > HARD_SERVER_BYTES) {
      throw new Error(
        `图片内容过于复杂，压缩后仍为 ${formatFileSize(best.blob.size)}（超过 4MB 上限），请适当裁剪后再传。`,
      );
    }

    const nextName = rewriteImageFileName(file.name, best.mimeType);
    const compressedFile = new File([best.blob], nextName, {
      type: best.mimeType,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      compressed: true,
      originalBytes: file.size,
      finalBytes: compressedFile.size,
    };
  } finally {
    source.cleanup();
  }
}
