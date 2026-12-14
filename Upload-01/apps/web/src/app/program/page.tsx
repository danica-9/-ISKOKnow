import ProgramView from "@/components/ProgramView";
import { getSite } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Program" };

export default async function Page() {
  const { programs, branding } = await getSite();
  return (
    <section className="panel on"><div className="w">
      <h2>Programs</h2>
      {branding.programsIntro && <p className="intro">{branding.programsIntro}</p>}
      <ProgramView programs={programs} />
    </div></section>
  );
}
