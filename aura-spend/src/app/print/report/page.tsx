import { Suspense } from "react";
import { PrintReportView } from "./PrintReportView";

export default function PrintReportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-neutral-100 text-neutral-500 text-sm">
          Loading printable financial statement...
        </div>
      }
    >
      <PrintReportView />
    </Suspense>
  );
}
