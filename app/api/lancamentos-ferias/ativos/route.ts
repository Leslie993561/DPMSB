import { filtrarPorEquipeFerias } from "@/lib/acesso/equipeGestor";
import { listarLancamentosAtivosComContexto } from "@/lib/db/lancamentosFerias";

export const runtime = "nodejs";

export async function GET() {
  const lancamentos = await listarLancamentosAtivosComContexto();
  // Gestor comum só vê os lançamentos da própria equipe (e os dele).
  return Response.json({ lancamentos: await filtrarPorEquipeFerias(lancamentos, (l) => l.colaboradorId) });
}
