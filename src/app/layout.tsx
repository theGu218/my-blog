import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import { getViewerContext } from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE } from "@/lib/content";
import { readProfile } from "@/lib/content/cached-read";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  let description = DEFAULT_SITE_PROFILE.tagline;

  try {
    const profile = await readProfile();
    siteTitle = profile.siteTitle || siteTitle;
    description = profile.tagline || profile.bio || description;
  } catch {
    // 静态回退或网络异常时优雅使用默认标题
  }

  return {
    title: {
      default: siteTitle,
      template: `%s · ${siteTitle}`,
    },
    description,
  };
}

/**
 * 首次渲染前同步读取用户保存的明暗主题，防止刷新页面时闪白/闪黑。
 */
const themeInitScript = `
(function() {
  try {
    var saved = window.localStorage.getItem('gewu-theme');
    var useDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (useDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      if (meta) meta.setAttribute('content', '#0B101D');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      if (meta) meta.setAttribute('content', '#F3F0E8');
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [viewer, profile] = await Promise.all([
    getViewerContext(),
    readProfile().catch(() => DEFAULT_SITE_PROFILE),
  ]);

  const siteTitle = profile.siteTitle || DEFAULT_SITE_PROFILE.siteTitle;
  const authorName = profile.name || DEFAULT_SITE_PROFILE.name;

  return (
    <html lang="zh-CN" suppressHydrationWarning className="h-full antialiased">
      <head>
        <meta name="theme-color" content="#F3F0E8" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500;600;700&display=swap"
        />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[3px] focus:border focus:border-accent focus:bg-background focus:px-3 focus:py-1.5 focus:font-mono text-xs focus:text-foreground focus:outline-none"
        >
          跳转到正文
        </a>
        <VerticalShell
          siteTitle={siteTitle}
          authorName={authorName}
          isAuthenticatedOwner={viewer.isAuthenticatedOwner}
          isVisitorPreview={viewer.isVisitorPreview}
          isOwner={viewer.isOwner}
        >
          {children}
        </VerticalShell>
      </body>
    </html>
  );
}
