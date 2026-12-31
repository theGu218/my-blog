import Link from "next/link";

/**
 * 404 入戏版：宣纸留白 + 朱砂「留白」印，与手卷语言一致。
 */
export default function NotFound() {
  return (
    <section className="py-16 text-center">
      <span
        aria-hidden="true"
        className="inline-flex h-[52px] w-[52px] -rotate-3 items-center justify-center bg-accent font-serif text-[17px] font-semibold tracking-[3px] text-background shadow-[0_1px_0_rgba(0,0,0,0.14)] [writing-mode:vertical-rl]"
      >
        留白
      </span>
      <h1 className="mt-7 font-serif text-3xl font-semibold tracking-[0.1em] text-foreground">
        此处空无一物
      </h1>
      <p className="mx-auto mt-3 max-w-[26em] text-sm leading-[1.9] text-muted">
        你要找的页面不存在，或这篇札记并未对外公开。书卷至此留白，也是一种成全。
      </p>
      <p className="mt-4 font-mono text-[11px] tracking-widest text-ink-muted">
        404
      </p>
      <Link
        href="/"
        transitionTypes={["nav-back"]}
        className="mt-8 inline-block border border-line-strong px-6 py-2.5 font-serif text-sm text-foreground transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        回到卷首 →
      </Link>
    </section>
  );
}