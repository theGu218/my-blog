"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PenLine, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  PostSummary,
  PostTimelineInfo,
  SiteProfile,
} from "@/lib/content";
import type {
  BlogWritingCalendar,
  GitHubContributionCalendar,
} from "@/lib/github-contributions";
import { normalizeMediaUrl } from "@/lib/markdown-render";
import { ContributionHeatmap } from "../ContributionHeatmap";
import { QiushuiBanner } from "../QiushuiBanner";
import {
  VerticalLightbox,
  type LightboxImageItem,
} from "./VerticalLightbox";

// 站长主页编辑面板按需懒加载：普通访客完全不下载编辑表单与上传逻辑代码
const HomeProfileEditor = dynamic(
  () => import("./HomeProfileEditor").then((m) => m.HomeProfileEditor),
  {
    ssr: false,
    loading: () => (
      <div className="mb-10 border border-border bg-surface p-5 font-mono text-xs text-ink-muted sm:p-6">
        正在展开主页编辑面板…
      </div>
    ),
  },
);

export interface VerticalHomeRecentPost extends PostSummary {
  timeline: PostTimelineInfo;
}

interface VerticalHomeViewProps {
  initialProfile: SiteProfile;
  isOwner: boolean;
  githubCalendar: GitHubContributionCalendar;
  writingCalendar: BlogWritingCalendar;
  recentPosts: VerticalHomeRecentPost[];
}

const DEFAULT_HERO_TITLE = "保持好奇，持续探索，\n慢慢成为自己想成为的人。";
const POLAROID_ROTS = ["-3deg", "2deg", "-1.5deg"] as const;

/**
 * 将主标语优雅拆分为 1~4 列用于竖排展示：
 * - 默认标语「保持好奇，持续探索，\n慢慢成为自己想成为的人。」自动拆为样张四列；
 * - 用户自定义标语按换行与中文逗号/顿号合理断列（最多 4 列）。
 */
function splitHeroColumns(rawTitle: string): string[] {
  const clean = rawTitle.trim() || DEFAULT_HERO_TITLE;
  if (clean === DEFAULT_HERO_TITLE) {
    return ["保持好奇，", "持续探索，", "慢慢成为", "自己想成为的人。"];
  }

  const lines = clean
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of lines) {
    const parts = line.match(/[^，、；;]+[，、；;]?/g) ?? [line];
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) chunks.push(trimmed);
    }
  }

  if (chunks.length <= 4) return chunks;
  return [...chunks.slice(0, 3), chunks.slice(3).join("")];
}

