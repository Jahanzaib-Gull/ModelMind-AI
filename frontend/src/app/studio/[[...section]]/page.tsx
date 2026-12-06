import { notFound } from "next/navigation";
import { VALID_STUDIO_SECTIONS } from "../../../components/studio/types";

export default async function StudioPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section = [] } = await params;
  const [page] = section;
  const maxDepth = page === "results" || page === "predictions" || page === "explorer" ? 2 : 1;

  if (page && ((page !== "login" && !VALID_STUDIO_SECTIONS.has(page)) || section.length > maxDepth)) {
    notFound();
  }

  return null;
}

