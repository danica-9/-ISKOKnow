"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, type Doc, type Enrollment, type Group, type Program, type Site } from "@/lib/types";
import { assistantLabel, splitName } from "@/lib/names";

type Stats = { documents: number; chunks: number; ai: boolean; questions: { t: number; q: string; hit: boolean }[] };
const TABS = ["Dashboard", "Documents", "Branding", "Site content", "Questions"] as const;

export default function AdminPanel({ enabled, authed }: { enabled: boolean; authed: boolean }) {
  const router = useRouter();
  const [ok, setOk] = useState(authed);
  const [showPw, setShowPw] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Dashboard");
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [site, setSite] = useState<Site | null>(null);
  const [enr, setEnr] = useState<Enrollment | null>(null);

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([fetch("/api/admin/stats"), fetch("/api/admin/docs"), fetch("/api/admin/content")]);
    if (a.status === 401) { setOk(false); return; }
    setStats(await a.json()); setDocs(await b.json());
    const j: { site: Site; enrollment: Enrollment } = await c.json();
    setSite(j.site); setEnr(j.enrollment);
  }, []);
  useEffect(() => {
    if (!ok) return;
    let cancelled = false;
    void (async () => {
      const [a, b, c] = await Promise.all([fetch("/api/admin/stats"), fetch("/api/admin/docs"), fetch("/api/admin/content")]);
      if (cancelled) return;
      if (a.status === 401) { setOk(false); return; }
      setStats(await a.json()); setDocs(await b.json());
      const j: { site: Site; enrollment: Enrollment } = await c.json();
      if (cancelled) return;
      setSite(j.site); setEnr(j.enrollment);
    })();
    return () => { cancelled = true; };
  }, [ok]);

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: new FormData(e.currentTarget).get("password") }) });
    if (r.ok) { setMsg(null); setOk(true); } else setMsg({ t: (await r.json()).error, err: true });
  }
  async function logout() { await fetch("/api/admin/login", { method: "DELETE" }); setOk(false); }
  async function saveDoc(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, r = await fetch("/api/admin/docs", { method: "POST", body: new FormData(form) });
    const j = await r.json();
    if (r.ok) { setMsg({ t: `Saved “${j.title}”. The AI and Documents page are updated.` }); form.reset(); load(); router.refresh(); } else setMsg({ t: j.error, err: true });
  }
  async function del(id: string) {
    if (!confirm("Delete this document?")) return;
    await fetch("/api/admin/docs?id=" + id, { method: "DELETE" }); load(); router.refresh();
  }
  async function saveContent(name: "site" | "enrollment", value: Site | Enrollment) {
    const r = await fetch("/api/admin/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, value }) });
    setMsg(r.ok ? { t: `Saved ${name} content.` } : { t: (await r.json()).error, err: true });
    if (r.ok) { load(); router.refresh(); }
  }

  if (!enabled) return <p className="note">Staff access is off. Set <code>ADMIN_PASSWORD</code> in <code>apps/web/.env.local</code> and restart. (Prototype auth; Supabase Auth roles are on the roadmap.)</p>;
  if (!ok) return (
    <form className="adm gate" onSubmit={login}>
      <label>Staff password
        <span className="pw">
          <input name="password" type={showPw ? "text" : "password"} autoComplete="current-password" required />
          <button type="button" className="eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw} title={showPw ? "Hide password" : "Show password"}>
            {showPw ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 20C5 20 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M1 1l22 22" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
            )}
          </button>
        </span>
      </label>
      <button className="btn b1">Sign in</button>
      {msg && <p className="er">{msg.t}</p>}
    </form>
  );

  return (
    <div className="adm">
      <div className="sw">
        {TABS.map((t) => <button key={t} className={t === tab ? "on" : ""} onClick={() => { setTab(t); setMsg(null); }}>{t}</button>)}
        <button onClick={logout}>Sign out</button>
      </div>
      {msg && <p className={msg.err ? "er" : "ok"}>{msg.t}</p>}

      {tab === "Dashboard" && stats && (
        <div className="stats">
          <div><b>{stats.documents}</b>documents</div><div><b>{stats.chunks}</b>searchable chunks</div>
          <div><b>{stats.questions.length}</b>recent questions</div><div><b>{stats.ai ? "On" : "Built-in"}</b>AI engine</div>
        </div>
      )}

      {tab === "Documents" && (
        <>
          <form className="c adm" onSubmit={saveDoc}>
            <h3>Add or replace a document</h3>
            <div className="row">
              <label>Title (same title replaces)<input name="title" required /></label>
              <label>Category<select name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            </div>
            <label>Short description<input name="description" /></label>
            <label>Summary (optional, shown when students click Summarize)<input name="summary" /></label>
            <label>Downloadable file (.pdf .docx .xlsx .pptx .txt .md)<input name="file" type="file" /></label>
            <label>Document text for the AI (auto-filled from .txt/.md)<textarea name="text" /></label>
            <button className="btn b1">Save document</button>
          </form>
          <table><thead><tr><th>Title</th><th>Category</th><th>File</th><th /></tr></thead><tbody>
            {docs.map((d) => <tr key={d.id}><td>{d.title}</td><td>{d.category}</td><td>{d.file || "—"}</td><td><button className="btn b2" onClick={() => del(d.id)}>Delete</button></td></tr>)}
          </tbody></table>
        </>
      )}

      {tab === "Branding" && site && (
        <BrandingForm site={site} onChange={setSite} onError={(t) => setMsg({ t, err: true })} onSave={() => saveContent("site", cleanSite(site))} />
      )}

      {tab === "Site content" && site && enr && (
        <>
          <SiteForm site={site} onChange={setSite} onSave={() => saveContent("site", cleanSite(site))} />
          <EnrollmentForm enr={enr} onChange={setEnr} onSave={() => saveContent("enrollment", cleanEnrollment(enr))} />
        </>
      )}

      {tab === "Questions" && stats && (
        <table><thead><tr><th>When</th><th>Question</th><th>Answered</th></tr></thead><tbody>
          {stats.questions.map((x, i) => <tr key={i}><td>{new Date(x.t * 1000).toLocaleString()}</td><td>{x.q}</td><td>{x.hit ? "Yes" : "No answer: add a document"}</td></tr>)}
        </tbody></table>
      )}
    </div>
  );
}

