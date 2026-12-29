import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeMediaUrl, renderMarkdown } from "../markdown-render.ts";

describe("Markdown 渲染器（公式 / 代码高亮 / 目录 / 安全）", () => {
  it("应正确渲染块级与行内 KaTeX 数学公式，且不误伤代码块里的 $ 符号", () => {
    const md = [
      "行内公式 $G(s) = \\frac{1}{s+1}$。",
      "",
      "$$",
      "\\Phi(s) = \\frac{G(s)}{1 + G(s)H(s)}",
      "$$",
      "",
      "```bash",
      "echo $HOME $USER",
      "```",
      "",
      "今天花了 $100 和 $200，不是公式。",
    ].join("\n");

    const { html } = renderMarkdown(md);
    assert.ok(html.includes('class="math-inline"'));
    assert.ok(html.includes('class="math-block"'));
    assert.ok(html.includes("katex"));
    assert.ok(html.includes("$HOME"));
    assert.ok(html.includes("$100"));
  });

  it("应提取 h2/h3 目录并生成唯一锚点 ID", () => {
    const md = "## 第一节\n\n### 小节 A\n\n## 第一节\n\n#### 四级标题不入目录\n";
    const { html, toc } = renderMarkdown(md);

    assert.equal(toc.length, 3);
    assert.deepEqual(
      toc.map((t) => ({ text: t.text, level: t.level })),
      [
        { text: "第一节", level: 2 },
        { text: "小节 A", level: 3 },
        { text: "第一节", level: 2 },
      ],
    );
    assert.notEqual(toc[0].id, toc[2].id);
    assert.ok(html.includes(`id="${toc[0].id}"`));
    assert.ok(html.includes(`id="${toc[2].id}"`));
  });

  it("应改写仓库相对图片路径并拦截危险协议与原始 script 标签", () => {
    assert.equal(
      normalizeMediaUrl("../../images/public/2026-12/sample-diagram.png"),
      "/api/images/public/2026-12/sample-diagram.png",
    );
    assert.equal(
      normalizeMediaUrl("../../images/private/2026-12/私密图.png"),
      "/api/images/private/2026-12/%E7%A7%81%E5%AF%86%E5%9B%BE.png",
    );
    assert.equal(normalizeMediaUrl("javascript:alert(1)"), "");

    const md = [
      "![示意](../../images/public/2026-12/sample-diagram.png)",
      "",
      "[危险链接](javascript:alert(1))",
      "",
      "<script>alert('xss')</script>",
    ].join("\n");

    const { html } = renderMarkdown(md);
    assert.ok(html.includes('/api/images/public/2026-12/sample-diagram.png'));
    assert.ok(!html.includes("javascript:alert"));
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("&lt;script&gt;"));
  });

  it("应为指定语言的代码块生成 highlight.js 高亮标记与一键复制按钮，并支持高亮批注框", () => {
    const md = [
      "```python",
      "def add(a: int, b: int) -> int:",
      "    return a + b",
      "```",
      "",
      "> [!TIP] 状态观测器的启发",
      "> 真正决定系统走向的是内部状态。",
      "",
      "> 普通引用保持不变",
    ].join("\n");
    const { html } = renderMarkdown(md);
    assert.ok(html.includes('class="hljs language-python"'));
    assert.ok(html.includes("hljs-keyword"));
    assert.ok(html.includes('data-copy-code="true"'));
    assert.ok(html.includes('class="qs-callout qs-callout-tip"'));
    assert.ok(html.includes("状态观测器的启发"));
    assert.ok(html.includes("<blockquote>"));
  });
});
