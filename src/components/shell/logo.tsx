import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The clinic's mark — a tooth outline in a rounded square. The field is the
 * brand orange; the stroke carries the ink.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-8", className)}
    >
      <rect width="32" height="32" rx="9" className="fill-accent" />
      <path
        d="M11.5 7.5C8.7 7.5 7 9.8 7 12.7c0 2.6 1 4.3 1.8 6.6.7 2 1 6.2 2.9 6.2 1.6 0 1.8-3.4 2.6-5.3.4-.9.9-1.4 1.7-1.4s1.3.5 1.7 1.4c.8 1.9 1 5.3 2.6 5.3 1.9 0 2.2-4.2 2.9-6.2.8-2.3 1.8-4 1.8-6.6 0-2.9-1.7-5.2-4.5-5.2-2.2 0-3 1.2-4.5 1.2s-2.3-1.2-4.5-1.2z"
        stroke="currentColor"
        className="text-accent-foreground"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col leading-none", className)}>
      <span className="text-[15px] font-semibold tracking-[0.02em]">
        {BRAND.wordmark}
      </span>
      <span className="mt-1 truncate font-display text-[13px] italic text-sidebar-muted">
        {BRAND.wordmarkSub}
      </span>
    </div>
  );
}
