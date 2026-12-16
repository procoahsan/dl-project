"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, MotionConfig, useInView, useReducedMotion, useScroll, useSpring } from "motion/react";

/** Root wrapper: Motion follows the visitor's reduced-motion setting everywhere. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Thin reading-progress bar under the nav. Reads scroll position; never controls it. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <motion.div aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[2px] origin-left bg-ink hide-in-present" style={{ scaleX }} />;
}

/** Fade and rise into place the first time the block scrolls into view. */
export function Reveal({ children, delay = 0, y = 18, className = "" }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  return (
    <motion.div
      className={`reveal ${className}`}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Children appear one after another (cards, list items). */
export function Stagger({ children, className = "", gap = 0.09 }: { children: ReactNode[]; className?: string; gap?: number }) {
  return (
    <div className={className}>
      {children.map((c, i) => (
        <Reveal key={i} delay={i * gap}>
          {c}
        </Reveal>
      ))}
    </div>
  );
}

/** Headline that writes itself word by word. The full text is in the DOM for screen readers and search. */
export function WordReveal({ text, className = "", as: Tag = "h1", id }: { text: string; className?: string; as?: "h1" | "h2"; id?: string }) {
  const words = text.split(" ");
  return (
    <Tag id={id} className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden="true" className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span
            className="inline-block"
            initial={{ y: "105%" }}
            animate={{ y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
          >
            {w}
            {i < words.length - 1 ? " " : ""}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** Number that counts up once when seen. Server HTML and print show the exact value. */
export function CountUp({ value, decimals = 2, duration = 1.3, className = "" }: { value: number; decimals?: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!inView || reduce) return;
    const c = animate(0, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setShown(v) });
    return () => c.stop();
  }, [inView, reduce, value, duration]);
  return (
    <span ref={ref} className={`tnum ${className}`}>
      {shown.toFixed(decimals)}
    </span>
  );
}

/** A bar that grows from zero to its share when it enters the view. */
export function GrowBar({ pct, color, className = "h-full" }: { pct: number; color: string; className?: string }) {
  return (
    <motion.div
      className={`reveal ${className}`}
      style={{ width: `${pct}%`, background: color, transformOrigin: "left" }}
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}

/** Chart draws itself left to right the first time it is seen. */
export function Wipe({ children, className = "", duration = 1.4 }: { children: ReactNode; className?: string; duration?: number }) {
  return (
    <motion.div
      className={`reveal ${className}`}
      initial={{ clipPath: "inset(0 100% 0 0)" }}
      whileInView={{ clipPath: "inset(0 0% 0 0)" }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration, ease: [0.45, 0, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Plain-language summary at the top of each chapter. */
export function InShort({ children }: { children: ReactNode }) {
  return (
    <Reveal delay={0.1}>
      <div className="mt-6 flex max-w-3xl gap-3 rounded-md border border-rule bg-paper px-4 py-3">
        <span className="mt-0.5 shrink-0 rounded-sm bg-ink px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-canvas">In short</span>
        <p className="text-[15px] leading-relaxed">{children}</p>
      </div>
    </Reveal>
  );
}