function legacyCopyText(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/**
 * 《秋水记》手卷 · 竖读主页视图：
 * 顺序：竖排四列 Hero → 21:9 扉页画幅与下缘夹贴相纸（最多 3 张，无照片不留白）
 * → 无外框 52 周双模式热力图横带 → 书房最新落笔 3 行 → 书末无编号双列爱好版权页。
 */
export function VerticalHomeView({
  initialProfile,
  isOwner,
  githubCalendar,
  writingCalendar,
  recentPosts,
}: VerticalHomeViewProps) {
  const router = useRouter();
  const stripRef = useRef<HTMLDivElement>(null);

  const [profile, setProfile] = useState<SiteProfile>(initialProfile);
  const [editing, setEditing] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [copiedState, setCopiedState] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    item: LightboxImageItem;
    trigger: HTMLElement | null;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const photos = useMemo(
    () => (profile.photos ?? []).filter((p) => Boolean(normalizeMediaUrl(p.url))),
    [profile.photos],
  );
  const topPhotos = photos.slice(0, 3);
  const heroCols = useMemo(
    () => splitHeroColumns(profile.heroTitle?.trim() || DEFAULT_HERO_TITLE),
    [profile.heroTitle],
  );
  const nonEmptySections = useMemo(
    () => profile.sections.filter((s) => s.items.length > 0),
    [profile.sections],
  );

  // 相纸首视撒落动效（IO 0.2 仅触发一次，reduced-motion 自动跳过）
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || topPhotos.length === 0) return;
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let done = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || done) return;
        done = true;
        observer.disconnect();
        strip
          .querySelectorAll<HTMLButtonElement>(".qs-v-polaroid")
          .forEach((btn, idx) => {
            const rot = btn.style.getPropertyValue("--rot") || "0deg";
            btn.animate(
              [
                { opacity: 0, transform: "rotate(-8deg) translateY(-14px)" },
                { opacity: 1, transform: `rotate(${rot}) translateY(0)` },
              ],
              {
                duration: 420,
                delay: idx * 90,
                easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
                fill: "backwards",
              },
            );
          });
      },
      { threshold: 0.2 },
    );

    observer.observe(strip);
    return () => observer.disconnect();
  }, [topPhotos.length]);

  const handleCopyContact = (key: string, text: string) => {
    const show = (msg: string) => {
      setCopiedState({ key, text: msg });
      window.setTimeout(() => {
        setCopiedState((curr) => (curr?.key === key ? null : curr));
      }, 1800);
    };

    const runFallback = () => {
      show(legacyCopyText(text) ? "已复制" : "复制失败");
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => show("已复制"),
        () => runFallback(),
      );
    } else {
      runFallback();
    }
  };

  const openEditor = () => {
    setFeedback(null);
    setEditing(true);
  };

  const handleEditorSaved = (nextProfile: SiteProfile) => {
    setProfile(nextProfile);
    setAvatarBroken(false);
    setEditing(false);
    setFeedback({ type: "success", text: "主页信息已保存生效。" });
    router.refresh();
  };

  const resolvedAvatar = normalizeMediaUrl(profile.avatarUrl);
  const resolvedBanner = normalizeMediaUrl(profile.bannerUrl);

  return (
    <div>
      {feedback && (
        <div
          role="status"
          className={`mb-6 flex items-center justify-between border border-border bg-surface px-4 py-2.5 text-xs ${
            feedback.type === "success"
              ? "text-accent"
              : "text-red-700 dark:text-red-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="关闭提示"
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 站长在线编辑面板（仅站长点击编辑后按需懒加载挂载） */}
      {isOwner && editing && (
        <HomeProfileEditor
          profile={profile}
          onCancel={() => setEditing(false)}
          onSaved={handleEditorSaved}
          onFeedback={setFeedback}
        />
      )}

      {/* 1. 首屏：左横序（简介、联系方式、近况） + 右竖排四列大字 */}
      <section className="qs-v-hero">
        <div className="qs-v-preface qs-v-late">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {resolvedAvatar && !avatarBroken ? (
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-border bg-surface-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolvedAvatar}
                    alt={profile.name}
                    onError={() => setAvatarBroken(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong font-serif text-sm font-semibold text-accent"
                >
                  {(profile.name.trim() || "顾").slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-serif text-sm font-semibold text-foreground">
                  {profile.name}
                </p>
                {profile.tagline && (
                  <p className="truncate font-mono text-[11px] text-ink-muted">
                    {profile.tagline}
                  </p>
                )}
              </div>
            </div>

            {isOwner && !editing && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex shrink-0 items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                编辑主页
              </button>
            )}
          </div>

          <p className="whitespace-pre-line text-sm leading-[1.9] text-muted">
            {profile.bio}
          </p>

          {profile.nowDoing && (
            <p className="mt-4 font-mono text-xs leading-relaxed text-ink-muted">
              <span className="mr-2 text-accent">近况</span>
              <span className="text-foreground">{profile.nowDoing}</span>
            </p>
          )}

          {profile.links.length > 0 && (
            <div className="qs-v-contacts">
              {profile.links.map((link, idx) => {
                const key = `${link.label}-${idx}`;
                const isWebUrl = Boolean(
                  link.url && /^https?:\/\//i.test(link.url),
                );
                if (isWebUrl && link.url) {
                  return (
                    <a
                      key={key}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.handle || link.url}
                      className="qs-ext-link inline-flex items-center gap-1"
                    >
                      <span>{link.label}</span>
                      <span className="qs-ext-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                  );
                }
                const copyValue = (
                  link.handle ||
                  (link.url?.replace(/^mailto:/i, "") ?? "")
                ).trim();
                if (copyValue) {
                  const isHit = copiedState?.key === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleCopyContact(key, copyValue)}
                      title={`点击复制 ${link.label}`}
                    >
                      <span>{link.label} </span>
                      <span className="text-muted">{copyValue}</span>
                      {isHit && (
                        <span role="status" className="ml-1.5 text-accent">
                          {copiedState.text}
                        </span>
                      )}
                    </button>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>

        {/* 右侧竖排四列大字 */}
        <div
          className="qs-v-cols"
          role="heading"
          aria-level={1}
          aria-label={heroCols.join("")}
        >
          {heroCols.map((colText, idx) => (
            <div
              key={`${colText}-${idx}`}
              className="qs-v-col"
              style={{ "--col-i": idx } as React.CSSProperties}
            >
              <span aria-hidden="true">{colText}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. 扉页 21:9 画幅 + 下缘斜夹相纸（无照片时画幅独撑，不渲染空条带） */}
      <section className="qs-v-frontis" aria-label="扉页画幅与留存的相纸">
        <QiushuiBanner
          bannerUrl={resolvedBanner || undefined}
          ratio="21/9"
          showCaption={false}
          pauseOffscreen
        />

        {topPhotos.length > 0 && (
          <div ref={stripRef} className="qs-v-photo-strip">
            {topPhotos.map((photo, idx) => {
              const imgSrc = normalizeMediaUrl(photo.url);
              const rot = POLAROID_ROTS[idx % POLAROID_ROTS.length];
              return (
                <button
                  key={photo.id || idx}
                  type="button"
                  style={{ "--rot": rot } as React.CSSProperties}
                  onClick={(e) =>
                    setLightboxState({
                      item: {
                        src: imgSrc,
                        caption: photo.caption,
                        date: photo.date,
                      },
                      trigger: e.currentTarget,
                    })
                  }
                  className="qs-v-polaroid"
                >
                  <span className="block aspect-[4/3] w-full overflow-hidden border border-border bg-surface-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgSrc}
                      alt={photo.caption}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <span className="mt-2 block truncate font-serif text-xs text-muted">
                    {photo.caption}
                    {photo.date ? ` · ${photo.date}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] tracking-[0.06em] text-ink-muted">
          <span>
            {resolvedBanner
              ? "扉页画幅"
              : "扉页画幅 · 日间远山微澜 / 夜间星屑秋水"}
          </span>
          {topPhotos.length > 0 ? (
            <span>相纸 {topPhotos.length} 张 · 点击放大</span>
          ) : isOwner && !editing ? (
            <button
              type="button"
              onClick={openEditor}
              className="text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              + 夹一张相纸
            </button>
          ) : (
            <span>21 : 9</span>
          )}
        </div>
      </section>

      {/* 3. 无外框 52 周双模式贡献热力图横带 */}
      <ContributionHeatmap
        github={githubCalendar}
        writing={writingCalendar}
        variant="band"
        heading="落笔与留迹"
      />

      {/* 4. 书房最新落笔（3 行） */}
      <section className="mt-9" aria-label="书房最新落笔">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-[17px] font-semibold tracking-[0.06em] text-foreground">
            书房最新落笔
            <small className="ml-2.5 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted">
              近期札记速览
            </small>
          </h2>
          <Link
            href="/study"
            transitionTypes={["nav-forward"]}
            className="font-mono text-xs text-accent transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            进入书房 →
          </Link>
        </div>

        {recentPosts.length === 0 ? (
          <p className="py-6 text-xs text-muted">书房暂未落笔公开札记。</p>
        ) : (
          <div>
            {recentPosts.map((post) => (
              <Link
                key={`${post.visibility}-${post.slug}`}
                href={`/posts/${encodeURIComponent(post.slug)}`}
                transitionTypes={["nav-forward"]}
                className="qs-row flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 py-4 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span
                  className={`shrink-0 font-mono text-xs ${
                    post.timeline.isFuzzy
                      ? "italic text-accent"
                      : "text-ink-muted"
                  }`}
                >
                  {post.timeline.displayDate}
                </span>
                <span
                  className="qs-row-title min-w-0 flex-1 truncate font-serif text-base font-semibold hover:text-accent"
                  style={
                    {
                      viewTransitionName: `post-title-${post.slug}`,
                      viewTransitionClass: "qs-title",
                    } as React.CSSProperties
                  }
                >
                  {post.title}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                  {post.category} · 约 {post.readingMinutes} 分钟
                  {isOwner && post.visibility !== "public"
                    ? ` · ${post.visibility === "private" ? "私密" : "草稿"}`
                    : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 5. 书末版权页：喜欢的一些东西（无装饰编号双列，空分组自动隐藏） */}
      {(nonEmptySections.length > 0 || (isOwner && !editing)) && (
        <section className="mt-10" aria-label="喜欢的一些东西">
          <h2 className="mb-3 font-serif text-[17px] font-semibold tracking-[0.06em] text-foreground">
            喜欢的一些东西
            <small className="ml-2.5 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted">
              个人爱好与精神角落
            </small>
          </h2>

          {nonEmptySections.length > 0 ? (
            <div className="qs-v-colophon">
              {nonEmptySections.map((sec, idx) => (
                <div key={sec.id || idx}>
                  <h3>{sec.title}</h3>
                  <ul>
                    {sec.items.map((item, itemIdx) => (
                      <li key={`${item.name}-${itemIdx}`}>
                        <span>{item.name}</span>
                        {item.note && <em>{item.note}</em>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-4 text-xs text-muted">
              <span>尚未填写个人爱好清单（访客不可见此空白区）。</span>
              <button
                type="button"
                onClick={openEditor}
                className="font-mono text-accent hover:underline cursor-pointer"
              >
                + 填写爱好清单
              </button>
            </div>
          )}
        </section>
      )}

      {/* 无障碍灯箱 */}
      <VerticalLightbox
        item={lightboxState?.item ?? null}
        returnFocusTo={lightboxState?.trigger ?? null}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
