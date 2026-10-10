"use client";

/**
 * Shared clipboard helper (P2-01 redirect: Day-Detail copy).
 *
 * Async Clipboard API first, legacy `execCommand` fallback for non-secure
 * contexts / denials (same proven pattern as the `feat/premium-ux-p2`
 * prototype). Returns success so callers can confirm via toast.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText !== undefined
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path (non-secure contexts, denials).
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
