import { FloatingActionButton } from "@/components/navigation/FloatingActionButton";
import { LiquidGlassTabBar } from "@/components/navigation/LiquidGlassTabBar";
import { AppDrawers } from "@/components/drawers/AppDrawers";

export default function ShellLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen">
      {/*
        Persistent shell (I14): this layout — and everything mounted in it
        (tab bar, FAB host, drawer host) — survives across all child route
        changes; only the page slot below swaps.
      */}
      <main id="shell-content" role="tabpanel" className="pb-28">
        {children}
      </main>
      <FloatingActionButton />
      <LiquidGlassTabBar />
      <AppDrawers />
    </div>
  );
}
