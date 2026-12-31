import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeScaledDimensions,
  formatFileSize,
  isGifFile,
  rewriteImageFileName,
} from "../client-image-compress.ts";

describe("浏览器端图片压缩工具纯函数", () => {
  it("应按最长边等比缩放且不放大原图", () => {
    assert.deepEqual(computeScaledDimensions(4000, 3000, 2048), {
      width: 2048,
      height: 1536,
      resized: true,
    });
    assert.deepEqual(computeScaledDimensions(3000, 4000, 2048), {
      width: 1536,
      height: 2048,
      resized: true,
    });
    assert.deepEqual(computeScaledDimensions(1200, 800, 2048), {
      width: 1200,
      height: 800,
      resized: false,
    });
  });

  it("应按目标 MIME 正确改写文件后缀并识别 GIF 动图", () => {
    assert.equal(rewriteImageFileName("IMG_2026.JPG", "image/webp"), "IMG_2026.webp");
    assert.equal(rewriteImageFileName("无后缀图", "image/jpeg"), "无后缀图.jpg");
    assert.equal(isGifFile({ type: "image/gif", name: "anim.gif" }), true);
    assert.equal(isGifFile({ type: "", name: "party.GIF" }), true);
    assert.equal(isGifFile({ type: "image/jpeg", name: "photo.jpg" }), false);
  });

  it("应正确格式化文件体积显示", () => {
    assert.equal(formatFileSize(512 * 1024), "512 KB");
    assert.equal(formatFileSize(8.4 * 1024 * 1024), "8.4 MB");
    assert.equal(formatFileSize(0), "0 KB");
  });
});
