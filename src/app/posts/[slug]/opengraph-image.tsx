import { ImageResponse } from "next/og";
import {
  assertValidSlug,
  DEFAULT_SITE_PROFILE,
  getPostTimelineInfo,
  type Post,
} from "@/lib/content";
import { readPost, readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";
export const alt = "秋水记 · 札记分享卡片";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

function safeDecodeSlug(rawSlug: string): string | null {
  try {
    return assertValidSlug(decodeURIComponent(rawSlug));
  } catch {
    return null;
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

function pickTitleFontSize(title: string): number {
  const len = title.length;
  if (len <= 16) return 60;
  if (len <= 28) return 48;
  return 40;
}

export default async function PostOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug);

  // 严格只读取公开文章与公开站点资料；私密文章与草稿统一回退为站点默认名，绝不向社交爬虫泄露私密标题
  const [profile, post] = await Promise.all([
    readProfile().catch(() => DEFAULT_SITE_PROFILE),
    slug
      ? readPost(slug, ["public"]).catch(() => null as Post | null)
      : Promise.resolve(null as Post | null),
  ]);

  const publicPost = post && post.visibility === "public" ? post : null;
  const siteTitle = profile.siteTitle?.trim() || DEFAULT_SITE_PROFILE.siteTitle;
  const authorName = profile.name?.trim() || DEFAULT_SITE_PROFILE.name;

  const heading = publicPost
    ? truncateText(publicPost.title, 44)
    : siteTitle;
  const subtitle = publicPost
    ? truncateText(publicPost.summary || `${siteTitle} · 公开札记`, 64)
    : truncateText(
        profile.tagline || DEFAULT_SITE_PROFILE.tagline,
        52,
      );

  const metaLine = publicPost
    ? `${publicPost.category} · ${getPostTimelineInfo(publicPost).displayDate} · 约 ${publicPost.readingMinutes} 分钟`
    : `${authorName} · 个人书房与思考档案馆`;

  const sealChars = Array.from((siteTitle || "秋水").slice(0, 2));
  const titleFontSize = pickTitleFontSize(heading);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#F3F0E8",
          padding: 36,
          color: "#1C1B18",
          fontFamily: "serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            border: "1px solid rgba(28, 27, 24, 0.22)",
            backgroundColor: "#FAF8F3",
            padding: "52px 66px",
          }}
        >
          {/* 顶栏：朱砂「秋水」印章 + 站点名称 + 分类/日期 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 68,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#A83B2E",
                  borderRadius: 6,
                  color: "#FAF8F3",
                  fontSize: 23,
                  fontWeight: 700,
                  lineHeight: 1.15,
                  border: "2px solid rgba(250, 248, 243, 0.45)",
                }}
              >
                {sealChars.map((ch, idx) => (
                  <span key={`${ch}-${idx}`}>{ch}</span>
                ))}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 600,
                    color: "#1C1B18",
                    letterSpacing: "0.08em",
                  }}
                >
                  {siteTitle}
                </div>
                <div
                  style={{
                    fontSize: 16,
                    color: "#767062",
                  }}
                >
                  {authorName}
                </div>
              </div>
            </div>

            <div
              style={{
                fontSize: 18,
                color: "#A83B2E",
                letterSpacing: "0.06em",
              }}
            >
              {publicPost ? publicPost.category : "书房札记"}
            </div>
          </div>

          {/* 中央文章标题与摘要 */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: titleFontSize,
                fontWeight: 700,
                color: "#1C1B18",
                lineHeight: 1.32,
                letterSpacing: "0.03em",
              }}
            >
              {heading}
            </div>
            <div
              style={{
                fontSize: 24,
                color: "#68635A",
                lineHeight: 1.6,
              }}
            >
              {subtitle}
            </div>
          </div>

          {/* 底栏细墨线与文章元数据 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              borderTop: "1px solid rgba(28, 27, 24, 0.14)",
              paddingTop: 20,
              fontSize: 18,
              color: "#767062",
            }}
          >
            <span>{metaLine}</span>
            <span style={{ color: "#A83B2E" }}>QIUSHUI JOURNAL</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
