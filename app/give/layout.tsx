import { SiteHeader } from "@/components/site/Header";
import { SiteFooter } from "@/components/site/Footer";

export default function GiveLayout({ children }: LayoutProps<"/give">) {
  return (
    <>
      <SiteHeader overlay />
      <main className="min-h-dvh">{children}</main>
      <SiteFooter />
    </>
  );
}
