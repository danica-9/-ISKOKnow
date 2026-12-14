import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { latestReport, runEval } from "@/lib/rag/eval";

/** Admin only. GET = last saved evaluation. POST = run it now ({"answers": true} also grades Claude's answers). */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json((await latestReport()) || { report: null });
}
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await runEval({ answers: !!body?.answers }));
}