/* ---------- Site content editors (plain forms, no code) ---------- */
const lines = (v: string) => v.split("\n");
const clean = (a: string[]) => a.map((x) => x.trim()).filter(Boolean);
const move = <T,>(a: T[], i: number, d: number) => { const b = [...a], j = i + d; if (j < 0 || j >= b.length) return b; [b[i], b[j]] = [b[j], b[i]]; return b; };
const upd = <T,>(a: T[], i: number, patch: Partial<T>) => a.map((x, n) => (n === i ? { ...x, ...patch } : x));
const slugId = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "program";

function cleanSite(s: Site): Site {
  const b = s.branding, t = (v: string) => v.trim();
  return {
    branding: {
      systemName: t(b.systemName) || "System", assistantName: t(b.assistantName), tagline: t(b.tagline), organization: t(b.organization),
      unitName: t(b.unitName), copyright: t(b.copyright), schoolYear: t(b.schoolYear), assistantLogo: b.assistantLogo,
      logos: b.logos.filter((l) => l.src), programsIntro: t(b.programsIntro), askChips: clean(b.askChips),
      heroPrograms: b.heroPrograms.map((p) => ({ pre: t(p.pre), main: t(p.main), short: t(p.short) })).filter((p) => p.pre || p.main || p.short),
    },
    footer: { servicesTitle: t(s.footer.servicesTitle) || "ONLINE SERVICES", services: s.footer.services.map((x) => ({ label: t(x.label), url: t(x.url) })).filter((x) => x.label && x.url) },
    contacts: { chair: s.contacts.chair.trim(), emails: clean(s.contacts.emails), phone: s.contacts.phone.trim(), facebook: s.contacts.facebook.trim() },
    programs: s.programs.map((p) => ({
      ...p, id: p.id || slugId(p.short || p.name), name: p.name.trim(), short: p.short.trim(), intro: p.intro.trim(),
      specializations: clean(p.specializations),
      groups: p.groups.filter((g) => g.name.trim()).map((g) => ({ name: g.name.trim(), units: Number(g.units) || 0, subjects: clean(g.subjects) })),
    })),
  };
}
function cleanEnrollment(e: Enrollment): Enrollment {
  return {
    intro: e.intro.trim(), link: { label: e.link.label.trim(), url: e.link.url.trim() },
    steps: e.steps.filter((x) => x.title.trim() || x.text.trim()).map((x) => ({ title: x.title.trim(), text: x.text.trim() })),
    sections: e.sections.filter((x) => x.title.trim()).map((x) => ({ title: x.title.trim(), items: clean(x.items), note: x.note.trim() })),
  };
}

