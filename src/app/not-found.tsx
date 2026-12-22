import { StatusPage } from "@/components/StatusPage";

/** Any address that isn't a page (team review, 19 Dec). */
export default function NotFound() {
  return <StatusPage code="404" title="Page Not Found" text="This page doesn't exist, or the link is wrong." />;
}
