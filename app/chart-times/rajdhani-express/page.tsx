import { ChartTimesFamilyHub } from "@/components/chart-times/ChartTimesFamilyHub";
import { listChartTimesFamilyRows } from "@/lib/chartTimesFamilies";
import {
  buildChartTimesFamilyMetadata,
  requireChartTimesFamily,
} from "@/lib/chartTimesFamilyPage";

const family = requireChartTimesFamily("rajdhani-express");

export const revalidate = 3600;
export const metadata = buildChartTimesFamilyMetadata("rajdhani-express");

export default function RajdhaniExpressChartTimesPage() {
  return (
    <ChartTimesFamilyHub
      family={family}
      rows={listChartTimesFamilyRows(family)}
    />
  );
}
