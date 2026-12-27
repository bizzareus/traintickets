import { ChartTimesFamilyHub } from "@/components/chart-times/ChartTimesFamilyHub";
import { listChartTimesFamilyRows } from "@/lib/chartTimesFamilies";
import {
  buildChartTimesFamilyMetadata,
  requireChartTimesFamily,
} from "@/lib/chartTimesFamilyPage";

const family = requireChartTimesFamily("shatabdi-express");

export const revalidate = 3600;
export const metadata = buildChartTimesFamilyMetadata("shatabdi-express");

export default function ShatabdiExpressChartTimesPage() {
  return (
    <ChartTimesFamilyHub
      family={family}
      rows={listChartTimesFamilyRows(family)}
    />
  );
}
