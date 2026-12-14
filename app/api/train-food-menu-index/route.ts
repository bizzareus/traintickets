import { listTrainFoodMenuSearchRows } from "@/lib/trainFoodMenu";

export const dynamic = "force-static";

/** Full food-menu search index, separate from the HTML document so the index page stays cacheable. */
export function GET() {
  return Response.json(listTrainFoodMenuSearchRows(), {
    headers: {
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
