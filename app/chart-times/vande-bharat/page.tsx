import { ChartTimesFamilyHub } from "@/components/chart-times/ChartTimesFamilyHub";
import { listChartTimesFamilyRows } from "@/lib/chartTimesFamilies";
import {
  buildChartTimesFamilyMetadata,
  requireChartTimesFamily,
} from "@/lib/chartTimesFamilyPage";

const family = requireChartTimesFamily("vande-bharat");

export const revalidate = 3600;
export const metadata = buildChartTimesFamilyMetadata("vande-bharat");

export default function VandeBharatChartTimesPage() {
  return (
    <ChartTimesFamilyHub
      family={family}
      rows={listChartTimesFamilyRows(family)}
    />
  );
}
