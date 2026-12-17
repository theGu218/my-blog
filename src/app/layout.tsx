import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { siteConfig } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: siteConfig.title,
    template: `%s · ${siteConfig.title}`,
  },
  description: siteConfig.description,
};

/**
 * 首次渲染前同步读取用户保存的明暗主题，防止刷新页面时闪白/闪黑。
 */
const themeInitScript = `
(function() {
  try {
    var saved = window.localStorage.getItem('gewu-theme');
    var useDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (useDark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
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
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground transition-colors duration-200">
        <Header />
        <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-12 has-[.editor-wide]:max-w-6xl">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
