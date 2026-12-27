import {
  TrainFamilyHubPage,
  trainFamilyMetadata,
} from "@/components/trains/TrainFamilyHubPage";

export const dynamic = "force-static";
export const metadata = trainFamilyMetadata("duronto");

export default function DurontoTrainsPage() {
  return <TrainFamilyHubPage slug="duronto" />;
}
