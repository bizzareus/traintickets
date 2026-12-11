import {
  TrainFamilyHubPage,
  trainFamilyMetadata,
} from "@/components/trains/TrainFamilyHubPage";

export const dynamic = "force-static";
export const metadata = trainFamilyMetadata("tejas");

export default function TejasTrainsPage() {
  return <TrainFamilyHubPage slug="tejas" />;
}
