/**
 * Calendar-context rule (PRD §5 navigation rules): the Quick-Log FAB is
 * reachable from Calendar contexts ONLY. The month ⇄ week toggle lives on
 * the same route, so "/" covers both; "/calendar/*" is reserved for future
 * calendar sub-contexts.
 */
export function isCalendarContext(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/" || pathname.startsWith("/calendar");
}
