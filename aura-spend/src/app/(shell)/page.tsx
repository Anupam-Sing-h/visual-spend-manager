import { ClientOnly } from "@/components/common/ClientOnly";
import CalendarHome from "@/components/calendar/CalendarHome";

export default function CalendarHomePage() {
  // I06 — the hub touches IndexedDB + localStorage; prerender renders the
  // skeleton fallback and hydration swaps in the live hub.
  return (
    <ClientOnly>
      <CalendarHome />
    </ClientOnly>
  );
}
