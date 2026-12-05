import Image from "next/image";
import { GlobeHemisphereWest } from "@phosphor-icons/react";
import type { PaymentMethodId } from "@/lib/data";
import { cn } from "@/lib/cn";

/*
 * NRIF's payment routes, with the providers' own marks: Wave, Yonna and Ecobank from NRIF's payment cards; Visa,
 * Mastercard and Modem Pay (NRIF's card payment provider) from modempay.com, trimmed into public/pay.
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

/** Modem Pay, NRIF's card payment provider: its loops and its name, for lines such as "secured by Modem Pay". */
export function ModemPayMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap font-semibold text-navy", className)}>
      <Image src="/pay/modempay-icon.png" alt="" width={156} height={120} className="h-[1.1em] w-auto" />
      Modem Pay
    </span>
  );
}

/** Visa, Mastercard and Modem Pay together: every card the card option takes, and who processes it. */
export function CardBrands({ className, large }: { className?: string; large?: boolean }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <span className={cn("inline-flex items-center gap-2 rounded-lg bg-white px-2 ring-1 ring-line", large ? "h-10" : "h-7")}>
        <Image src="/pay/visa.png" alt="Visa" width={103} height={33} className={cn("w-auto", large ? "h-4" : "h-3")} />
        <Image src="/pay/mastercard.png" alt="Mastercard" width={84} height={52} className={cn("w-auto", large ? "h-6" : "h-[1.1rem]")} />
      </span>
      <span className={cn("inline-flex items-center gap-1.5 text-muted", large ? "text-sm" : "text-xs")}>
        secured by <ModemPayMark className={large ? "text-[0.9375rem]" : "text-[0.8125rem]"} />
      </span>
    </span>
  );
}

export function PayMark({ id, className }: { id: PaymentMethodId; className?: string }) {
  if (id === "card")
    return (
      <span className={cn("grid h-11 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-line", className)}>
        <CardMarks />
      </span>
    );
  const logo = LOGOS[id];
  if (logo)
    return (
      <span className={cn("grid h-11 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-line", logo.bg, className)}>
        <Image src={logo.src} alt={id} width={logo.w} height={logo.h} className="h-auto w-full object-contain" />
      </span>
    );
  return (
    <span className={cn("grid h-11 w-[4.5rem] shrink-0 place-items-center rounded-xl bg-cobalt text-white", className)}>
      <GlobeHemisphereWest weight="fill" className="size-6" />
    </span>
  );
}
