import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import latex from "highlight.js/lib/languages/latex";
import markdown from "highlight.js/lib/languages/markdown";
import matlab from "highlight.js/lib/languages/matlab";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import shell from "highlight.js/lib/languages/shell";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import katex from "katex";
import { Marked, type Tokens } from "marked";

// 按需静态注册高频语言（各自已内置常用别名：py/js/jsx/ts/tsx/sh/zsh/html/svg/yml/md/cs/c++/rs/tex/txt 等）
const HLJS_LANGUAGES = [
  ["python", python],
  ["c", c],
  ["cpp", cpp],
  ["matlab", matlab],
  ["javascript", javascript],
  ["typescript", typescript],
  ["xml", xml],
  ["css", css],
  ["bash", bash],
  ["shell", shell],
  ["json", json],
  ["yaml", yaml],
  ["sql", sql],
  ["markdown", markdown],
  ["go", go],
  ["rust", rust],
  ["java", java],
  ["csharp", csharp],
  ["diff", diff],
  ["latex", latex],
  ["plaintext", plaintext],
] as const;

for (const [name, language] of HLJS_LANGUAGES) {
  hljs.registerLanguage(name, language);
}
hljs.registerAliases(["plain"], { languageName: "plaintext" });

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocItem[];
}

const CALLOUT_META: Record<string, { label: string; kind: string }> = {
  NOTE: { label: "札记批注", kind: "note" },
  TIP: { label: "思考顿悟", kind: "tip" },
  IMPORTANT: { label: "核心结论", kind: "important" },
  WARNING: { label: "踩坑提醒", kind: "warning" },
  CAUTION: { label: "特别注意", kind: "caution" },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*_~]/g, "")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function slugifyHeading(rawText: string, seen: Map<string, number>): string {
  const plain = stripInlineMarkdown(rawText);
  const base =
    plain
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-") || "section";

  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

/**
 * 将仓库内相对图片路径统一改写为网站图片门卫接口，并拦截危险协议链接。
 */
export function normalizeMediaUrl(rawHref: string | null | undefined): string {
  if (!rawHref) return "";
  const trimmed = rawHref.trim();

  // 将 ../../images/public/... 或 images/private/... 映射为 /api/images/...
  const repoImageMatch = trimmed.match(
    /^(?:\.\.\/|\.\/|\/)*images\/(public|private)\/(.+)$/,
  );
  if (repoImageMatch) {
    const [, visibility, rest] = repoImageMatch;
    const encodedRest = rest
      .split("/")
      .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
      .join("/");
    return `/api/images/${visibility}/${encodedRest}`;
  }

  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    /^https?:\/\//i.test(trimmed) ||
    /^mailto:/i.test(trimmed)
  ) {
    return trimmed;
  }

  return "";
}

function renderKatex(expression: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expression.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      output: "htmlAndMathml",
    });
  } catch {
    return `<code>${escapeHtml(expression)}</code>`;
  }
}

/**
 * 将 Markdown 正文渲染为安全的 HTML，并提取二级/三级标题目录。
 * 支持：GFM 表格/任务列表、KaTeX 数学公式（$...$ 与 $$...$$）、highlight.js 代码高亮与本地图片路径重写。
 */
