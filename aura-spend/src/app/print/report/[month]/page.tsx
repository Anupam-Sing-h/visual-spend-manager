import { PrintReportView } from "./PrintReportView";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ month: "2026-08" }];
}

export default async function PrintReportPage({
  params,
}: {
  params: Promise<{ month: string }>;
}) {
  const { month } = await params;
  return <PrintReportView month={month} />;
}
