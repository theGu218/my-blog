import { ViewTransition } from "react";

/**
 * 路由切换冷加载占位（入戏版）：
 * 宣纸细线写出 + 朱砂墨点呼吸 + 竖排「秋水记」，与书脊墨线同笔意；
 * 以 qs-sink 下沉让位，正文以 qs-rise 上浮落定（见 PageTransition）。
 */
export default function Loading() {
  return (
    <ViewTransition exit="qs-sink" default="none">
      <div className="py-10" aria-busy="true" aria-label="页面加载中">
        <div className="qs-load-line" />
        <div className="mt-6 flex items-center gap-3.5 font-mono text-xs text-ink-muted">
          <span className="qs-load-dot" aria-hidden="true" />
          <span>研墨展卷 …</span>
        </div>
        <p className="mt-8 h-[150px] font-serif text-[22px] font-semibold tracking-[0.2em] text-muted [writing-mode:vertical-rl]">
          秋水记
        </p>
        <div className="qs-load-rows mt-8 flex flex-col gap-3.5" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    </ViewTransition>
  );
}