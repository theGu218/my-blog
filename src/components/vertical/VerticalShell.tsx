"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { useThemeTransition } from "./useThemeTransition";

const AMBIENT_MUTE_KEY = "qiushui-ambient-off";
const ambientListeners = new Set<() => void>();

function subscribeAmbientMute(cb: () => void): () => void {
  ambientListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === AMBIENT_MUTE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    ambientListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getAmbientMuteSnapshot(): boolean {
  try {
    return window.localStorage.getItem(AMBIENT_MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function getAmbientMuteServerSnapshot(): boolean {
  return false;
}

function toggleAmbientMuteStorage(): void {
  try {
    const next = !getAmbientMuteSnapshot();
    if (next) {
      window.localStorage.setItem(AMBIENT_MUTE_KEY, "1");
    } else {
      window.localStorage.removeItem(AMBIENT_MUTE_KEY);
    }
  } catch {
    // 隐私模式无法写入时忽略
  }
  ambientListeners.forEach((cb) => cb());
}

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
 * 《秋水记》全站持久书脊外壳（挂载于根布局）：
 * - 页面切换时常驻不卸载：背景画布、飘落梅花/星河萤火与右侧 76px 书脊全程不断流；
 * - 点击导航瞬间点亮目标项并呈现细腻朱砂微进度条，消除切页僵硬停顿；
 * - /admin/editor 自动平滑展宽为双页稿纸宽幅；/oauth 与 /sandbox/posts 保持独立简洁布局。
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
  const ambientMuted = useSyncExternalStore(
    subscribeAmbientMute,
    getAmbientMuteSnapshot,
    getAmbientMuteServerSnapshot,
  );

  const railRef = useRef<HTMLElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const trailRef = useRef<SVGLineElement>(null);
  const [switchingMode, setSwitchingMode] = useState(false);
  // 记录点击目标并在 pathname 变更后自动失效，无需在 effect 中同步 setState
  const [pendingNav, setPendingNav] = useState<{
    from: string;
    to: string;
  } | null>(null);

  const isStandaloneUtilityRoute =
    pathname.startsWith("/oauth") || pathname.startsWith("/sandbox/posts");
  const isWide = pathname.startsWith("/admin/editor");
  const activePending =
    pendingNav && pendingNav.from === pathname ? pendingNav.to : null;

  // 异步非阻塞加载完整思源宋体（按 unicode-range 按需拉取，仅补充本地 1641 字子集未收录的新字，零首屏阻塞）
  useEffect(() => {
    const id = "qs-noto-serif-full";
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&display=swap";
    document.head.appendChild(link);
  }, []);

  // 墨点位置与朱砂墨迹拖尾（纯 GPU translate3d，rAF 节流）
  useEffect(() => {
    if (isStandaloneUtilityRoute) return;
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
      const y = 12 + p * Math.max(0, rail.clientHeight - 32);
      dot.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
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
  }, [pathname, isStandaloneUtilityRoute]);

  // 路由衔接交由 React <ViewTransition>（各 page 内方向性 enter/exit）与共享标题 morph 承担，
  // 此处不再做 WAAPI 淡入，避免与整页快照转场叠加产生二次闪动。

  if (isStandaloneUtilityRoute) {
    return (
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        {children}
      </main>
    );
  }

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

  const markNavClick = (href: string) => {
    if (href === pathname) return;
    setPendingNav({ from: pathname, to: href });
  };

  const currentMatchPath = activePending ?? pathname;

  const isNavActive = (href: string) => {
    if (href === "/") return currentMatchPath === "/";
    if (href === "/study") {
      return (
        currentMatchPath === "/study" || currentMatchPath.startsWith("/posts/")
      );
    }
    return (
      currentMatchPath === href || currentMatchPath.startsWith(`${href}/`)
    );
  };

  const isAdminActive = currentMatchPath === "/admin";
  const isEditorActive = currentMatchPath.startsWith("/admin/editor");

  const sealText = (siteTitle.trim() || "秋水").slice(0, 2);

  return (
    <div className="vertical-wide">
      {/* 秋水揽星河：常驻双层轻量画布（切换页面永不卸载重建，花瓣与萤火连贯不断流） */}
      <AmbientBackdrop muted={ambientMuted} />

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

        <Link
          href="/"
          onClick={() => markNavClick("/")}
          transitionTypes={["nav-back"]}
          className="qs-v-rail-title"
        >
          {siteTitle}
        </Link>

        <nav className="qs-v-rail-nav" aria-label="主导航">
          {VERTICAL_NAV_ITEMS.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => markNavClick(item.href)}
                transitionTypes={
                  item.href === "/" ? ["nav-back"] : ["nav-forward"]
                }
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
                <Link
                  href="/admin"
                  onClick={() => markNavClick("/admin")}
                  transitionTypes={["nav-forward"]}
                  aria-current={isAdminActive ? "page" : undefined}
                  className={`qs-v-rail-owner-link${isAdminActive ? " is-active" : ""}`}
                >
                  管理
                </Link>
                <Link
                  href="/admin/editor"
                  onClick={() => markNavClick("/admin/editor")}
                  transitionTypes={["nav-forward"]}
                  aria-current={isEditorActive ? "page" : undefined}
                  className={`qs-v-rail-owner-link${isEditorActive ? " is-active" : ""}`}
                >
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

      {/* 主内容阅读区（半透宣纸书卷，居中于书脊左侧，无高耗毛玻璃） */}
      <div className="qs-v-stage">
        <main
          id="main"
          className={`qs-v-main${isWide ? " is-wide" : ""}`}
        >
          {/* 切页瞬间顶部细朱砂加载线，点击立刻有反馈 */}
          {activePending && (
            <div className="qs-v-nav-progress" aria-hidden="true" />
          )}

          <div className="qs-v-view">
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
                onClick={() => markNavClick("/admin")}
                transitionTypes={["nav-forward"]}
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
              <button
                type="button"
                aria-pressed={!ambientMuted}
                onClick={toggleAmbientMuteStorage}
                title={
                  ambientMuted
                    ? "开启落梅与星河萤火动效"
                    : "静默暂停飘落与星火动效"
                }
                className="bg-transparent p-0 font-mono text-[11px] text-ink-muted transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                {ambientMuted ? "✦ 动效已静默" : "✦ 落梅 · 星火"}
              </button>
              <Link
                href="/study"
                onClick={() => markNavClick("/study")}
                transitionTypes={["nav-forward"]}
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
        </main>
      </div>
    </div>
  );
}

interface VerticalPageHeaderProps {
  title: string;
  hint?: string;
  lede?: string;
}

/**
 * 子页共享页眉：左横序（可选精简状态/导语），右单列竖排大字页名（逐字掩膜升起）。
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
          duration: 340,
          delay: idx * 35,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );
    });
  }, [title]);

  return (
    <header className="qs-v-hero qs-v-page-head">
      <div className="qs-v-preface pb-0.5">
        {hint && (
          <p className="mb-2 font-mono text-xs tracking-[0.06em] text-ink-muted">
            {hint}
          </p>
        )}
        {lede && (
          <p className="max-w-[34em] text-sm leading-[1.9] text-muted">
            {lede}
          </p>
        )}
      </div>
      <div
        className="qs-v-cols"
        role="heading"
        aria-level={1}
        aria-label={title}
      >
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
