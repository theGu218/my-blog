# 格物札记

> 兼有公开博客、私人留迹档案、可编辑个人主页与 ChatGPT 受控接入的个人数字家园。

**格物札记**面向五年、十年后的长期回看设计：不依赖任何云数据库，所有文章与配图以纯文本 Markdown（`.md`）保存在你自己的 GitHub 私有仓库中，个人主页配置存为 `content/profile.json`；网站部署在 Vercel，按身份严格隔离“访客视角”与“主人视角”。

---

## 核心特性

* **「手卷 · 竖读」线装书视觉体系（`/`、`/study`、`/moments`、`/projects`）**
  * 右侧常驻 76px「版心」书脊（加载墨线、滚动朱砂墨点与墨迹拖尾、竖排导航、底部朱砂印章「秋水」盖章圆形扩散切换昼夜），移动端 `≤640px` 自动收折为横排顶栏；宣纸纤维 / 暗夜星屑底纹搭配自托管/按需加载思源宋体（`Noto Serif SC`）。
  * **主页（`/`）**：竖排四列大字首屏与序言（含头像失败回退、联系方式与近况）、21:9 扉页动态水墨/星河画幅与下缘斜夹相纸、**无外框双模式 52 周贡献热力图**（带月份轴、方向键逐日焦点、一键切换 GitHub 代码贡献与博客写作足迹）、书房最新落笔与书末双列爱好版权页；主人登录后可直接在主页在线编辑配置与 Giscus 评论参数。
* **经典「双栏个人书房」（`/study`）**
  * 保留原版左侧目录抽屉（正文全文即时搜索、全部札记、★ 特别珍藏、按可见范围筛选、按内容分类、按年份跳转）与右侧横排年份 + 两行预览 + 时间轴/精简列表切换，融入检索细线写出、命中词下划线标示与「随机漫步」旧文跳转。
  * 支持区分**事件确切日期（`eventDate`）**、**模糊发生时间（`eventFuzzyDate`，如“2026 年某个下午”）**与**讲述日期（`toldDate`）**，不把模糊回忆强行填成 1 月 1 日或讲述日。
* **「浮光」纸条流（`/moments`）与「多宝格」项目陈列（`/projects`）**
  * 浮光支持随手记短念头与直接粘贴截图（存为 `content/moments.json`，支持公开 / 私密隔离，私密签盖朱砂「私」印）。
  * 项目页采用无圆角共享细线格壁多宝格陈列，支持上传封面 / 波形图、状态印签并关联站内复盘札记。
* **沉浸式阅读增强与双重视角隔离**
  * 文章阅读页内置顶部极细阅读进度条、代码块一键复制、正文图片点击高清灯箱放大、Markdown 高亮批注框（`> [!NOTE]` / `[!TIP]` / `[!WARNING]`）、相邻上下篇导航，以及仅对公开文章开启的零数据库 Giscus 表情共鸣与评论区。
  * **访客（未登录）**：仅见公开文章、公开浮光、公开图片与非空公开主页信息；直访私密文章返回 `404`，直访私密图片返回 `401`。
  * **主人（GitHub 一键登录）**：支持在顶栏一键切换「主人视角 / 游客视角」预览，内置电脑端左右分栏 Markdown 写作台（支持 KaTeX 数学公式、`highlight.js` 代码高亮、直接粘贴截图上传）。
* **ChatGPT 普通 Chat 受控留迹接入（`/api/mcp`）**
  * 内置无状态 **OAuth 2.1 + PKCE + 动态客户端注册**（仅放行 ChatGPT / OpenAI 官方 HTTPS 回调域名，复用你的 GitHub 站长登录验证身份）。
  * 仅暴露 4 个受控工具：`search_posts`（正文全文 + 年份 + 那年今日）、`get_post`（单篇原文）、`create_draft`、`save_private_post`（强制主人确认、防同名覆盖、幂等防重复写入、写后读回核对）；服务端不提供公开发布、删除或覆盖能力。

---

## 内容仓库目录约定（`my-blog-content`）

