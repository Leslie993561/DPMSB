import { obterSessaoAtual } from "@/lib/auth/sessao";
import { listarFotos } from "@/lib/db/colaboradorFotos";

export const runtime = "nodejs";

/** Mapa { colaboradorId: atualizadoEm } de quem já tem foto — a imagem em si vem de /api/colaboradores/[id]/foto. */
export async function GET() {
  if (!(await obterSessaoAtual())) return Response.json({ erro: "Sem permissão." }, { status: 401 });
  return Response.json({ fotos: await listarFotos() });
}
