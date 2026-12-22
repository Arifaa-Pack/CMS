import { PageLoading } from "@/components/PageSpinner";

/**
 * Shown the moment a menu link or row is clicked, until the next screen is ready (19 Dec): the old screen no longer
 * stays clickable meanwhile, so a quick second click can't open an item of the previous content type.
 */
export default function Loading() {
  return <PageLoading />;
}
