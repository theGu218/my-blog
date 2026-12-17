# 格物札记

> 记录思考的过程，留给五年、十年后的自己。

**格物札记**是面向长期留存设计的极简个人博客系统：不依赖任何云数据库，所有文章与配图全部以纯文本 Markdown（`.md`）与普通图片文件保存在你自己的 GitHub 私有仓库中；网站部署在 Vercel，按身份严格隔离“访客视角”与“主人视角”。

---

## 核心特性

* **双重视角与严密隔离**
  * **访客（未登录）**：仅能看到 `公开` 文章与公开图片；界面不显示任何后台/登录按钮；直访私密文章网址返回 `404`，直访私密图片返回 `401`。
  * **主人（GitHub 一键登录）**：仅限环境变量 `ADMIN_GITHUB_LOGIN` 指定的唯一 GitHub 账号进入；登录后可浏览全部文章（公开 / 私密 / 草稿），并在内置的电脑端左右分栏写作台直接编辑、上传图片、切换状态或删除。
* **十年可读的内容结构**
  * 无数据库锁死，文章正文全为标准 Markdown，配图采用相对路径（`../../images/...`），即使不用网站，直接用 VS Code / Obsidian 也能原样打开阅读。
* **面向思考与工科笔记的阅读体验**
  * 简单朴素纸墨风格，支持白天 / 黑夜切换并记住偏好；内置 KaTeX 数学公式（`$...$` / `$$...$$`）、`highlight.js` 代码语法高亮、自动提取目录、按年份归档与站内实时搜索。

---

## 内容仓库目录约定（`my-blog-content`）

```text
my-blog-content/
├── content/
│   ├── public/     # 公开文章（访客可见）
│   ├── private/    # 私密文章（仅主人登录后可见）
│   └── drafts/     # 草稿（仅主人登录后可见）
└── images/
    ├── public/     # 公开文章配图（按 YYYY-MM 归档）
    └── private/    # 私密文章配图（仅主人登录后经门卫接口加载）
```

单篇 `.md` 文章头部格式示例：

```markdown
---
title: 文章标题
date: 2026-12-17
category: 思考
tags: [控制论, 随笔]
summary: 一两句话摘要（可留空，留空时自动截取正文开头）
---

正文内容……
```

---

## 本地运行与测试

1. 安装依赖：
   ```bash
   npm install
   ```
2. （可选）如需在本地测试 GitHub 一键登录或对接正式内容仓库，复制 `.env.example` 为 `.env.local` 并填好各项凭证（`.env.local` 已被 `.gitignore` 忽略，绝不会上传）。
3. 启动本地开发服务：
   ```bash
   npm run dev
   ```
   打开浏览器访问 `http://localhost:3000`（主人后台入口为 `/admin` 或点击页脚右下角的「札」字）。
4. 运行自动化测试与构建检查：
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

---

## Vercel 部署环境变量清单

在 Vercel 导入本代码仓库后，在 **Settings → Environment Variables** 填入以下 8 项：

| 变量名 | 说明 |
| :--- | :--- |
| `CONTENT_STORAGE_MODE` | 填 `github`（切换为读写 GitHub 私有内容仓库） |
| `GITHUB_OWNER` | 你的 GitHub 用户名（如 `theGu218`） |
| `GITHUB_CONTENT_REPO` | 私有内容仓库名（如 `my-blog-content`） |
| `GITHUB_TOKEN` | 仅授权给内容仓库 `Contents: Read and write` 的细粒度 Token |
| `GITHUB_CLIENT_ID` | GitHub OAuth App 的 Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App 的 Client Secret |
| `ADMIN_GITHUB_LOGIN` | 允许登录的主人 GitHub 用户名（如 `theGu218`） |
| `SESSION_SECRET` | 32 位以上随机长字符串（用于加密签名登录 Cookie） |
| `NEXT_PUBLIC_SITE_URL` | 部署后的正式网址（如 `https://你的网址.vercel.app`，末尾不加 `/`） |

> **上线后别忘了一步**：拿到 Vercel 分配的正式网址后，回到 GitHub `Settings → Developer settings → OAuth Apps` 打开你的应用，点 **`Add redirect URI`**，添加 `https://你的网址.vercel.app/api/auth/callback` 并保存，然后在 Vercel 点一次 `Redeploy`（若刚填好 `NEXT_PUBLIC_SITE_URL`）。

## 日常维护提醒

* GitHub 细粒度 Token 到期前，前往 GitHub 重新生成一把只授权 `my-blog-content` 的新 Token，替换 Vercel 里的 `GITHUB_TOKEN` 并重新部署即可。
* 定期在电脑本地对 `my-blog-content` 执行 `git pull`，即可在自己硬盘保留一份完整的离线备份。
