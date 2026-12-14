import type { Metadata } from "next";
import { Manrope, Montserrat } from "next/font/google";
import "./globals.css";
import "./gradknow.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import HideOnAdmin from "@/components/HideOnAdmin";
import { assistantLabel, getSite, splitName } from "@/lib/repo";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], weight: ["400", "500", "600"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700", "800"] });

// Branding is edited in the admin page, so every page is rendered per request.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { branding: b } = await getSite();
  return {
    title: { default: b.tagline ? `${b.systemName}: ${b.tagline}` : b.systemName, template: `%s | ${b.systemName}` },
    description: b.tagline || b.systemName,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { branding: b } = await getSite();
  const [name, accent] = splitName(b.systemName);
  return (
    <html lang="en" className={`${manrope.variable} ${montserrat.variable}`}>
      <body>
        <Nav name={name} accent={accent} ask={assistantLabel(b)} />
        <main>{children}</main>
        <HideOnAdmin><Footer /></HideOnAdmin>
      </body>
    </html>
  );
}
