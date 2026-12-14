import Ask from "@/components/Ask";
import { assistantLabel, getSite } from "@/lib/repo";

export async function generateMetadata() {
  return { title: "Ask " + assistantLabel((await getSite()).branding) };
}

export default async function Page() {
  const { branding: b } = await getSite();
  return <Ask systemName={b.systemName} assistant={assistantLabel(b)} logo={b.assistantLogo} unit={b.unitName} chips={b.askChips} />;
}
