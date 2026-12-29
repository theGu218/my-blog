"use client";

import { useEffect, useRef } from "react";
import type { ProfileGiscusConfig } from "@/lib/content";

interface GiscusCommentsProps {
  config?: ProfileGiscusConfig | null;
  term: string;
  isOwner: boolean;
}

function resolveEffectiveGiscus(
  config?: ProfileGiscusConfig | null,
): ProfileGiscusConfig | null {
  if (
    config?.repo &&
    config?.repoId &&
    config?.category &&
    config?.categoryId
  ) {
    return config;
  }

  const repo = (process.env.NEXT_PUBLIC_GISCUS_REPO ?? "").trim();
  const repoId = (process.env.NEXT_PUBLIC_GISCUS_REPO_ID ?? "").trim();
  const category = (process.env.NEXT_PUBLIC_GISCUS_CATEGORY ?? "").trim();
  const categoryId = (process.env.NEXT_PUBLIC_GISCUS_CATEGORY_ID ?? "").trim();

  if (repo && repoId && category && categoryId) {
    return { repo, repoId, category, categoryId };
  }
  return null;
}

function currentGiscusTheme(): string {
  if (typeof document === "undefined") return "noborder_light";
  const isDark =
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark";
  return isDark ? "noborder_dark" : "noborder_light";
}

/**
 * 零数据库 Giscus 表情共鸣与评论区（基于公开 GitHub Discussions）：
 * - 仅在公开文章页渲染（调用处已严格拦截私密文章与草稿）；
 * - 未配置仓库参数时对访客完全静默隐藏，不产生任何外部请求；
 * - 自动跟随全站白天 / 黑夜模式实时切换亮暗主题。
 */
export function GiscusComments({
  config,
  term,
  isOwner,
}: GiscusCommentsProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const effective = resolveEffectiveGiscus(config);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || !effective) return;

    container.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.setAttribute("data-repo", effective.repo);
    script.setAttribute("data-repo-id", effective.repoId);
    script.setAttribute("data-category", effective.category);
    script.setAttribute("data-category-id", effective.categoryId);
    script.setAttribute("data-mapping", "specific");
    script.setAttribute("data-term", term);
    script.setAttribute("data-strict", "1");
    script.setAttribute("data-reactions-enabled", "1");
    script.setAttribute("data-emit-metadata", "0");
    script.setAttribute("data-input-position", "top");
    script.setAttribute("data-theme", currentGiscusTheme());
    script.setAttribute("data-lang", "zh-CN");
    script.setAttribute("data-loading", "lazy");
    container.appendChild(script);

    const observer = new MutationObserver(() => {
      const iframe = container.querySelector<HTMLIFrameElement>(
        "iframe.giscus-frame",
      );
      if (!iframe?.contentWindow) return;
      iframe.contentWindow.postMessage(
        {
          giscus: {
            setConfig: {
              theme: currentGiscusTheme(),
            },
          },
        },
        "https://giscus.app",
      );
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    return () => {
      observer.disconnect();
      container.innerHTML = "";
    };
  }, [
    effective?.repo,
    effective?.repoId,
    effective?.category,
    effective?.categoryId,
    effective,
    term,
  ]);

  if (!effective) {
    if (!isOwner) return null;
    return (
      <section className="mt-10 border-t border-border pt-6 text-xs text-ink-muted">
        提示（仅主人可见）：如需为公开文章开启表情点赞共鸣与评论区，可在主页点击「编辑主页」展开底部的 Giscus 评论配置填入公开仓库参数。
      </section>
    );
  }

  return (
    <section
      aria-label="读者共鸣与评论"
      className="qs-bento-card mt-10 space-y-3 p-5 sm:p-6"
    >
      <div className="border-b border-border pb-2.5">
        <h2 className="font-serif text-base font-semibold text-foreground">
          读者共鸣与留言
        </h2>
      </div>
      <div ref={hostRef} className="min-h-[120px]" />
    </section>
  );
}
