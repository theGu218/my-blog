"use client";

import { useEffect, useRef, useState } from "react";

interface RevealBlockProps {
  children: React.ReactNode;
  className?: string;
  delay?: 0 | 1 | 2;
}

/**
 * 轻缓阻尼滚动浮现容器（基于原生 IntersectionObserver，支持 prefers-reduced-motion）。
 */
export function RevealBlock({
  children,
  className = "",
  delay = 0,
}: RevealBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const delayClass =
    delay === 1 ? "qs-delay-1" : delay === 2 ? "qs-delay-2" : "";

  return (
    <div
      ref={ref}
      className={`qs-reveal ${delayClass} ${visible ? "is-visible" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

interface RevealHairlineProps {
  className?: string;
}

/**
 * 1px 细实线左向右展开动效（进入视口后 750ms 轻缓展开）。
 */
export function RevealHairline({ className = "" }: RevealHairlineProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`qs-hairline ${visible ? "is-visible" : ""} ${className}`}
    />
  );
}
