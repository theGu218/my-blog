"use client";

/**
 * 页脚右侧「返回顶部 ↑」轻交互按钮。
 */
export function ScrollToTopButton() {
  const handleClick = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: 0,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="cursor-pointer transition-colors hover:text-foreground"
    >
      返回顶部 ↑
    </button>
  );
}
