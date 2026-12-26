import { notFound, permanentRedirect } from "next/navigation";
import { getTrainFoodMenu } from "@/lib/trainFoodMenu";

type Props = {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
};

/**
 * Validate and canonicalize train food-menu slugs before `loading.tsx`'s
 * Suspense boundary starts streaming HTTP 200, so unknown slugs return a true
 * HTTP 404 and alias/number slugs return an HTTP 308 permanent redirect.
 */
export default async function TrainFoodMenuSlugLayout({
  children,
  params,
}: Props) {
  const { slug } = await params;
  const menu = getTrainFoodMenu(slug);

  if (!menu || menu.classes.length === 0) {
    notFound();
  }

  if (menu.slug && slug !== menu.slug) {
    permanentRedirect(`/irctc-train-food-menu/${menu.slug}`);
  }

  return children;
}
