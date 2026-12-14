"use client";
import { type FormEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";

import { language } from "../lib/rag/language";

const linkText = (text: string) => text.split(/(https:\/\/(?:www\.)?pup\.edu\.ph\/[^\s<>]+)/g).map((part,i) => i % 2 ? <a key={i} href={part.replace(/[.,;)]$/, "")} target="_blank" rel="noopener noreferrer">{part}</a> : part);
type Msg = { id: number; text: string; user?: boolean; sources?: string[]; documents?: { title: string; url: string }[]; lang?: "en" | "fil"; err?: boolean; pending?: boolean; mode?: "official" | "general" | "unavailable" };
type Props = { systemName: string; assistant: string; logo: string; unit: string; chips: string[] };

export default function Ask({ systemName, assistant, logo, unit, chips }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const active = useRef<AbortController | null>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);
  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => { document.body.classList.add("chat"); return () => document.body.classList.remove("chat"); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function ask(text: string) {
    text = text.trim();
    if (!text || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true); setSeconds(0); setQ("");
    const timeout = window.setTimeout(() => controller.abort("timeout"), 42000);
    const id = nextId.current;
    nextId.current += 2;
    // recent turns (without the "Thinking…" placeholder or error notes) so the assistant understands follow-up questions
    const history = msgs.filter((m) => !m.pending && !m.err).slice(-6).map((m) => ({ role: m.user ? "user" : "assistant", content: m.text }));
    setMsgs((m) => [...m, { id, text, user: true }, { id: id + 1, text: "", pending: true }]);
    let reply: Msg;
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, history }), signal: controller.signal });
      if (!r.ok) throw new Error();
      const j = await r.json();
      reply = { id: id + 1, text: j.answer, sources: j.sources, documents: j.documents, lang: language(text), mode: j.mode, err: j.mode === "unavailable" };
    } catch {
      reply = { id: id + 1, text: controller.signal.aborted ? (controller.signal.reason === "timeout" ? (language(text) === "fil" ? "Masyadong matagal ang paghihintay. Pakisubukan ang mas maikling tanong." : "This request took too long. Please try a shorter question.") : (language(text) === "fil" ? "Itinigil ang pagsagot." : "Response stopped.")) : (language(text) === "fil" ? "Hindi makakonekta sa server. Pakisubukan muli." : `I can’t reach the ${systemName} server right now. Please try again in a moment.`), err: true, lang: language(text) };
    }
    window.clearTimeout(timeout);
    if (active.current === controller) {
      active.current = null;
      setMsgs((m) => m.map((x) => (x.id === id + 1 ? reply : x)));
      setBusy(false);
    }
  }

  return (
    <section className="panel ask on">
      <div className="gpt">
        <div id="log">
          {!msgs.length && (
            <div className="empty">
              {logo && <Image src={logo} alt="" width={72} height={72} unoptimized />}
              <h2>How can I help you today?</h2>
              <p>Ask about Graduate School admission, enrollment, fees, programs, or downloadable forms.</p>
              <div className="chips">{chips.map((c) => <button key={c} onClick={() => ask(c)}>{c}</button>)}</div>
            </div>
          )}
          {msgs.map((m) => (
            <div key={m.id} className={m.user ? "m1" : "m2"}>
              {m.pending ? <div className="ask-wait" role="status"><span className="ask-dots" aria-hidden="true"><i/><i/><i/></span>{seconds < 3 ? "Preparing your answer…" : seconds < 10 ? "Working on your question…" : "Still working — you can stop waiting."} <small>{seconds > 0 ? `${seconds}s` : ""}</small></div> : <>
                {m.mode === "official" && <div className="ask-mode">{m.lang === "fil" ? "Mga talaan ng paaralan" : "School knowledge base"}</div>}
                {m.mode === "general" && <div className="ask-mode">{m.lang === "fil" ? "Pangkalahatang tulong · hindi opisyal na impormasyon" : "General assistance · not official school information"}</div>}
                {m.user ? m.text : linkText(m.text)}
              </>}
              {!!m.documents?.length && <div className="ask-documents"><strong>{m.lang === "fil" ? "Mga dokumentong maaaring i-download" : "Available documents"}</strong>{m.documents.map(d => <a key={d.url} href={d.url} download>{d.title}<span>{m.lang === "fil" ? "I-download" : "Download"}</span></a>)}</div>}
              {!!m.sources?.length && <div className="src">{m.lang === "fil" ? "Sanggunian: " : "Sources: "}{m.sources.join(" · ")}</div>}
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="gf" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Message ${assistant}`} aria-label="Your question" autoComplete="off" />
          {busy ? <button type="button" aria-label="Stop waiting" title="Stop waiting" onClick={() => active.current?.abort("stopped")}>■</button> : <button type="submit" aria-label="Send" disabled={!q.trim()}>↑</button>}
        </form>
        <p className="gn">{assistant} uses {unit || systemName} uploaded school records for inquiries. Confirm official details with the Registrar or Program Chair.</p>
      </div>
    </section>
  );
}
