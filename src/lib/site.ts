/**
 * 站点兜底默认配置（网站名与署名优先从 content/profile.json 读取，可在后台随时修改）。
 */
export const siteConfig = {
  title: "格物札记",
  author: "顾梣",
  subtitle: "记录思考的过程，留给五年、十年后的自己。",
  description: "顾梣的个人书房、主页与思考档案馆。",
  nav: [
    { href: "/", label: "书房" },
    { href: "/about", label: "主页" },
  ],
} as const;
