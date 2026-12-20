import Image from "next/image";
import { GlobeHemisphereWest, LockSimple, Wallet } from "@phosphor-icons/react";
import { PAYMENT_METHODS, type PaymentMethodId } from "@/lib/data";
import { cn } from "@/lib/cn";

/*
 * NRIF's payment partners, with their own marks: Wave, Yonna and Ecobank from NRIF's payment cards, Visa and Mastercard
 * trimmed into public/pay. NRIF lists only its partners (NRIF, 2026-12-20): the company that processes the online
 * payments is never named or shown on the site.
 */

export const ECOBANK_QR =
  "00020101021102164467686662548856041655431784163007215204739953032705802GM5925NATIONAL RESEARCH AND INN6006BANJUL62240308326033620708326033626304FA4A";

const LOGOS: Partial<Record<PaymentMethodId, { src: string; w: number; h: number; bg: string }>> = {
  wave: { src: "/pay/wave-logo.png", w: 278, h: 128, bg: "bg-[#1dc3f3]" },
  yonna: { src: "/pay/yonna-logo.png", w: 276, h: 120, bg: "bg-white" },
  ecobank: { src: "/pay/ecobank-logo.png", w: 328, h: 102, bg: "bg-white" },
};

/** The two card acceptance marks, side by side in one tile. */
function CardMarks() {
  return (
    <span className="flex w-full items-center justify-center gap-[8%] px-[8%]" role="img" aria-label="Visa and Mastercard">
      <Image src="/pay/visa.png" alt="" width={103} height={33} className="h-auto w-[48%]" />
      <Image src="/pay/mastercard.png" alt="" width={84} height={52} className="h-auto w-[36%]" />
    </span>
  );
}

/** Visa and Mastercard: every card the card option takes, with a line saying the payment is secure. */
export function CardBrands({ className, large }: { className?: string; large?: boolean }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <span className={cn("inline-flex items-center gap-2 rounded-lg bg-white px-2 ring-1 ring-line", large ? "h-10" : "h-7")}>
        <Image src="/pay/visa.png" alt="Visa" width={103} height={33} className={cn("w-auto", large ? "h-4" : "h-3")} />
        <Image src="/pay/mastercard.png" alt="Mastercard" width={84} height={52} className={cn("w-auto", large ? "h-6" : "h-[1.1rem]")} />
      </span>
      <span className={cn("inline-flex items-center gap-1.5 font-semibold text-muted", large ? "text-sm" : "text-xs")}>
        <LockSimple weight="fill" className="size-[1.1em] text-forest" /> Secure payment
      </span>
    </span>
  );
}

const TILE = "grid h-11 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-xl";

/** A payment method's mark, as a tile. An id we do not know (an old method) gets a plain wallet tile, never another's mark. */
export function PayMark({ id, className }: { id: PaymentMethodId | (string & {}); className?: string }) {
  const name = PAYMENT_METHODS[id as PaymentMethodId]?.name ?? id;
  if (id === "card")
    return (
      <span className={cn(TILE, "bg-white ring-1 ring-line", className)}>
        <CardMarks />
      </span>
    );
  const logo = LOGOS[id as PaymentMethodId];
  if (logo)
    return (
      <span className={cn(TILE, "ring-1 ring-line", logo.bg, className)}>
        <Image src={logo.src} alt={name} width={logo.w} height={logo.h} className="h-auto w-full object-contain" />
      </span>
    );
  if (id === "remit")
    return (
      <span role="img" aria-label={name} className={cn(TILE, "bg-cobalt text-white", className)}>
        <GlobeHemisphereWest weight="fill" className="size-6" />
      </span>
    );
  return (
    <span role="img" aria-label={name} className={cn(TILE, "bg-sand text-muted ring-1 ring-line", className)}>
      <Wallet weight="fill" className="size-6" />
    </span>
  );
}
