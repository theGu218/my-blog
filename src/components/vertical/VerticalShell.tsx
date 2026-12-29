"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useThemeTransition } from "./useThemeTransition";

const VERTICAL_NAV_ITEMS = [
  { href: "/", label: "主页" },
  { href: "/study", label: "书房" },
  { href: "/moments", label: "浮光" },
  { href: "/projects", label: "项目" },
] as const;

interface VerticalShellProps {
  siteTitle: string;
  authorName: string;
  isAuthenticatedOwner: boolean;
  isVisitorPreview: boolean;
  isOwner: boolean;
  children: React.ReactNode;
}

/**
 * 《秋水记》手卷 · 竖读全局书脊外壳：
 * - 右侧常驻 76px 版心书脊（加载墨线 + 滚动墨点与朱砂拖尾 + 竖排导航 + 朱砂印章切昼夜）；
 * - 站长登录态在书脊下段与页脚低调提供管理/写文章/视角切换入口，访客零干扰；
 * - 移动端 <= 640px 自动折为 56px 横排顶栏；
 * - 路由进入时执行克制的 WAAPI 轻柔翻纸入场（遵循 prefers-reduced-motion）。
 */
export function VerticalShell({
  siteTitle,
  authorName,
  isAuthenticatedOwner,
  isVisitorPreview,
  isOwner,
  children,
}: VerticalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleTheme } = useThemeTransition();

  const railRef = useRef<HTMLElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const trailRef = useRef<SVGLineElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const [switchingMode, setSwitchingMode] = useState(false);

  // 墨点位置与朱砂墨迹拖尾（rAF 节流）
  useEffect(() => {
    let ticking = false;
    const updateScrollInk = () => {
      ticking = false;
      const rail = railRef.current;
      const dot = dotRef.current;
      const trail = trailRef.current;
      if (!rail || !dot || !trail) return;

      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const p =
        maxScroll > 0
          ? Math.min(1, Math.max(0, window.scrollY / maxScroll))
          : 0;
      dot.style.top = `${12 + p * Math.max(0, rail.clientHeight - 32)}px`;
      trail.style.transform = `scaleY(${p.toFixed(3)})`;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScrollInk);
      }
    };

    updateScrollInk();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  // 路由切换时的克制轻柔翻纸入场（WAAPI，角度收轻至 -1.8deg 防晕）
  useEffect(() => {
    const viewEl = viewRef.current;
    if (!viewEl) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const anim = viewEl.animate(
      [
        { opacity: 0, transform: "translateX(18px) rotateY(-1.8deg)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 240,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
    return () => anim.cancel();
  }, [pathname]);

  const handleToggleViewMode = async () => {
    if (switchingMode) return;
    setSwitchingMode(true);
    try {
      const nextMode = isVisitorPreview ? "owner" : "visitor";
      const res = await fetch("/api/auth/view-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: nextMode }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitchingMode(false);
    }
  };

  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/study") {
      return pathname === "/study" || pathname.startsWith("/posts/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const sealText = (siteTitle.trim() || "秋水").slice(0, 2);

  return (
    <div className="vertical-wide">
      {/* 右侧常驻 76px 版心书脊 */}
      <aside ref={railRef} className="qs-v-rail" aria-label="书脊导航栏">
        <svg
          className="qs-v-inkline"
          viewBox="0 0 2 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line
            className="qs-v-inkline-base"
            x1="1"
            y1="0"
            x2="1"
            y2="100"
            pathLength={1}
          />
          <line
            ref={trailRef}
            className="qs-v-inkline-trail"
            x1="1"
            y1="0"
            x2="1"
            y2="100"
          />
        </svg>
        <span ref={dotRef} className="qs-v-inkdot" aria-hidden="true" />

        <Link href="/" className="qs-v-rail-title">
          {siteTitle}
        </Link>

        <nav className="qs-v-rail-nav" aria-label="主导航">
          {VERTICAL_NAV_ITEMS.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`qs-v-rail-link${active ? " is-active" : ""}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* 站长低调专属入口（访客不可见） */}
        {isAuthenticatedOwner && (
          <div className="qs-v-rail-owner" aria-label="站长快捷入口">
            {isOwner && (
              <>
                <Link href="/admin" className="qs-v-rail-owner-link">
                  管理
                </Link>
                <Link href="/admin/editor" className="qs-v-rail-owner-link">
                  落笔
                </Link>
              </>
            )}
            <button
              type="button"
              disabled={switchingMode}
              onClick={() => void handleToggleViewMode()}
              title={isVisitorPreview ? "切回主人视角" : "切换游客视角预览"}
              className="qs-v-rail-owner-link"
            >
              {isVisitorPreview ? "回主人" : "访客态"}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          aria-label="切换白天或黑夜模式"
          title="盖章关灯 / 开灯"
          className="qs-v-seal"
        >
          {sealText}
        </button>
      </aside>

      {/* 主内容阅读区 */}
      <div className="qs-v-main">
        <div ref={viewRef} className="qs-v-view">
          {children}
        </div>

        <footer className="qs-v-footer">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              © {new Date().getFullYear()} {authorName} · {siteTitle}
            </span>
            <span aria-hidden="true">·</span>
            <Link
              href="/admin"
              title="主人入口"
              className="text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              札
            </Link>
            {isAuthenticatedOwner && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  disabled={switchingMode}
                  onClick={() => void handleToggleViewMode()}
                  className="bg-transparent p-0 font-mono text-[11px] text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                >
                  {isVisitorPreview ? "游客预览中（点此回主人）" : "主人视角"}
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/study"
              className="transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              前往书房 →
            </Link>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="bg-transparent p-0 font-mono text-[11px] text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              返回顶部 ↑
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

interface VerticalPageHeaderProps {
  title: string;
  hint: string;
  lede: string;
}

/**
 * 子页共享页眉：左横序（hint + lede），右单列竖排大字页名（逐字掩膜升起）。
 */
export function VerticalPageHeader({
  title,
  hint,
  lede,
}: VerticalPageHeaderProps) {
  const charsRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = charsRef.current;
    if (!container) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const items = container.querySelectorAll<HTMLElement>(".qs-v-ch i");
    items.forEach((el, idx) => {
      if (reduced) {
        el.style.transform = "none";
        return;
      }
      el.animate(
        [{ transform: "translateY(105%)" }, { transform: "translateY(0)" }],
        {
          duration: 420,
          delay: idx * 40,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );
    });
  }, [title]);

  return (
    <header className="qs-v-hero qs-v-page-head">
      <div className="qs-v-preface pb-0.5">
        <p className="mb-3 font-mono text-xs tracking-[0.06em] text-ink-muted">
          {hint}
        </p>
        <p className="max-w-[34em] text-sm leading-[1.9] text-muted">{lede}</p>
      </div>
      <div className="qs-v-cols" role="heading" aria-level={1} aria-label={title}>
        <div className="qs-v-col">
          <span ref={charsRef} className="qs-v-vt" aria-hidden="true">
            {Array.from(title).map((ch, idx) => (
              <span key={`${ch}-${idx}`} className="qs-v-ch">
                <i>{ch}</i>
              </span>
            ))}
          </span>
        </div>
      </div>
    </header>
  );
}
