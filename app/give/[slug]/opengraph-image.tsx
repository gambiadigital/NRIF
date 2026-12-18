import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { connection } from "next/server";
import { publicFundraiser } from "@/lib/server/fundraising";
import { RUN } from "@/lib/data";

/* The link preview for a runner's page (WhatsApp, Facebook, X): their name in the run's colours. */

export const alt = "Back my run: Run for Independence 2027";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const asData = (b: Buffer, type: string) => `data:${type};base64,${b.toString("base64")}`;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [f, photo, logo] = await Promise.all([
    publicFundraiser(slug.toLowerCase()).catch(() => null),
    // Fixed paths, so only these two files are bundled with the function.
    readFile(join(process.cwd(), "public", "email", "hero-in.jpg")).then((b) => asData(b, "image/jpeg")),
    readFile(join(process.cwd(), "public", "email", "r4i.png")).then((b) => asData(b, "image/png")),
  ]);
  const first = f?.firstName ?? "a runner";
  const event = f ? `${f.event.name} · ${f.event.kind === "virtual" ? `${RUN.virtualWindow} 2027` : RUN.dateShort}` : `${RUN.dateShort} · ${RUN.venue}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#0b1b3a", color: "white" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0, width: 1200, height: 630, objectFit: "cover" }} />
        <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(90deg, rgba(11,27,58,0.96) 0%, rgba(11,27,58,0.82) 55%, rgba(11,27,58,0.35) 100%)" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" height={64} style={{ height: 64 }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", color: "rgba(255,255,255,0.7)" }}>Back my run</div>
            <div style={{ display: "flex", fontSize: first.length > 12 ? 92 : 118, fontWeight: 900, lineHeight: 1, marginTop: 10, fontStyle: "italic", letterSpacing: -2 }}>
              {`Back ${first}'s run`}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
              <div style={{ width: 70, height: 12, background: "#D7141A", transform: "skewX(-24deg)" }} />
              <div style={{ width: 70, height: 12, background: "#1F3C99", transform: "skewX(-24deg)" }} />
              <div style={{ width: 70, height: 12, background: "#135F40", transform: "skewX(-24deg)" }} />
            </div>
            <div style={{ display: "flex", fontSize: 34, marginTop: 26, color: "rgba(255,255,255,0.88)" }}>{event}</div>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "rgba(255,255,255,0.7)" }}>Every dalasi goes to NRIF&apos;s Endowment Fund for research and innovation in The Gambia</div>
        </div>
      </div>
    ),
    size,
  );
}