function Bar({ i, n, onMove, onRemove }: { i: number; n: number; onMove: (d: number) => void; onRemove: () => void }) {
  return (
    <div className="row" style={{ gridTemplateColumns: "repeat(3, auto)", justifyContent: "end", gap: 8 }}>
      <button type="button" className="btn b2" disabled={i === 0} onClick={() => onMove(-1)}>↑ Up</button>
      <button type="button" className="btn b2" disabled={i === n - 1} onClick={() => onMove(1)}>↓ Down</button>
      <button type="button" className="btn b2" onClick={() => confirm("Remove this?") && onRemove()}>Remove</button>
    </div>
  );
}

function SiteForm({ site, onChange, onSave }: { site: Site; onChange: (s: Site) => void; onSave: () => void }) {
  const c = site.contacts;
  const setC = (patch: Partial<Site["contacts"]>) => onChange({ ...site, contacts: { ...c, ...patch } });
  const setP = (i: number, patch: Partial<Program>) => onChange({ ...site, programs: upd(site.programs, i, patch) });
  const setG = (pi: number, gi: number, patch: Partial<Group>) => setP(pi, { groups: upd(site.programs[pi].groups, gi, patch) });
  return (
    <div className="c adm">
      <h3>Contacts</h3>
      <div className="row">
        <label>Program Chair<input value={c.chair} onChange={(e) => setC({ chair: e.target.value })} /></label>
        <label>Phone<input value={c.phone} onChange={(e) => setC({ phone: e.target.value })} /></label>
        <label>Facebook page link<input value={c.facebook} onChange={(e) => setC({ facebook: e.target.value })} /></label>
      </div>
      <label>Email addresses (one per line)
        <textarea value={c.emails.join("\n")} onChange={(e) => setC({ emails: lines(e.target.value) })} style={{ minHeight: 70 }} />
      </label>

      <h3>Programs</h3>
      {site.programs.map((p, pi) => (
        <div key={pi} className="c adm t">
          <Bar i={pi} n={site.programs.length} onMove={(d) => onChange({ ...site, programs: move(site.programs, pi, d) })} onRemove={() => onChange({ ...site, programs: site.programs.filter((_, n) => n !== pi) })} />
          <div className="row">
            <label>Program name<input value={p.name} onChange={(e) => setP(pi, { name: e.target.value })} /></label>
            <label>Short name (e.g. MS CpE)<input value={p.short} onChange={(e) => setP(pi, { short: e.target.value })} /></label>
          </div>
          <label>Description<textarea value={p.intro} onChange={(e) => setP(pi, { intro: e.target.value })} style={{ minHeight: 90 }} /></label>
          <label>Specializations (one per line)
            <textarea value={p.specializations.join("\n")} onChange={(e) => setP(pi, { specializations: lines(e.target.value) })} style={{ minHeight: 90 }} />
          </label>
          <h3>Curriculum groups</h3>
          {p.groups.map((g, gi) => (
            <div key={gi} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
              <div className="row">
                <label>Group name (e.g. Core, Major)<input value={g.name} onChange={(e) => setG(pi, gi, { name: e.target.value })} /></label>
                <label>Units<input type="number" min={0} value={g.units} onChange={(e) => setG(pi, gi, { units: Number(e.target.value) })} /></label>
              </div>
              <label>Subjects (one per line)
                <textarea value={g.subjects.join("\n")} onChange={(e) => setG(pi, gi, { subjects: lines(e.target.value) })} style={{ minHeight: 110 }} />
              </label>
              <Bar i={gi} n={p.groups.length} onMove={(d) => setP(pi, { groups: move(p.groups, gi, d) })} onRemove={() => setP(pi, { groups: p.groups.filter((_, n) => n !== gi) })} />
            </div>
          ))}
          <button type="button" className="btn b2" onClick={() => setP(pi, { groups: [...p.groups, { name: "", units: 0, subjects: [] }] })}>+ Add curriculum group</button>
        </div>
      ))}
      <button type="button" className="btn b2" onClick={() => onChange({ ...site, programs: [...site.programs, { id: "", name: "", short: "", intro: "", specializations: [], groups: [] }] })}>+ Add program</button>
      <button type="button" className="btn b1" onClick={onSave}>Save site content</button>
    </div>
  );
}

