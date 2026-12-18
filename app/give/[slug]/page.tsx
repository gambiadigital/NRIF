import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { publicFundraiser } from "@/lib/server/fundraising";
import { RunnerPage, RunnerMissing, RunnerSkeleton } from "@/components/give/RunnerPage";

/*
 * A runner's own page (Back my run): /give/<slug>. Friends and family see who is running, read their message and
 * give to NRIF's Endowment Fund through them. Names and messages of supporters are shown; amounts never are.
 */

export async function generateMetadata({ params }: PageProps<"/give/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const f = await publicFundraiser(slug.toLowerCase()).catch(() => null);
  if (!f) return { title: "Back a runner", robots: { index: false } };
  const title = `Back ${f.firstName}'s run`;
  const description = `${f.name} is running the ${f.event.name} for Run for Independence 2027, for research and innovation in The Gambia. Back their run: every dalasi goes to NRIF's Endowment Fund.`;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, url: `/give/${f.slug}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function Page({ params }: PageProps<"/give/[slug]">) {
  return (
    <Suspense fallback={<RunnerSkeleton />}>
      <Runner params={params} />
    </Suspense>
  );
}

async function Runner({ params }: { params: PageProps<"/give/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const f = await publicFundraiser(slug.toLowerCase());
  if (!f) return <RunnerMissing />;
  return <RunnerPage f={f} />;
}
