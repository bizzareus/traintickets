import { ChartTimesFamilyHub } from "@/components/chart-times/ChartTimesFamilyHub";
import { listChartTimesFamilyRows } from "@/lib/chartTimesFamilies";
import {
  buildChartTimesFamilyMetadata,
  requireChartTimesFamily,
} from "@/lib/chartTimesFamilyPage";

const family = requireChartTimesFamily("garib-rath");

export const revalidate = 3600;
export const metadata = buildChartTimesFamilyMetadata("garib-rath");

export default function GaribRathChartTimesPage() {
  return (
    <ChartTimesFamilyHub
      family={family}
      rows={listChartTimesFamilyRows(family)}
    />
  );
}
