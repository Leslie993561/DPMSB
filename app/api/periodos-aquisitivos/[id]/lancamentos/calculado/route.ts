import { z } from "zod";
import { podeLancarFeriasDe } from "@/lib/acesso/equipeGestor";
import { buscarPeriodo } from "@/lib/db/periodosAquisitivos";
import { ErroValidacaoFerias, criarLancamentoCalculado } from "@/lib/db/lancamentosFerias";

export const runtime = "nodejs";

const schema = z.object({
  diasSolicitados: z.coerce.number().min(1),
  dataInicioPrevista: z.iso.date(),
  abonoSolicitado: z.coerce.boolean().default(false),
  adiantamento13: z.coerce.boolean().default(false),
  operador: z.string().trim().min(1, "Informe o nome do operador antes de continuar."),
});

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/periodos-aquisitivos/[id]/lancamentos/calculado">,
) {
  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ erro: "Dados inválidos", detalhes: parsed.error.issues }, { status: 400 });
  }

  // Gestor programa a própria equipe e o próprio período (autoagendamento).
  const periodo = await buscarPeriodo(Number(id));
  if (periodo && !(await podeLancarFeriasDe(periodo.colaboradorId))) {
    return Response.json({ erro: "Colaborador fora da sua equipe." }, { status: 403 });
  }

  try {
    const lancamento = await criarLancamentoCalculado({
      periodoAquisitivoId: Number(id),
      diasSolicitados: parsed.data.diasSolicitados,
      dataInicioPrevista: parsed.data.dataInicioPrevista,
      abonoSolicitado: parsed.data.abonoSolicitado,
      adiantamento13: parsed.data.adiantamento13,
      operador: parsed.data.operador,
    });
    return Response.json({ lancamento }, { status: 201 });
  } catch (err) {
    if (err instanceof ErroValidacaoFerias) {
      return Response.json({ erro: err.message }, { status: 400 });
    }
    // Resposta sempre em JSON: um throw solto vira página de erro (HTML) e a
    // tela só conseguia dizer "falha de comunicação".
    console.error("[lancamento calculado] erro inesperado", err);
    const detalhe = err instanceof Error ? err.message : String(err);
    return Response.json({ erro: `Erro ao gravar a programação: ${detalhe}` }, { status: 500 });
  }
}
