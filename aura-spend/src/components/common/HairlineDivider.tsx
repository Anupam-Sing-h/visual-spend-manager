import { cn } from "@/lib/cn";

type Orientation = "horizontal" | "vertical";

interface HairlineDividerProps {
  orientation?: Orientation;
  /** Indent the divider to align with grouped-list row content. */
  inset?: boolean;
  className?: string;
}

/**
 * Flat-material hairline separator (UI_DESIGN_SPEC §2.1).
 * Exactly 1px, painted from the theme `--hairline` token — never a blur or
 * translucent fill (I18). Inline styles keep the geometry deterministic
 * and unit-assertable across themes.
 */
export function HairlineDivider({
  orientation = "horizontal",
  inset = false,
  className,
}: HairlineDividerProps) {
  const isHorizontal = orientation === "horizontal";

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      style={{
        backgroundColor: "var(--hairline)",
        ...(isHorizontal
          ? { height: "1px", width: "100%" }
          : { width: "1px", height: "auto", alignSelf: "stretch" }),
        marginLeft: isHorizontal && inset ? "20px" : undefined,
      }}
      className={cn("shrink-0", className)}
    />
  );
}
