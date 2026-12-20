import { pageTitle } from "@/lib/brand";

import { StatisticsView } from "../StatisticsView";

export const metadata = {
  title: pageTitle("Statistikk Trener 3"),
};

export const dynamic = "force-dynamic";

export default function TrainerStatisticsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>) {
  return <StatisticsView level="T3" searchParams={searchParams} />;
}
