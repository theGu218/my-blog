import { ImageResponse } from "next/og";
import { DEFAULT_SITE_PROFILE } from "@/lib/content";
import { readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";
export const alt = "秋水记 · 个人书房与思考档案馆";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const DEFAULT_SITE_URL = "https://myblog-kappa-two.vercel.app";

function resolveSiteHost(): string {
  const candidate =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    DEFAULT_SITE_URL;
  const withProtocol = /^https?:\/\//i.test(candidate)
    ? candidate
    : `https://${candidate}`;
  try {
    return new URL(withProtocol).host;
  } catch {
    return "myblog-kappa-two.vercel.app";
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

export default async function OpenGraphImage() {
  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  let authorName = DEFAULT_SITE_PROFILE.name;
  let tagline = DEFAULT_SITE_PROFILE.tagline;

  try {
    const profile = await readProfile();
    siteTitle = profile.siteTitle?.trim() || siteTitle;
    authorName = profile.name?.trim() || authorName;
    tagline = profile.tagline?.trim() || profile.bio?.trim() || tagline;
  } catch {
    // 兜底使用默认站点信息
  }

  const displayTitle = truncateText(siteTitle, 24);
  const displaySubtitle = truncateText(tagline, 46);
  const sealChars = Array.from((siteTitle || "秋水").slice(0, 2));
  const siteHost = resolveSiteHost();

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
            padding: "56px 68px",
          }}
        >
          {/* 顶栏：朱砂「秋水」方印 + 署名标识 */}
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
                gap: 20,
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 76,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#A83B2E",
                  borderRadius: 6,
                  color: "#FAF8F3",
                  fontSize: 26,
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
                  gap: 6,
                }}
              >
                <div
                  style={{
                    fontSize: 22,
                    color: "#A83B2E",
                    letterSpacing: "0.14em",
                  }}
                >
                  QIUSHUI JOURNAL
                </div>
                <div
                  style={{
                    fontSize: 18,
                    color: "#767062",
                  }}
                >
                  {authorName}
                </div>
              </div>
            </div>

            <div
              style={{
                fontSize: 16,
                color: "#767062",
                letterSpacing: "0.12em",
              }}
            >
              个人书房 · 札记归档
            </div>
          </div>

          {/* 中央标题区 */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 22,
            }}
          >
            <div
              style={{
                fontSize: 74,
                fontWeight: 700,
                color: "#1C1B18",
                lineHeight: 1.2,
                letterSpacing: "0.06em",
              }}
            >
              {displayTitle}
            </div>
            <div
              style={{
                fontSize: 28,
                color: "#68635A",
                lineHeight: 1.55,
              }}
            >
              {displaySubtitle}
            </div>
          </div>

          {/* 底栏细线与落款 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              borderTop: "1px solid rgba(28, 27, 24, 0.14)",
              paddingTop: 22,
              fontSize: 18,
              color: "#767062",
            }}
          >
            <span>保持好奇 · 持续探索</span>
            <span style={{ color: "#A83B2E" }}>{siteHost}</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