```text
my-blog-content/
├── content/
│   ├── profile.json  # 网站名称、署名、项目、爱好与个人主页配置
│   ├── moments.json  # 浮光短动态记录（支持公开与私密隔离）
│   ├── public/       # 公开文章（访客可见）
│   ├── private/      # 私密文章与 ChatGPT 留迹（仅主人可见）
│   └── drafts/       # 草稿（仅主人可见）
└── images/
    ├── public/       # 公开文章配图与公开头像（按 YYYY-MM 归档）
    └── private/      # 私密文章配图（仅主人登录后经门卫接口加载）
```

单篇 `.md` 文章头部格式示例（新增字段全部可选，100% 兼容旧文章）：

```markdown
---
title: 邂逅 GPT 的那个下午
date: 2026-12-27
eventFuzzyDate: 2026 年某个下午
toldDate: 2026-12-27
source: chatgpt
starred: true
category: 留迹
tags: [第一次, 回忆]
summary: 记下第一次打招呼时的那份感动。
---

正文内容……
```

---

## 本地运行与测试

1. 安装依赖：
   ```bash
   npm install
   ```
2. （可选）如需本地测试登录或对接正式仓库，复制 `.env.example` 为 `.env.local` 并填入凭证（`.env.local` 已被 `.gitignore` 忽略）。
3. 启动开发服务：
   ```bash
   npm run dev
   ```
4. 运行全套自动化验证：
   ```bash
   npm test
   npx --no-install tsc --noEmit
   npm run lint
   npm run build
   ```

---

## Vercel 部署与 ChatGPT 接入指南

### 环境变量清单（Vercel Settings → Environment Variables）

| 变量名 | 说明 |
| :--- | :--- |
| `CONTENT_STORAGE_MODE` | 填 `github` |
| `GITHUB_OWNER` | GitHub 用户名（如 `theGu218`） |
| `GITHUB_CONTENT_REPO` | 私有内容仓库名（如 `my-blog-content`） |
| `GITHUB_TOKEN` | 仅授权给内容仓库 `Contents: Read and write` 的细粒度 Token |
| `GITHUB_CLIENT_ID` | GitHub OAuth App 的 Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App 的 Client Secret |
| `ADMIN_GITHUB_LOGIN` | 允许登录的唯一站长 GitHub 用户名 |
| `SESSION_SECRET` | 32 位以上随机长字符串（同时用于签发 OAuth 令牌） |
| `NEXT_PUBLIC_SITE_URL` | 正式网址（如 `https://myblog-kappa-two.vercel.app`，末尾不加 `/`） |
| `MCP_TOKEN_VERSION` | *（可选，默认 `1`）* 改为 `2`、`3`… 并重新部署即可一键吊销所有 ChatGPT 授权令牌 |
| `MCP_CONTENT_PREFIX` | *（可选，默认空）* 设为子目录名（如 `sandbox-mcp-test`）可临时将 MCP 切回隔离沙盒 |

### 在 ChatGPT 中连接格物札记

1. 打开网页版 ChatGPT → **插件 → 添加 → 添加自定义 MCP 服务器**。
2. 服务器 URL 填写 `https://你的正式网址/api/mcp`，身份验证选择 **`OAuth`**。
3. 创建并安装后，在弹出的中文授权页使用你的 GitHub 站长账号确认授权即可在网页端与手机端普通 Chat 中通过 `@格物札记` 收藏手记或检索往事。

## 日常维护提醒

* **一键吊销 ChatGPT 授权**：如不再需要连接或怀疑凭证风险，在 Vercel 将 `MCP_TOKEN_VERSION` 从 `1` 改为 `2` 并重新部署，所有旧授权令牌立刻失效。
* **定期离线备份**：定期在电脑对 `my-blog-content` 执行 `git pull`，即可在本地保留完整的纯文本与配图备份。
* **Token 到期续期**：GitHub 细粒度 Token 到期前重新生成一把只授权内容仓库的新 Token 替换 Vercel 里的 `GITHUB_TOKEN` 即可。