function EnrollmentForm({ enr, onChange, onSave }: { enr: Enrollment; onChange: (e: Enrollment) => void; onSave: () => void }) {
  return (
    <div className="c adm">
      <h3>Enrollment guide</h3>
      <label>Introduction<textarea value={enr.intro} onChange={(e) => onChange({ ...enr, intro: e.target.value })} style={{ minHeight: 90 }} /></label>
      <div className="row">
        <label>Apply button text<input value={enr.link.label} onChange={(e) => onChange({ ...enr, link: { ...enr.link, label: e.target.value } })} /></label>
        <label>Apply link (URL)<input value={enr.link.url} onChange={(e) => onChange({ ...enr, link: { ...enr.link, url: e.target.value } })} /></label>
      </div>

      <h3>Steps</h3>
      {enr.steps.map((st, i) => (
        <div key={i} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
          <label>Step {i + 1} title<input value={st.title} onChange={(e) => onChange({ ...enr, steps: upd(enr.steps, i, { title: e.target.value }) })} /></label>
          <label>Details<textarea value={st.text} onChange={(e) => onChange({ ...enr, steps: upd(enr.steps, i, { text: e.target.value }) })} style={{ minHeight: 80 }} /></label>
          <Bar i={i} n={enr.steps.length} onMove={(d) => onChange({ ...enr, steps: move(enr.steps, i, d) })} onRemove={() => onChange({ ...enr, steps: enr.steps.filter((_, n) => n !== i) })} />
        </div>
      ))}
      <button type="button" className="btn b2" onClick={() => onChange({ ...enr, steps: [...enr.steps, { title: "", text: "" }] })}>+ Add step</button>

      <h3>Information sections</h3>
      {enr.sections.map((sec, i) => (
        <div key={i} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
          <label>Section title<input value={sec.title} onChange={(e) => onChange({ ...enr, sections: upd(enr.sections, i, { title: e.target.value }) })} /></label>
          <label>Items (one per line)
            <textarea value={sec.items.join("\n")} onChange={(e) => onChange({ ...enr, sections: upd(enr.sections, i, { items: lines(e.target.value) }) })} style={{ minHeight: 120 }} />
          </label>
          <label>Note (optional)<input value={sec.note} onChange={(e) => onChange({ ...enr, sections: upd(enr.sections, i, { note: e.target.value }) })} /></label>
          <Bar i={i} n={enr.sections.length} onMove={(d) => onChange({ ...enr, sections: move(enr.sections, i, d) })} onRemove={() => onChange({ ...enr, sections: enr.sections.filter((_, n) => n !== i) })} />
        </div>
      ))}
      <button type="button" className="btn b2" onClick={() => onChange({ ...enr, sections: [...enr.sections, { title: "", items: [], note: "" }] })}>+ Add section</button>
      <button type="button" className="btn b1" onClick={onSave}>Save enrollment guide</button>
    </div>
  );
}

