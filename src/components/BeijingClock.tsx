"use client";

import { useEffect, useState } from "react";

const formatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/**
 * 顶栏右侧实时 UTC+8 时钟（锁定 Asia/Shanghai 时区，卸载时自动清理定时器）。
 */
export function BeijingClock() {
  const [timeText, setTimeText] = useState<string>("--:--:--");

  useEffect(() => {
    const tick = () => setTimeText(formatter.format(new Date()));
    const initTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <span
      className="hidden md:inline-block shrink-0 font-mono text-xs tabular-nums text-ink-muted"
      title="北京时间（Asia/Shanghai）"
      suppressHydrationWarning
    >
      UTC+8 {timeText}
    </span>
  );
}
