import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getIndex, aiEnabled } from "@/lib/retrieval";
import { status } from "@/lib/rag/models";
import { readQuestions } from "@/lib/repo";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const ix = await getIndex();
  return NextResponse.json({
    documents: ix.docs.length, chunks: ix.chunks.length,
    ai: aiEnabled(),
    engine: { embeddings: status.embed.state, reranker: status.rerank.state },
    questions: await readQuestions(),
  });
}
