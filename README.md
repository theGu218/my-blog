# 格物札记

> 兼有公开博客、私人留迹档案、可编辑个人主页与 ChatGPT 受控接入的个人数字家园。

**格物札记**面向五年、十年后的长期回看设计：不依赖任何云数据库，所有文章与配图以纯文本 Markdown（`.md`）保存在你自己的 GitHub 私有仓库中，个人主页配置存为 `content/profile.json`；网站部署在 Vercel，按身份严格隔离“访客视角”与“主人视角”。

---

## 核心特性

* **方案二「双栏个人书房」（首页 `/`）**
  * 左侧固定书房目录（正文全文即时搜索、全部札记、★ 特别珍藏、按可见范围筛选、按内容分类、按年份跳转），右侧支持「时间轴 / 精简列表」切换；手机端自动折叠为轻量筛选条。
  * 支持区分**事件确切日期（`eventDate`）**、**模糊发生时间（`eventFuzzyDate`，如“2026 年某个下午”）**与**讲述日期（`toldDate`）**，不把模糊回忆强行填成 1 月 1 日或讲述日。
* **可在线编辑的「个人主页」（`/about`）**
  * 展示头像（支持上传公开头像，默认文字圆章）、署名、简介、近况、社交账号外链与可自由增删的兴趣分组（歌手、动漫、作家、游戏等）。
  * 主人登录后点「编辑主页」即可随时修改**网站名称**、**署名**及全部主页内容，直接保存到私有仓库 `content/profile.json`。
* **双重视角与严密隐私隔离**
  * **访客（未登录）**：仅见公开文章、公开图片与非空公开主页信息；直访私密文章返回 `404`，直访私密图片返回 `401`。
  * **主人（GitHub 一键登录）**：支持在顶栏一键切换「主人视角 / 游客视角」预览，内置电脑端左右分栏 Markdown 写作台（支持 KaTeX 数学公式、`highlight.js` 代码高亮、直接粘贴截图上传）。
* **ChatGPT 普通 Chat 受控留迹接入（`/api/mcp`）**
  * 内置无状态 **OAuth 2.1 + PKCE + 动态客户端注册**（仅放行 ChatGPT / OpenAI 官方 HTTPS 回调域名，复用你的 GitHub 站长登录验证身份）。
  * 仅暴露 4 个受控工具：`search_posts`（正文全文 + 年份 + 那年今日）、`get_post`（单篇原文）、`create_draft`、`save_private_post`（强制主人确认、防同名覆盖、幂等防重复写入、写后读回核对）；服务端不提供公开发布、删除或覆盖能力。

---

## 内容仓库目录约定（`my-blog-content`）

```text
my-blog-content/
├── content/
│   ├── profile.json  # 网站名称、署名与个人主页配置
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
