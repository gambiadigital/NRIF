import Image from "next/image";
import type { ReactNode } from "react";
import { GlobeHemisphereWest, Wallet } from "@phosphor-icons/react";
import { PAYMENT_METHODS, type PaymentMethodId } from "@/lib/data";
import { cn } from "@/lib/cn";

/*
 * NRIF's payment routes, with the providers' own marks: Wave, Yonna and Ecobank from NRIF's payment cards; Visa,
 * Mastercard and Modem Pay (NRIF's payment provider) from modempay.com, trimmed into public/pay. AfriMoney, QMoney,
 * APS and MyNafa have no logo files here, so they get plain wordmark tiles in the flag's colours (never yellow). The
 * wordmarks are sized in container units, so they fit whatever size a screen gives the tile.
 */

export const ECOBANK_QR =
  "00020101021102164467686662548856041655431784163007215204739953032705802GM5925NATIONAL RESEARCH AND INN6006BANJUL62240308326033620708326033626304FA4A";

const LOGOS: Partial<Record<PaymentMethodId, { src: string; w: number; h: number; bg: string }>> = {
  wave: { src: "/pay/wave-logo.png", w: 278, h: 128, bg: "bg-[#1dc3f3]" },
  yonna: { src: "/pay/yonna-logo.png", w: 276, h: 120, bg: "bg-white" },
  ecobank: { src: "/pay/ecobank-logo.png", w: 328, h: 102, bg: "bg-white" },
};

/** Typographic tiles for the wallets without a logo file. Each has its own colour so they are told apart at a glance. */
const WORDMARKS: Partial<Record<PaymentMethodId, { bg: string; mark: ReactNode }>> = {
  afrimoney: {
    bg: "bg-royal",
    mark: (
      <span className="whitespace-nowrap text-[16cqw] leading-none tracking-[-0.04em] text-white">
        <span className="font-black">afri</span>
        <span className="font-medium opacity-80">money</span>
      </span>
    ),
  },
  qmoney: {
    bg: "bg-ember",
    mark: (
      <span className="flex items-center gap-[4cqw] whitespace-nowrap leading-none text-white">
        <span className="grid size-[30cqw] place-items-center rounded-full bg-white text-[21cqw] font-black text-ember">Q</span>
        <span className="text-[16cqw] font-bold tracking-[-0.03em]">money</span>
      </span>
    ),
  },
  aps: {
    bg: "bg-navy",
    mark: (
      <span className="flex flex-col items-center leading-none text-white">
        <span className="text-[25cqw] font-black tracking-[0.08em]">APS</span>
        <span className="mt-[3cqw] text-[8.5cqw] font-semibold uppercase tracking-[0.3em] opacity-70">wallet</span>
      </span>
    ),
  },
  nafa: {
    bg: "bg-forest",
    mark: (
      <span className="whitespace-nowrap text-[19cqw] leading-none tracking-[-0.03em] text-white">
        <span className="font-medium opacity-80">my</span>
        <span className="font-black">nafa</span>
      </span>
    ),
  },
};

/** The wallets grouped under "Other mobile money", in the order their colours appear in the combined mark. */
const MORE_COLOURS = ["bg-royal", "bg-ember", "bg-navy", "bg-forest"];

/** The two card acceptance marks, side by side in one tile. */
function CardMarks() {
  return (
    <span className="flex w-full items-center justify-center gap-[8%] px-[8%]" role="img" aria-label="Visa and Mastercard">
      <Image src="/pay/visa.png" alt="" width={103} height={33} className="h-auto w-[48%]" />
      <Image src="/pay/mastercard.png" alt="" width={84} height={52} className="h-auto w-[36%]" />
    </span>
  );
}

/** Modem Pay, NRIF's payment provider: its loops and its name, for lines such as "secured by Modem Pay". */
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

const TILE = "grid h-11 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-xl";

/**
 * A payment method's mark, as a tile. "more" is the combined mark for "Other mobile money" (AfriMoney, QMoney, APS,
 * MyNafa). An id we do not know (an old or new method) gets a plain wallet tile rather than another method's mark.
 */
export function PayMark({ id, className }: { id: PaymentMethodId | "more" | (string & {}); className?: string }) {
  const name = id === "more" ? "Other mobile money" : (PAYMENT_METHODS[id as PaymentMethodId]?.name ?? id);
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
  const word = WORDMARKS[id as PaymentMethodId];
  if (word)
    return (
      <span role="img" aria-label={name} className={cn(TILE, "@container", word.bg, className)}>
        <span aria-hidden className="flex w-full items-center justify-center">
          {word.mark}
        </span>
      </span>
    );
  if (id === "more")
    return (
      <span role="img" aria-label="AfriMoney, QMoney, APS or MyNafa" className={cn(TILE, "@container bg-white ring-1 ring-line", className)}>
        <span aria-hidden className="flex items-center">
          {MORE_COLOURS.map((c, i) => (
            <span key={c} className={cn("size-[24cqw] rounded-full ring-2 ring-white", c, i > 0 && "-ml-[6cqw]")} />
          ))}
        </span>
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
