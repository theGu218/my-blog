import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { DEFAULT_SITE_PROFILE, getContentRepository } from "@/lib/content";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  let description = DEFAULT_SITE_PROFILE.tagline;

  try {
    const profile = await getContentRepository().getProfile();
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
      if (meta) meta.setAttribute('content', '#131311');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      if (meta) meta.setAttribute('content', '#F3F0E8');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[3px] focus:border focus:border-accent focus:bg-background focus:px-3 focus:py-1.5 focus:font-mono focus:text-xs focus:text-foreground focus:outline-none"
        >
          跳转到正文
        </a>
        <Header />
        <main
          id="main"
          className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 sm:px-6 sm:pt-10 has-[.study-wide]:max-w-5xl has-[.vertical-wide]:max-w-[1136px] has-[.editor-wide]:max-w-6xl"
        >
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
