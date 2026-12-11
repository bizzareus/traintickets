import {
  TrainFamilyHubPage,
  trainFamilyMetadata,
} from "@/components/trains/TrainFamilyHubPage";

export const dynamic = "force-static";
export const metadata = trainFamilyMetadata("amrit-bharat");

export default function AmritBharatTrainsPage() {
  return <TrainFamilyHubPage slug="amrit-bharat" />;
}
