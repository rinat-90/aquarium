import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import './ui.css';

type SkeletonProps = {
  /** `text` is one line of the text around it. `tank` is an aquarium. */
  shape?: 'block' | 'text' | 'tank' | 'round' | 'paper';
  className?: string;
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
};

/** The outline of something still loading. Give it the class of the real thing to get its size. */
export function Skeleton({ shape = 'block', className = '', width, height }: SkeletonProps) {
  return (
    <span
      className={`ui-skeleton ui-skeleton--${shape} ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

/** Most answers come sooner than this, and a flash of grey is worse than nothing. */
const SHOW_AFTER_MS = 150;
/** A page's code and then its data load one after the other, but it is one wait. */
const SAME_WAIT_MS = 100;
let waitStartedAt = 0;
let lastEndedAt = -Infinity;

type LoadingProps = {
  /** Read out by screen readers. */
  label: string;
  className?: string;
  children: ReactNode;
};

/** Holds the skeleton of a page or a part of it, and appears only when the wait is noticeable. */
export function Loading({ label, className = '', children }: LoadingProps) {
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const now = performance.now();
    if (now - lastEndedAt > SAME_WAIT_MS) waitStartedAt = now;
    contentRef.current?.style.setProperty(
      'animation-delay',
      `${Math.round(waitStartedAt + SHOW_AFTER_MS - now)}ms`,
    );
    return () => {
      lastEndedAt = performance.now();
    };
  }, []);

  return (
    <>
      <span className="ui-visually-hidden" role="status">
        {label}
      </span>
      <div ref={contentRef} className={`ui-loading ${className}`} aria-hidden="true">
        {children}
      </div>
    </>
  );
}
