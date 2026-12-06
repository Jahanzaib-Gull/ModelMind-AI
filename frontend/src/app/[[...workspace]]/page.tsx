import { notFound, redirect } from "next/navigation";
import { PublicShell } from "../../components/public/PublicShell";
import {
  AboutPageView,
  DocsPageView,
  FaqPageView,
  FeaturesPageView,
  HomePageView,
  HowItWorksPageView,
} from "../../components/public/PublicPages";

const ALLOWED_PAGES = ["home", "features", "how-it-works", "about", "docs", "faq"] as const;

export default async function PublicPage({
  params,
}: {
  params: Promise<{ workspace?: string[] }>;
}) {
  const { workspace = [] } = await params;
  const [page = "home"] = workspace;

  if (page === "history" || page === "results") {
    redirect("/studio/" + page);
  }

  if (workspace.length > 1 || !ALLOWED_PAGES.includes(page as (typeof ALLOWED_PAGES)[number])) {
    notFound();
  }

  return (
    <PublicShell activePage={page}>
      {page === "home" && <HomePageView />}
      {page === "features" && <FeaturesPageView />}
      {page === "how-it-works" && <HowItWorksPageView />}
      {page === "about" && <AboutPageView />}
      {page === "docs" && <DocsPageView />}
      {page === "faq" && <FaqPageView />}
    </PublicShell>
  );
}