export function renderMarkdown(markdown: string): RenderedMarkdown {
  const toc: TocItem[] = [];
  const seenHeadingIds = new Map<string, number>();

  const instance = new Marked({
    gfm: true,
    breaks: false,
  });

  // 自定义 KaTeX 块级与行内数学公式扩展（marked 自动跳过代码块与行内代码）
  instance.use({
    extensions: [
      {
        name: "blockMath",
        level: "block",
        start(src: string) {
          return src.match(/\$\$/)?.index;
        },
        tokenizer(src: string) {
          const match = src.match(
            /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$(?:[ \t]*(?:\n|$))/,
          );
          if (!match) return undefined;
          return {
            type: "blockMath",
            raw: match[0],
            text: match[1],
          };
        },
        renderer(token) {
          const expr = typeof token.text === "string" ? token.text : "";
          return `<div class="math-block">${renderKatex(expr, true)}</div>\n`;
        },
      },
      {
        name: "inlineMath",
        level: "inline",
        start(src: string) {
          return src.match(/\$/)?.index;
        },
        tokenizer(src: string) {
          // 跳过 $$ 和空公式；避免把正文里的价格（如 $100 ... $200）误判为公式
          if (!src.startsWith("$") || src.startsWith("$$")) return undefined;
          const match = src.match(
            /^\$(?!\s)((?:\\\$|[^$\n])+?)(?<!\s|\\)\$(?!\d)/,
          );
          if (!match) return undefined;
          return {
            type: "inlineMath",
            raw: match[0],
            text: match[1],
          };
        },
        renderer(token) {
          const expr = typeof token.text === "string" ? token.text : "";
          return `<span class="math-inline">${renderKatex(expr, false)}</span>`;
        },
      },
    ],
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const innerHtml = this.parser.parseInline(tokens);
        const rawText = tokens.map((t) => ("raw" in t ? t.raw : "")).join("");
        const id = slugifyHeading(rawText, seenHeadingIds);

        if (depth === 2 || depth === 3) {
          toc.push({
            id,
            text: stripInlineMarkdown(rawText),
            level: depth,
          });
        }

        return `<h${depth} id="${escapeHtml(id)}"><a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="定位到此小节">#</a>${innerHtml}</h${depth}>\n`;
      },

      blockquote({ tokens }: Tokens.Blockquote) {
        const innerHtml = this.parser.parse(tokens);
        const calloutMatch = innerHtml.match(
          /^\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\n<]*))?(?:\n([\s\S]*?))?<\/p>([\s\S]*)$/i,
        );
        if (!calloutMatch) {
          return `<blockquote>\n${innerHtml}</blockquote>\n`;
        }

        const [, rawType, customTitle, firstParaRest, remainingHtml] =
          calloutMatch;
        const meta =
          CALLOUT_META[rawType.toUpperCase()] ?? CALLOUT_META.NOTE;
        const titleHtml = (customTitle ?? "").trim() || escapeHtml(meta.label);
        const bodyParts: string[] = [];
        if (firstParaRest && firstParaRest.trim()) {
          bodyParts.push(`<p>${firstParaRest.trim()}</p>`);
        }
        if (remainingHtml && remainingHtml.trim()) {
          bodyParts.push(remainingHtml.trim());
        }

        return `<aside class="qs-callout qs-callout-${meta.kind}"><div class="qs-callout-title">${titleHtml}</div>${
          bodyParts.length > 0
            ? `<div class="qs-callout-body">${bodyParts.join("\n")}</div>`
            : ""
        }</aside>\n`;
      },

      code({ text, lang }: Tokens.Code) {
        const cleanLang = (lang ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
        let highlighted: string;

        if (
          !cleanLang ||
          cleanLang === "text" ||
          cleanLang === "plain" ||
          cleanLang === "txt" ||
          cleanLang === "plaintext"
        ) {
          highlighted = escapeHtml(text);
        } else if (hljs.getLanguage(cleanLang)) {
          try {
            highlighted = hljs.highlight(text, {
              language: cleanLang,
              ignoreIllegals: true,
            }).value;
          } catch {
            highlighted = escapeHtml(text);
          }
        } else {
          try {
            highlighted = hljs.highlightAuto(text).value;
          } catch {
            highlighted = escapeHtml(text);
          }
        }

        const headerHtml = `<div class="code-block-header"><span>${escapeHtml(
          cleanLang || "code",
        )}</span><button type="button" class="code-copy-btn" data-copy-code="true">复制代码</button></div>`;

        return `<div class="code-block">${headerHtml}<pre><code class="hljs${cleanLang ? ` language-${escapeHtml(cleanLang)}` : ""}">${highlighted}</code></pre></div>\n`;
      },

      image({ href, title, text }: Tokens.Image) {
        const safeSrc = normalizeMediaUrl(href);
        if (!safeSrc) {
          return `<span>${escapeHtml(text || "[图片链接无效]")}</span>`;
        }
        const safeAlt = escapeHtml(text ?? "");
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        const caption = safeAlt ? `<figcaption>${safeAlt}</figcaption>` : "";
        return `<figure class="article-figure"><img src="${escapeHtml(safeSrc)}" alt="${safeAlt}"${titleAttr} data-zoomable="true" loading="lazy" />${caption}</figure>`;
      },

      link({ href, title, tokens }: Tokens.Link) {
        const safeHref = normalizeMediaUrl(href);
        const label = this.parser.parseInline(tokens);
        if (!safeHref) return label;

        const isExternal = /^https?:\/\//i.test(safeHref);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        const externalAttrs = isExternal
          ? ' target="_blank" rel="noopener noreferrer"'
          : "";
        return `<a href="${escapeHtml(safeHref)}"${titleAttr}${externalAttrs}>${label}</a>`;
      },

      // 转义正文里的原始 HTML 标签，防止脚本注入（XSS）
      html({ text }: Tokens.HTML | Tokens.Tag) {
        return escapeHtml(text);
      },
    },
  });

  const html = instance.parse(markdown.replace(/\r\n/g, "\n"), {
    async: false,
  }) as string;

  return { html, toc };
}
