import { podeLancarFeriasDe } from "@/lib/acesso/equipeGestor";
import { listarPorPeriodo } from "@/lib/db/lancamentosFerias";
import { buscarPeriodo } from "@/lib/db/periodosAquisitivos";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/periodos-aquisitivos/[id]/lancamentos">,
) {
  const { id } = await ctx.params;
  const periodo = await buscarPeriodo(Number(id));
  if (periodo && !(await podeLancarFeriasDe(periodo.colaboradorId))) {
    return Response.json({ erro: "Colaborador fora da sua equipe." }, { status: 403 });
  }
  return Response.json({ lancamentos: await listarPorPeriodo(Number(id)) });
}
