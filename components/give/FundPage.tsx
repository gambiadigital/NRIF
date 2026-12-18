"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { Flask, GraduationCap, Plant } from "@phosphor-icons/react";
import { RUN } from "@/lib/data";
import { FlagBars } from "@/components/brand";
import { GiveForm } from "./GiveForm";
import { cn } from "@/lib/cn";

const EASE = [0.16, 1, 0.3, 1] as const;

export function FundPage() {
  return (
    <div className="bg-paper">
      <section className="relative isolate overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 -z-10">
          <Image src="/media/research-lab.webp" alt="" fill priority sizes="100vw" className="object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(11_27_58/0.8)_0%,rgb(11_27_58/0.5)_45%,rgb(11_27_58/0.97)_100%)]" />
          <div className="grain absolute inset-0" />
        </div>
        <div className="mx-auto max-w-[88rem] px-4 pb-14 pt-[calc(var(--header-h)+3rem)] sm:px-6 sm:pb-20 lg:px-10 lg:pt-[calc(var(--header-h)+5rem)]">
          <div className="mb-6 inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/10 py-1.5 pl-3 pr-4 backdrop-blur-md">
            <FlagBars />
            <span className="font-label text-white/90">
              {RUN.name} {RUN.edition} · NRIF Endowment Fund
            </span>
          </div>
          <h1 className="font-race text-[clamp(2.8rem,10vw,7.5rem)] leading-[0.9]">
            {["Give to", "the fund"].map((l, i) => (
              <span key={l} className="block overflow-hidden pb-[0.04em] pr-[0.1em]">
                <motion.span className="block" initial={{ y: "108%" }} animate={{ y: "0%" }} transition={{ duration: 1, delay: 0.2 + i * 0.1, ease: EASE }}>
                  {l}
                </motion.span>
              </span>
            ))}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85 sm:text-xl">
            Not running? You can still back Run for Independence. Every dalasi goes to the Endowment Fund of the National Research &amp; Innovation Fund, for research and innovation in
            The Gambia.
          </p>
        </div>
      </section>
      <div className="mx-auto grid max-w-[88rem] grid-cols-1 gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_30rem] lg:gap-12 lg:px-10">
        <div className="grid content-start gap-3 sm:grid-cols-3 lg:grid-cols-1">
          {[
            { icon: Flask, t: "Research", s: "Gambian scientists answering Gambian questions", bg: "bg-ember" },
            { icon: Plant, t: "Innovation", s: "Ideas from here, built here, for here", bg: "bg-royal" },
            { icon: GraduationCap, t: "People", s: "Students and young researchers backed to stay and grow", bg: "bg-forest" },
          ].map((x) => (
            <div key={x.t} className="flex gap-4 rounded-[1.5rem] bg-white p-5 shadow-card">
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl text-white", x.bg)}>
                <x.icon weight="fill" className="size-6" />
              </span>
              <span>
                <b className="block text-lg text-navy">{x.t}</b>
                <span className="text-muted">{x.s}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-[2rem] bg-white shadow-lift">
          <div className="bg-ember px-6 py-5 text-white sm:px-7">
            <p className="font-label text-white/75">NRIF Endowment Fund</p>
            <p className="mt-1 font-race text-3xl">Your gift</p>
          </div>
          <div className="p-6 sm:p-7">
            <GiveForm slug={null} />
          </div>
        </div>
      </div>
    </div>
  );
}
