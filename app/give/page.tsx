import type { Metadata } from "next";
import { FundPage } from "@/components/give/FundPage";

export const metadata: Metadata = {
  title: "Give to the fund",
  description: "Give to NRIF's Endowment Fund for research and innovation in The Gambia, by card or mobile money (Wave, Yonna, AfriMoney and more).",
  openGraph: { title: "Give to NRIF's Endowment Fund", url: "/give" },
};

/** A gift straight to the fund, not through a runner. */
export default function Page() {
  return <FundPage />;
}
