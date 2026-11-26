"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ChartPie, Settings, Tags } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";

interface TabDef {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}

const TABS: TabDef[] = [
  { href: "/", label: "Calendar", icon: CalendarDays },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/reports", label: "Reports", icon: ChartPie },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/**
 * The single blurred chrome surface of every placeholder route (I18):
 * Liquid Glass 4-tab bar, fixed above the safe area, GPU-isolated (I19).
 * The shell never unmounts across tab switches (I14); the active pill
 * animates via transform-only layout movement.
 *
 * #42 a11y: plain nav semantics — page links carrying aria-current, not a
 * tab widget (no managed tabpanels exist). Arrow-key/Home/End movement is
 * a keyboard enhancement over the links, not the ARIA tabs pattern.
 */
export function LiquidGlassTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const barRef = useRef<HTMLDivElement>(null);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const currentIndex = TABS.findIndex((t) => isActive(pathname, t.href));
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const next = TABS[nextIndex];
      router.push(next.href);
      const links = barRef.current?.querySelectorAll<HTMLAnchorElement>("a[href]");
      links?.[nextIndex]?.focus();
    }
  }

  return (
    <nav
      aria-label="Primary"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex justify-center pointer-events-none"
    >
      <div
        ref={barRef}
        onKeyDown={handleKeyDown}
        className="glass-material specular-top pointer-events-auto relative m-container-margin flex w-full max-w-md items-stretch justify-around overflow-hidden rounded-card px-1 py-1"
        style={{
          // I19 — GPU layer isolation for the composited glass surface.
          transform: "translateZ(0)",
          contain: "paint",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.18)",
        }}
      >
        {TABS.map((tab) => {
          const active = isActive(pathname ?? "", tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              data-testid={`tab-${tab.label.toLowerCase()}`}
              className={cn(
                "relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium tracking-tight normal-case transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                active ? "text-accent font-semibold" : "text-text-secondary hover:text-text-primary"
              )}
            >
              {active && (
                <motion.span
                  aria-hidden="true"
                  layoutId="liquid-glass-active-tab"
                  className="absolute inset-0 rounded-xl bg-accent/10"
                  transition={reduceMotion ? { duration: 0 } : spring.press}
                />
              )}
              <Icon size={20} strokeWidth={active ? 2 : 1.75} />
              <span className="relative z-10 truncate text-[11px] leading-tight">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
