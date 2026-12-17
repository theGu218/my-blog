import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import { getContentRepository, type ImageVisibility } from "@/lib/content";

export const dynamic = "force-dynamic";

/** 单张图片大小上限：4MB（兼顾 Vercel 免费版单次请求体积限制与仓库轻量化） */
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/**
 * 上传文章配图（仅限已登录站长）。
 * 按 visibility 存入 images/public/ 或 images/private/。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法上传图片" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法解析上传表单" }, { status: 400 });
  }

  const file = formData.get("file");
  const rawVisibility = formData.get("visibility");
  const visibility: ImageVisibility =
    rawVisibility === "public" ? "public" : "private";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "请选择要上传的图片文件" }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "图片文件为空" }, { status: 400 });
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "单张图片不能超过 4MB，建议先适当压缩后再上传" },
      { status: 413 },
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const data = Buffer.from(arrayBuffer);
    const repo = getContentRepository();
    const saved = await repo.saveImage({
      visibility,
      fileName: file.name || "pasted-image.png",
      data,
    });

    return NextResponse.json(
      { ok: true, ...saved, visibility },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "上传图片失败" },
      { status: 400 },
    );
  }
}
