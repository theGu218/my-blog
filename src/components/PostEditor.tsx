"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bold,
  Code2,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  PenLine,
  Quote,
  Save,
  Sigma,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Post, PostVisibility } from "@/lib/content";
import {
  formatFileSize,
  prepareImageForUpload,
} from "@/lib/client-image-compress";
import { renderMarkdown } from "@/lib/markdown-render";

interface PostEditorProps {
  initialPost?: Post | null;
  existingCategories: string[];
  todayDate: string;
}

type ViewMode = "split" | "write" | "preview";

interface LocalDraft {
  title: string;
  slug: string;
  date: string;
  category: string;
  tagsInput: string;
  summary: string;
  eventDate: string;
  eventFuzzyDate: string;
  toldDate: string;
  starred: boolean;
  visibility: PostVisibility;
  content: string;
  savedAt: number;
}

const DRAFT_STORAGE_PREFIX = "qiushui-editor-draft:";
const DRAFT_CHANGE_EVENT = "qiushui-editor-draft-change";
const DRAFT_AUTOSAVE_DELAY_MS = 800;

function getDraftStorageKey(
  origin: { slug: string; visibility: PostVisibility } | null,
): string {
  return `${DRAFT_STORAGE_PREFIX}${origin ? `${origin.visibility}:${origin.slug}` : "__new__"}`;
}

function getServerDraftSnapshot(): string | null {
  return null;
}

function readRawLocalDraft(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalDraft(key: string, draft: LocalDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
    window.dispatchEvent(new CustomEvent<string>(DRAFT_CHANGE_EVENT, { detail: key }));
  } catch {
    // 忽略隐私模式或本地存储容量受限异常
  }
}

function removeLocalDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    window.dispatchEvent(new CustomEvent<string>(DRAFT_CHANGE_EVENT, { detail: key }));
  } catch {
    // 忽略本地存储访问异常
  }
}

function parseLocalDraft(raw: string | null): LocalDraft | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const obj = data as Record<string, unknown>;
    if (
      typeof obj.title !== "string" ||
      typeof obj.slug !== "string" ||
      typeof obj.date !== "string" ||
      typeof obj.category !== "string" ||
      typeof obj.tagsInput !== "string" ||
      typeof obj.summary !== "string" ||
      typeof obj.eventDate !== "string" ||
      typeof obj.eventFuzzyDate !== "string" ||
      typeof obj.toldDate !== "string" ||
      typeof obj.starred !== "boolean" ||
      (obj.visibility !== "public" &&
        obj.visibility !== "private" &&
        obj.visibility !== "draft") ||
      typeof obj.content !== "string" ||
      typeof obj.savedAt !== "number" ||
      !Number.isFinite(obj.savedAt)
    ) {
      return null;
    }
    return {
      title: obj.title,
      slug: obj.slug,
      date: obj.date,
      category: obj.category,
      tagsInput: obj.tagsInput,
      summary: obj.summary,
      eventDate: obj.eventDate,
      eventFuzzyDate: obj.eventFuzzyDate,
      toldDate: obj.toldDate,
      starred: obj.starred,
      visibility: obj.visibility,
      content: obj.content,
      savedAt: obj.savedAt,
    };
  } catch {
    return null;
  }
}

function isDraftDifferentFromBaseline(
  draft: LocalDraft,
  baseline: Omit<LocalDraft, "savedAt">,
): boolean {
  return (
    draft.title !== baseline.title ||
    draft.slug !== baseline.slug ||
    draft.date !== baseline.date ||
    draft.category !== baseline.category ||
    draft.tagsInput !== baseline.tagsInput ||
    draft.summary !== baseline.summary ||
    draft.eventDate !== baseline.eventDate ||
    draft.eventFuzzyDate !== baseline.eventFuzzyDate ||
    draft.toldDate !== baseline.toldDate ||
    draft.starred !== baseline.starred ||
    draft.visibility !== baseline.visibility ||
    draft.content !== baseline.content
  );
}

