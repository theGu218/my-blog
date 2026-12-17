/**
 * 站点基础配置：集中管理名称、署名、简介与导航，方便随时修改。
 */
export const siteConfig = {
  title: "格物札记",
  author: "顾梣",
  subtitle: "记录思考的过程，留给五年、十年后的自己。",
  description: "顾梣的个人思考与随笔档案馆。",
  nav: [
    { href: "/", label: "文章" },
    { href: "/archive", label: "归档" },
    { href: "/about", label: "关于" },
  ],
} as const;
