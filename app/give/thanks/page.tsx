import { Suspense } from "react";
import type { Metadata } from "next";
import { GiftThanks } from "@/components/give/GiftThanks";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

/** Back from Modem Pay after a gift: checks the payment, then thanks the giver (or offers to try again). */
export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-navy" />}>
      <GiftThanks />
    </Suspense>
  );
}
