import { NextResponse } from "next/server";
import { answer } from "@/lib/retrieval";
import { language } from "@/lib/rag/language";
import { logQuestion } from "@/lib/repo";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const q = typeof body?.message === "string" ? body.message.trim().slice(0, 1000) : "";
  if (!q) return NextResponse.json({ error: "empty" }, { status: 400 });
  try {
    const r = await answer(q, body?.history);
    // General chat may contain unrelated personal information. Only log school inquiries.
    if (r.mode === "official") void logQuestion(q, r.hit).catch(() => {});
    return NextResponse.json({ answer: r.answer, sources: r.sources, documents: r.documents || [], mode: r.mode });
  } catch {
    return NextResponse.json({ answer: language(q) === "fil" ? "Hindi ko nakumpleto ang kahilingan. Pakisubukan muli." : "I couldn't complete that request. Please try again in a moment.", sources: [], mode: "unavailable" });
  }
}
