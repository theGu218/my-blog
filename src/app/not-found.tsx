import Link from "next/link";

export default function NotFound() {
  return (
    <section className="py-16 text-center">
      <p className="font-mono text-xs tracking-widest text-muted">404</p>
      <h1 className="mt-3 font-serif text-2xl font-semibold text-foreground">
        此处空无一物
      </h1>
      <p className="mt-2 text-sm text-muted">
        你要找的页面不存在，或这篇札记并未对外公开。
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-md border border-border px-4 py-2 text-sm text-foreground transition-colors hover:border-accent hover:text-accent"
      >
        返回首页
      </Link>
    </section>
  );
}