function formatDraftTime(timestamp: number): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return "--:--";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function suggestSlugFromTitle(date: string, title: string): string {
  const cleaned = title
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "")
    .replace(/\.+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  if (!cleaned) return "";
  return date ? `${date}-${cleaned}` : cleaned;
}

const VISIBILITY_OPTIONS: {
  value: PostVisibility;
  label: string;
  hint: string;
}[] = [
  { value: "draft", label: "草稿", hint: "仅自己可见" },
  { value: "private", label: "私密", hint: "仅自己可见" },
  { value: "public", label: "公开", hint: "访客可见" },
];

/**
 * 电脑端左右分栏 Markdown 写作台：
 * 左侧专注写作，右侧实时渲染数学公式、代码高亮与配图，支持选择/粘贴/拖拽传图及 Ctrl+S 保存。
 */
export function PostEditor({
  initialPost,
  existingCategories,
  todayDate,
}: PostEditorProps) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 已保存到仓库中的原位置，用于支持跨状态移动与重命名
  const [savedOrigin, setSavedOrigin] = useState<{
    slug: string;
    visibility: PostVisibility;
  } | null>(
    initialPost
      ? { slug: initialPost.slug, visibility: initialPost.visibility }
      : null,
  );

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [slug, setSlug] = useState(initialPost?.slug ?? "");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(
    Boolean(initialPost?.slug),
  );
  const [date, setDate] = useState(initialPost?.date || todayDate);
  const [category, setCategory] = useState(initialPost?.category ?? "思考");
  const [tagsInput, setTagsInput] = useState(
    initialPost?.tags.join(", ") ?? "",
  );
  const [summary, setSummary] = useState(initialPost?.summary ?? "");
  const [eventDate, setEventDate] = useState(initialPost?.eventDate ?? "");
  const [eventFuzzyDate, setEventFuzzyDate] = useState(
    initialPost?.eventFuzzyDate ?? "",
  );
  const [toldDate, setToldDate] = useState(initialPost?.toldDate ?? "");
  const initialSource = initialPost?.source;
  const initialIdempotencyKey = initialPost?.idempotencyKey;
  const [starred, setStarred] = useState(Boolean(initialPost?.starred));
  const [visibility, setVisibility] = useState<PostVisibility>(
    initialPost?.visibility ?? "private",
  );
  const [content, setContent] = useState(initialPost?.content ?? "");

  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [draftPromptDismissed, setDraftPromptDismissed] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    viewHref?: string;
  } | null>(null);

  const draftKey = getDraftStorageKey(savedOrigin);

  const initialBaseline = useMemo<Omit<LocalDraft, "savedAt">>(
    () => ({
      title: initialPost?.title ?? "",
      slug: initialPost?.slug ?? "",
      date: initialPost?.date || todayDate,
      category: initialPost?.category ?? "思考",
      tagsInput: initialPost?.tags.join(", ") ?? "",
      summary: initialPost?.summary ?? "",
      eventDate: initialPost?.eventDate ?? "",
      eventFuzzyDate: initialPost?.eventFuzzyDate ?? "",
      toldDate: initialPost?.toldDate ?? "",
      starred: Boolean(initialPost?.starred),
      visibility: initialPost?.visibility ?? "private",
      content: initialPost?.content ?? "",
    }),
    [initialPost, todayDate],
  );

  const subscribeDraftStore = useCallback(
    (onStoreChange: () => void) => {
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === draftKey) onStoreChange();
      };
      const onDraftChange = (e: Event) => {
        if ((e as CustomEvent<string>).detail === draftKey) onStoreChange();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(DRAFT_CHANGE_EVENT, onDraftChange);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(DRAFT_CHANGE_EVENT, onDraftChange);
      };
    },
    [draftKey],
  );

  const getDraftSnapshot = useCallback(
    () => readRawLocalDraft(draftKey),
    [draftKey],
  );

  const rawLocalDraft = useSyncExternalStore(
    subscribeDraftStore,
    getDraftSnapshot,
    getServerDraftSnapshot,
  );

  const storedDraft = useMemo(
    () => parseLocalDraft(rawLocalDraft),
    [rawLocalDraft],
  );

  const recoverableDraft =
    !dirty &&
    !draftPromptDismissed &&
    storedDraft &&
    isDraftDifferentFromBaseline(storedDraft, initialBaseline)
      ? storedDraft
      : null;

  const handleRestoreDraft = () => {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    setSlug(recoverableDraft.slug);
    setSlugManuallyEdited(
      Boolean(
        savedOrigin ||
          (recoverableDraft.slug &&
            recoverableDraft.slug !==
              suggestSlugFromTitle(
                recoverableDraft.date,
                recoverableDraft.title,
              )),
      ),
    );
    setDate(recoverableDraft.date);
    setCategory(recoverableDraft.category);
    setTagsInput(recoverableDraft.tagsInput);
    setSummary(recoverableDraft.summary);
    setEventDate(recoverableDraft.eventDate);
    setEventFuzzyDate(recoverableDraft.eventFuzzyDate);
    setToldDate(recoverableDraft.toldDate);
    setStarred(recoverableDraft.starred);
    setVisibility(recoverableDraft.visibility);
    setContent(recoverableDraft.content);
    setDirty(true);
    setDraftPromptDismissed(true);
  };

  const handleDiscardDraft = () => {
    removeLocalDraft(draftKey);
    setDraftPromptDismissed(true);
  };

  const deferredContent = useDeferredValue(content);

  const previewHtml = useMemo(() => {
    if (!deferredContent.trim()) return "";
    return renderMarkdown(deferredContent).html;
  }, [deferredContent]);

  const wordCount = useMemo(() => {
    const cjk = (content.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const latin = (
      content.replace(/[\u4e00-\u9fff]/g, " ").match(/[a-zA-Z0-9]+/g) ?? []
    ).length;
    return cjk + latin;
  }, [content]);

  const hasPrivateImageInPublicPost =
    visibility === "public" && content.includes("images/private/");

  // 标题变更时自动为新文章生成建议 slug
  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    setDirty(true);
    if (!slugManuallyEdited) {
      setSlug(suggestSlugFromTitle(date, nextTitle));
    }
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setDirty(true);
    if (!slugManuallyEdited && title.trim()) {
      setSlug(suggestSlugFromTitle(nextDate, title));
    }
  };

  const insertAtCursor = useCallback(
    (before: string, after = "", placeholder = "") => {
      const el = textareaRef.current;
      if (!el) {
        setContent((prev) => `${prev}${before}${placeholder}${after}`);
        setDirty(true);
        return;
      }

      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = content.slice(start, end) || placeholder;
      const nextValue =
        content.slice(0, start) + before + selected + after + content.slice(end);

      setContent(nextValue);
      setDirty(true);

      requestAnimationFrame(() => {
        el.focus();
        const cursorStart = start + before.length;
        el.setSelectionRange(cursorStart, cursorStart + selected.length);
      });
    },
    [content],
  );

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (!title.trim()) {
      setFeedback({ type: "error", text: "请先填写文章标题。" });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          slug: slug.trim() || undefined,
          date: date.trim(),
          category: category.trim() || "随笔",
          tags: tagsInput,
          summary: summary.trim(),
          eventDate: eventDate.trim() || undefined,
          eventFuzzyDate: eventFuzzyDate.trim() || undefined,
          toldDate: toldDate.trim() || undefined,
          starred,
          source: initialSource,
          idempotencyKey: initialIdempotencyKey,
          visibility,
          content,
          previousSlug: savedOrigin?.slug,
          previousVisibility: savedOrigin?.visibility,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        post?: Post;
        error?: string;
      };

      if (!res.ok || !json.post) {
        setFeedback({
          type: "error",
          text: json.error ?? "保存失败，请检查输入后重试。",
        });
        setSaving(false);
        return;
      }

      const saved = json.post;
      const previousDraftKey = getDraftStorageKey(savedOrigin);
      const nextOrigin = { slug: saved.slug, visibility: saved.visibility };
      const nextDraftKey = getDraftStorageKey(nextOrigin);
      removeLocalDraft(previousDraftKey);
      if (nextDraftKey !== previousDraftKey) {
        removeLocalDraft(nextDraftKey);
      }

      setSlug(saved.slug);
      setSlugManuallyEdited(true);
      setSavedOrigin(nextOrigin);
      setDirty(false);
      setDraftPromptDismissed(true);
      setFeedback({
        type: "success",
        text: `已保存为「${
          saved.visibility === "public"
            ? "公开"
            : saved.visibility === "private"
              ? "私密"
              : "草稿"
        }」`,
        viewHref: `/posts/${encodeURIComponent(saved.slug)}`,
      });

      // 同步浏览器地址栏，刷新页面也能保持在当前文章
      window.history.replaceState(
        null,
        "",
        `/admin/editor?slug=${encodeURIComponent(saved.slug)}&visibility=${saved.visibility}`,
      );
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，保存失败。" });
    } finally {
      setSaving(false);
    }
  }, [
    saving,
    title,
    slug,
    date,
    category,
    tagsInput,
    summary,
    eventDate,
    eventFuzzyDate,
    toldDate,
    starred,
    initialSource,
    initialIdempotencyKey,
    visibility,
    content,
    savedOrigin,
    router,
  ]);

  // Ctrl+S / Cmd+S 快捷保存
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  // 未保存离开提醒：阻止误关标签页或误刷新
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // 本地自动草稿防抖备份（仅在存在未保存修改时落盘）
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      writeLocalDraft(draftKey, {
        title,
        slug,
        date,
        category,
        tagsInput,
        summary,
        eventDate,
        eventFuzzyDate,
        toldDate,
        starred,
        visibility,
        content,
        savedAt: Date.now(),
      });
    }, DRAFT_AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    dirty,
    draftKey,
    title,
    slug,
    date,
    category,
    tagsInput,
    summary,
    eventDate,
    eventFuzzyDate,
    toldDate,
    starred,
    visibility,
    content,
  ]);

  // 上传图片（先在浏览器无感压缩大图为高清 WebP；公开文章存 public，私密/草稿自动存 private 隔离）
  const uploadImageFile = useCallback(
    async (file: File) => {
      setUploading(true);
      setFeedback(null);
      try {
        const prepared = await prepareImageForUpload(file);
        const imageVisibility = visibility === "public" ? "public" : "private";
        const formData = new FormData();
        formData.append("file", prepared.file);
        formData.append("visibility", imageVisibility);

        const res = await fetch("/api/admin/images", {
          method: "POST",
          body: formData,
        });
        const json = (await res.json()) as {
          ok?: boolean;
          markdownPath?: string;
          error?: string;
        };

        if (!res.ok || !json.markdownPath) {
          setFeedback({
            type: "error",
            text: json.error ?? "图片上传失败。",
          });
          return;
        }

        const alt =
          file.name.replace(/\.[^.]+$/, "").trim() || "插图";
        insertAtCursor(`\n![${alt}](${json.markdownPath})\n`);
        const compressNote = prepared.compressed
          ? `（已高清压缩 ${formatFileSize(prepared.originalBytes)} → ${formatFileSize(prepared.finalBytes)}）`
          : "";
        setFeedback({
          type: "success",
          text: `图片已上传至${imageVisibility === "public" ? "公开" : "私密"}图片库并插入正文${compressNote}。`,
        });
      } catch (err) {
        setFeedback({
          type: "error",
          text: err instanceof Error ? err.message : "网络异常，图片上传失败。",
        });
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [visibility, insertAtCursor],
  );

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void uploadImageFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      e.preventDefault();
      void uploadImageFile(file);
    }
  };

  const handleTextareaKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.key === "Tab") {
      e.preventDefault();
      insertAtCursor("  ");
    }
  };

  const handleDelete = async () => {
    if (!savedOrigin || deleting) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/posts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(savedOrigin),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "删除失败。" });
        setDeleting(false);
        return;
      }
      removeLocalDraft(getDraftStorageKey(savedOrigin));
      setDirty(false);
      router.push("/admin");
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "网络异常，删除失败。" });
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部细线操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            返回总目
          </Link>
          <span className="font-mono text-xs text-ink-muted/50">/</span>
          <span className="font-serif text-sm font-semibold text-foreground">
            {savedOrigin ? "续写旧篇" : "落笔新篇"}
          </span>
          {dirty && (
            <span className="font-mono text-xs text-accent">· 未保存</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* 可见范围三段纯文字底线切换 */}
          <div
            role="radiogroup"
            aria-label="文章可见范围"
            className="inline-flex items-center gap-3.5 font-mono text-xs"
          >
            {VISIBILITY_OPTIONS.map((opt) => {
              const active = visibility === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={opt.hint}
                  onClick={() => {
                    setVisibility(opt.value);
                    setDirty(true);
                  }}
                  className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                    active
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {savedOrigin && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              删除
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 bg-accent px-4 py-1.5 font-serif text-xs font-medium tracking-wider text-background transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "落印中…" : "保存"}
          </button>
        </div>
      </div>

      {/* 本地自动草稿恢复提示条 */}
      {recoverableDraft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-accent bg-surface/60 px-4 py-2 text-xs text-foreground"
        >
          <span className="font-serif text-ink-muted">
            检测到未保存的本地草稿（
            <span className="font-mono text-foreground">
              {formatDraftTime(recoverableDraft.savedAt)}
            </span>
            ）
          </span>
          <div className="flex items-center gap-4 font-mono text-xs">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="border-b border-accent pb-0.5 font-medium text-accent transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              恢复草稿
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="border-b border-transparent pb-0.5 text-ink-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              丢弃
            </button>
          </div>
        </div>
      )}

      {/* 删除二次确认条 */}
      {confirmDelete && savedOrigin && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-red-600 bg-surface/70 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          <span>
            确认永久删除「{title || savedOrigin.slug}」？（文件将从仓库移除）
          </span>
          <div className="flex items-center gap-3 font-mono">
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="bg-red-700 px-3 py-1 text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {deleting ? "删除中…" : "确认删除"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
              className="border-b border-transparent pb-0.5 text-ink-muted hover:border-line-strong hover:text-foreground cursor-pointer"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 保存或上传反馈条 */}
      {feedback && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 border-l-2 bg-surface/60 px-4 py-2 text-xs ${
            feedback.type === "success"
              ? "border-accent text-accent"
              : "border-red-600 text-red-700 dark:text-red-300"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.viewHref && (
            <Link
              href={feedback.viewHref}
              className="font-mono underline underline-offset-4"
            >
              打开阅读页查看 →
            </Link>
          )}
        </div>
      )}

      {/* 公开文章引用私密图片的贴心提醒 */}
      {hasPrivateImageInPublicPost && (
        <div className="border-l-2 border-amber-500 bg-surface/60 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
          提示：正文里引用了私密图片目录（<code className="font-mono">images/private/</code>），公开后未登录访客将无法加载该图；如需对外展示，请在「公开」状态下重新上传该图片。
        </div>
      )}

      {/* 宣纸扉头元信息区（去厚框，纯细底线直接落纸） */}
      <div className="space-y-4">
        <input
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="在此落笔标题…"
          aria-label="文章标题"
          className="w-full border-b border-border bg-transparent pb-2.5 font-serif text-2xl font-semibold tracking-wide text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none sm:text-3xl"
        />

        <div className="grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="font-mono text-[11px] text-ink-muted">
              文件标识（网址路径）
            </span>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugManuallyEdited(true);
                setDirty(true);
              }}
              placeholder="例如 2026-12-17-随思"
              className="w-full border-b border-border bg-transparent py-1 font-mono text-xs text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="font-mono text-[11px] text-ink-muted">日期</span>
            <input
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full border-b border-border bg-transparent py-1 font-mono text-xs text-foreground focus:border-accent focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="font-mono text-[11px] text-ink-muted">分类</span>
            <input
              type="text"
              list="gewu-categories"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setDirty(true);
              }}
              placeholder="思考 / 随笔 / 笔记"
              className="w-full border-b border-border bg-transparent py-1 text-xs text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
            />
            <datalist id="gewu-categories">
              {existingCategories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </label>

          <label className="space-y-1">
            <span className="font-mono text-[11px] text-ink-muted">
              标签（逗号分隔）
            </span>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => {
                setTagsInput(e.target.value);
                setDirty(true);
              }}
              placeholder="控制论, 随笔"
              className="w-full border-b border-border bg-transparent py-1 text-xs text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-mono text-[11px] text-ink-muted">
            摘要（可留空，留空则自动截取正文开头）
          </span>
          <input
            type="text"
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              setDirty(true);
            }}
            placeholder="一两句话概括这篇札记的核心想法…"
            className="w-full border-b border-border bg-transparent py-1 text-xs text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
          />
        </label>

        {/* 可选档案时间与珍藏设置 */}
        <details
          open={Boolean(eventDate || eventFuzzyDate || toldDate || starred)}
          className="pt-1 text-xs"
        >
          <summary className="cursor-pointer select-none font-mono text-[11px] text-ink-muted hover:text-foreground">
            记忆时间与珍藏标记（可选 · 区分事件发生日与讲述日）
          </summary>
          <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-ink-muted">
                事件确切日期
              </span>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => {
                  setEventDate(e.target.value);
                  setDirty(true);
                }}
                className="w-full border-b border-border bg-transparent py-1 font-mono text-xs text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] text-ink-muted">
                模糊发生时间（如 2026 年某个下午）
              </span>
              <input
                type="text"
                value={eventFuzzyDate}
                onChange={(e) => {
                  setEventFuzzyDate(e.target.value);
                  setDirty(true);
                }}
                placeholder="只记得大致时段时填写"
                className="w-full border-b border-border bg-transparent py-1 text-xs text-foreground placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] text-ink-muted">
                讲述 / 回忆日期
              </span>
              <input
                type="date"
                value={toldDate}
                onChange={(e) => {
                  setToldDate(e.target.value);
                  setDirty(true);
                }}
                className="w-full border-b border-border bg-transparent py-1 font-mono text-xs text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex items-center gap-2 self-end pb-1 cursor-pointer text-foreground">
              <input
                type="checkbox"
                checked={starred}
                onChange={(e) => {
                  setStarred(e.target.checked);
                  setDirty(true);
                }}
                className="accent-accent"
              />
              <span className="font-serif text-xs">★ 标记为特别珍藏</span>
            </label>
          </div>
        </details>
      </div>

      {/* 极简细线工具栏 + 双页视图切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            title="插入二级标题"
            onClick={() => insertAtCursor("\n## ", "", "小节标题")}
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Heading2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">标题</span>
          </button>
          <button
            type="button"
            title="加粗"
            onClick={() => insertAtCursor("**", "**", "重点文字")}
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Bold className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="引用"
            onClick={() => insertAtCursor("\n> ", "", "引用内容")}
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Quote className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="插入高亮思考批注框"
            onClick={() =>
              insertAtCursor("\n> [!TIP] 思考批注\n> ", "\n", "写下核心顿悟或踩坑小结")
            }
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <span>批注</span>
          </button>
          <button
            type="button"
            title="插入代码块"
            onClick={() =>
              insertAtCursor("\n```python\n", "\n```\n", "# 在此粘贴代码")
            }
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">代码</span>
          </button>
          <button
            type="button"
            title="插入块级数学公式"
            onClick={() =>
              insertAtCursor("\n$$\n", "\n$$\n", "G(s) = \\frac{1}{s + 1}")
            }
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">公式</span>
          </button>
          <span className="mx-1 h-3.5 w-px bg-border" aria-hidden="true" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadImageFile(file);
            }}
          />
          <button
            type="button"
            disabled={uploading}
            title="上传图片（也支持直接粘贴截图或拖入编辑区）"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:text-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? "上传中…" : "上传图片"}</span>
          </button>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs text-ink-muted">
          <span className="hidden md:inline">{wordCount} 字</span>
          <div className="inline-flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewMode("write")}
              title="仅写作"
              className={`inline-flex items-center gap-1 border-b pb-0.5 transition-colors cursor-pointer ${
                viewMode === "write"
                  ? "border-accent font-semibold text-foreground"
                  : "border-transparent text-ink-muted hover:text-foreground"
              }`}
            >
              <PenLine className="h-3 w-3" aria-hidden="true" />
              写作
            </button>
            <button
              type="button"
              onClick={() => setViewMode("split")}
              title="左右双页"
              className={`hidden items-center gap-1 border-b pb-0.5 transition-colors lg:inline-flex cursor-pointer ${
                viewMode === "split"
                  ? "border-accent font-semibold text-foreground"
                  : "border-transparent text-ink-muted hover:text-foreground"
              }`}
            >
              <Columns2 className="h-3 w-3" aria-hidden="true" />
              双页
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              title="仅预览"
              className={`inline-flex items-center gap-1 border-b pb-0.5 transition-colors cursor-pointer ${
                viewMode === "preview"
                  ? "border-accent font-semibold text-foreground"
                  : "border-transparent text-ink-muted hover:text-foreground"
              }`}
            >
              <Eye className="h-3 w-3" aria-hidden="true" />
              预览
            </button>
          </div>
        </div>
      </div>

      {/* 摊开式宣纸左右双页稿纸（中缝 1px 细线，无厚重卡片边框） */}
      <div
        className={`-mt-5 grid border-b border-border ${
          viewMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* 左页：专注 Markdown 落笔 */}
        {viewMode !== "preview" && (
          <div
            className={`flex flex-col ${
              viewMode === "split" ? "lg:border-r lg:border-border" : ""
            }`}
          >
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setDirty(true);
              }}
              onPaste={handlePaste}
              onDrop={handleDrop}
              onKeyDown={handleTextareaKeyDown}
              placeholder="在此静心落笔（支持 Markdown、$行内公式$、$$公式块$$、代码块；可直接 Ctrl+V 粘贴截图上传，Ctrl+S 保存）…"
              aria-label="文章正文 Markdown"
              className="min-h-[540px] w-full flex-1 resize-y bg-transparent py-5 pr-5 pl-1 font-mono text-sm leading-7 text-foreground placeholder:text-ink-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
            />
          </div>
        )}

        {/* 右页：实时成稿预览 */}
        {viewMode !== "write" && (
          <div
            className={`min-h-[540px] overflow-y-auto py-5 ${
              viewMode === "split" ? "lg:pl-7 lg:pr-2" : "px-1"
            }`}
          >
            {previewHtml ? (
              <div
                className="prose-gewu"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <p className="py-16 text-center font-serif text-sm text-ink-muted/70">
                右页实时成稿：在左页落笔 Markdown，公式、代码块与配图将同步呈现。
              </p>
            )}
          </div>
        )}
      </div>

      <p className="text-right font-mono text-[11px] text-ink-muted">
        Ctrl+S 保存 · Tab 缩进 · 直接粘贴或拖入图片自动上传（支持原图无感高清压缩）
      </p>
    </div>
  );
}
