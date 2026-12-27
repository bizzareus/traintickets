import {
  TrainFamilyHubPage,
  trainFamilyMetadata,
} from "@/components/trains/TrainFamilyHubPage";

export const dynamic = "force-static";
export const metadata = trainFamilyMetadata("humsafar");

export default function HumsafarTrainsPage() {
  return <TrainFamilyHubPage slug="humsafar" />;
}
