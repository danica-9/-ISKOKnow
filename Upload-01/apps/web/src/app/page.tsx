import Image from "next/image";
import Link from "next/link";
import { MEDS_HTML } from "@/components/meds";
import { assistantLabel, getSite, splitName } from "@/lib/repo";

export const dynamic = "force-dynamic";

const features = (ask: string): [string, string, string, string][] => [
  ["", `${ask} Chat Assistant`, "The main way in. Ask in plain language and get answers from official content.", "/ask"],
  ["t", "Document Repository", "Stores important and official forms and documents in one place.", "/documents"],
  ["m", "Smart Document Search", "Helps users quickly find the documents or information they need.", "/documents"],
  ["", "Enrollment Guide", "Provides enrollment steps, requirements and other related information.", "/enrollment"],
  ["t", "Policies and Guidelines", "Organizes important rules and guidelines in one place.", "/policies"],
  ["m", "Program Information", "Basic information about the programs offered, their specializations and curriculum.", "/program"],
  ["", "Document Management", "Lets authorized users upload, update and organize documents.", "/admin"],
];
const STEPS: [string, string][] = [
  ["Collect", "Program details, forms and approved documents go into one repository."],
  ["Organize", "Content is sorted by type, program and student stage."],
  ["Answer", "The AI assistant retrieves from official content and points to the source."],
  ["Maintain", "Authorized staff keep entries current each school year."],
];

export default async function Home() {
  const { branding: b } = await getSite();
  const [name, accent] = splitName(b.systemName), ask = assistantLabel(b);
  return (
    <section className="panel home on">
      <header className="hero"><div className="w">
        {b.organization && <p className="univ">{b.organization}</p>}
        {!!b.logos.length && <div className="logos">
          {b.logos.map((l, i) => <Image key={l.src + i} src={l.src} alt={l.alt} width={112} height={112} priority unoptimized />)}
        </div>}
        <h1>{name}{accent && <em>{accent}</em>}</h1>
        {b.tagline && <p className="sub"><i></i>{b.tagline}<i></i></p>}
        {!!b.heroPrograms.length && <div className="progs">
          {b.heroPrograms.map((x, i) => <div key={i}><small>{x.pre}</small><b>{x.main}</b><span>{x.short}</span></div>)}
        </div>}
        <div className="btns"><Link className="btn b1" href="/ask">Ask {ask}</Link><Link className="btn b2" href="/documents">Search Documents</Link></div>
        <div className="meds" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MEDS_HTML }} />
        {b.schoolYear && <p className="sy"><i></i>{b.schoolYear}<i></i></p>}
      </div></header>

      <div className="fsec"><div className="w">
        <h2>Seven tools, one system</h2>
        <p className="intro">{name}{accent} brings the organization’s knowledge together for applicants, students, advisers and staff.</p>
        <div className="fl">{features(ask).map(([c, t, d, href]) => (
          <Link key={t} href={href} className={"c " + c}><h3>{t}</h3><p>{d}</p></Link>
        ))}</div>
      </div></div>

      <div className="fsec"><div className="w split">
        <div>
          <h2>Knowledge that stays with the program</h2>
          <p className="intro" style={{ margin: 0 }}>Answers about the program often sit in Facebook posts, chat threads and individual memory. {name}{accent} gathers them into one organized system{b.unitName ? <> maintained by {b.unitName}</> : null}.</p>
        </div>
        <ol className="steps">{STEPS.map(([t, d]) => <li key={t}><b>{t}</b>{d}</li>)}</ol>
      </div></div>
    </section>
  );
}