/* ---------- Branding: name, logos, footer (the system is not tied to one school) ---------- */
async function uploadLogo(file: File): Promise<string> {
  const fd = new FormData(); fd.append("file", file);
  const r = await fetch("/api/admin/media", { method: "POST", body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Upload failed.");
  return j.url as string;
}

function LogoPicker({ src, label, onPick, onClear, onError }: { src: string; label: string; onPick: (url: string) => void; onClear: () => void; onError: (t: string) => void }) {
  return (
    <div className="row" style={{ alignItems: "center", gridTemplateColumns: "72px 1fr" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" width={64} height={64} style={{ borderRadius: "50%", objectFit: "cover", width: 64, height: 64, border: "1px solid var(--line)" }} /> : <span className="note" style={{ padding: "18px 6px", textAlign: "center" }}>None</span>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label className="btn b2" style={{ cursor: "pointer", display: "inline-block" }}>{src ? "Change " : "Upload "}{label}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (f) { try { onPick(await uploadLogo(f)); } catch (x) { onError((x as Error).message); } }
          }} />
        </label>
        {!!src && <button type="button" className="btn b2" onClick={onClear}>Remove</button>}
      </div>
    </div>
  );
}

function BrandingForm({ site, onChange, onSave, onError }: { site: Site; onChange: (s: Site) => void; onSave: () => void; onError: (t: string) => void }) {
  const b = site.branding, f = site.footer;
  const setB = (patch: Partial<Site["branding"]>) => onChange({ ...site, branding: { ...b, ...patch } });
  const setF = (patch: Partial<Site["footer"]>) => onChange({ ...site, footer: { ...f, ...patch } });
  const [n1, n2] = splitName(b.systemName.trim() || "System");
  return (
    <div className="c adm">
      <h3>System name</h3>
      <div className="row">
        <label>System name (e.g. IskoKnow)<input value={b.systemName} maxLength={40} onChange={(e) => setB({ systemName: e.target.value })} /></label>
        <label>Assistant name (leave blank to use the first part of the name)<input value={b.assistantName} maxLength={30} placeholder={splitName(b.systemName)[0]} onChange={(e) => setB({ assistantName: e.target.value })} /></label>
      </div>
      <p className="note" style={{ margin: 0 }}>
        Shown as <b style={{ color: "var(--txt)" }}>{n1}</b><b style={{ color: "var(--gold)" }}>{n2}</b>. The chat button and page become <b style={{ color: "var(--txt)" }}>“Ask {assistantLabel({ ...b, systemName: b.systemName.trim() || "System" })}”</b>.
        A capital letter in the middle of the name (IskoKnow) gives the two-colour look.
      </p>
      <div className="row">
        <label>Tagline (under the name on the home page)<input value={b.tagline} onChange={(e) => setB({ tagline: e.target.value })} /></label>
        <label>Organization (above the logos)<input value={b.organization} onChange={(e) => setB({ organization: e.target.value })} /></label>
        <label>Office / program short name (e.g. GSCpE)<input value={b.unitName} onChange={(e) => setB({ unitName: e.target.value })} /></label>
        <label>School year (blank hides it)<input value={b.schoolYear} placeholder="SY 2026 – 2027" onChange={(e) => setB({ schoolYear: e.target.value })} /></label>
      </div>

      <h3>Logos</h3>
      <p className="note" style={{ margin: 0 }}>Home page logos (PNG, JPG, WEBP, GIF or SVG, up to 2 MB, square works best). Remove them all to show no logo.</p>
      {b.logos.map((l, i) => (
        <div key={i} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
          <LogoPicker src={l.src} label="logo" onError={onError} onPick={(url) => setB({ logos: upd(b.logos, i, { src: url }) })} onClear={() => setB({ logos: b.logos.filter((_, n) => n !== i) })} />
          <label>Description (for screen readers)<input value={l.alt} onChange={(e) => setB({ logos: upd(b.logos, i, { alt: e.target.value }) })} /></label>
          <Bar i={i} n={b.logos.length} onMove={(d) => setB({ logos: move(b.logos, i, d) })} onRemove={() => setB({ logos: b.logos.filter((_, n) => n !== i) })} />
        </div>
      ))}
      {b.logos.length < 6 && (
        <label className="btn b2" style={{ cursor: "pointer", display: "inline-block", justifySelf: "start" }}>+ Add logo
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onChange={async (e) => {
            const file = e.target.files?.[0]; e.target.value = "";
            if (file) { try { const url = await uploadLogo(file); setB({ logos: [...b.logos, { src: url, alt: "Logo" }] }); } catch (x) { onError((x as Error).message); } }
          }} />
        </label>
      )}

      <h3>Assistant chat</h3>
      <LogoPicker src={b.assistantLogo} label="assistant logo" onError={onError} onPick={(url) => setB({ assistantLogo: url })} onClear={() => setB({ assistantLogo: "" })} />
      <label>Suggestion buttons (one per line)
        <textarea value={b.askChips.join("\n")} onChange={(e) => setB({ askChips: lines(e.target.value) })} style={{ minHeight: 110 }} />
      </label>

      <h3>Home page programs</h3>
      {b.heroPrograms.map((p, i) => (
        <div key={i} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
          <div className="row">
            <label>Small text (e.g. Master of Science in)<input value={p.pre} onChange={(e) => setB({ heroPrograms: upd(b.heroPrograms, i, { pre: e.target.value }) })} /></label>
            <label>Big text (e.g. Computer Engineering)<input value={p.main} onChange={(e) => setB({ heroPrograms: upd(b.heroPrograms, i, { main: e.target.value }) })} /></label>
            <label>Abbreviation (e.g. (MS CpE))<input value={p.short} onChange={(e) => setB({ heroPrograms: upd(b.heroPrograms, i, { short: e.target.value }) })} /></label>
          </div>
          <Bar i={i} n={b.heroPrograms.length} onMove={(d) => setB({ heroPrograms: move(b.heroPrograms, i, d) })} onRemove={() => setB({ heroPrograms: b.heroPrograms.filter((_, n) => n !== i) })} />
        </div>
      ))}
      {b.heroPrograms.length < 4 && <button type="button" className="btn b2" style={{ justifySelf: "start" }} onClick={() => setB({ heroPrograms: [...b.heroPrograms, { pre: "", main: "", short: "" }] })}>+ Add program</button>}
      <label>Sentence under the “Programs” heading<input value={b.programsIntro} onChange={(e) => setB({ programsIntro: e.target.value })} /></label>

      <h3>Footer</h3>
      <label>Copyright line<input value={b.copyright} onChange={(e) => setB({ copyright: e.target.value })} /></label>
      <label>Links column title<input value={f.servicesTitle} onChange={(e) => setF({ servicesTitle: e.target.value })} /></label>
      {f.services.map((sv, i) => (
        <div key={i} className="adm" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 14 }}>
          <div className="row">
            <label>Link text<input value={sv.label} onChange={(e) => setF({ services: upd(f.services, i, { label: e.target.value }) })} /></label>
            <label>Link address (https://…)<input value={sv.url} onChange={(e) => setF({ services: upd(f.services, i, { url: e.target.value }) })} /></label>
          </div>
          <Bar i={i} n={f.services.length} onMove={(d) => setF({ services: move(f.services, i, d) })} onRemove={() => setF({ services: f.services.filter((_, n) => n !== i) })} />
        </div>
      ))}
      <button type="button" className="btn b2" style={{ justifySelf: "start" }} onClick={() => setF({ services: [...f.services, { label: "", url: "" }] })}>+ Add link</button>

      <button type="button" className="btn b1" onClick={onSave}>Save branding</button>
    </div>
  );
}
