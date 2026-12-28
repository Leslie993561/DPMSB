import "server-only";
import { getDb } from "./client";
import { obterOverridesRateio, type OverrideRateio } from "./beneficiosOverrides";
import { listarColaboradores } from "./colaboradores";
import { periodoNaFolha, diasUteisTrabalhados, VA_DIA_UTIL_DESLIGADO } from "@/lib/folha/vigencia";
import { casarPorNome } from "@/lib/folha/casarNome";
import { diasUteisDeFeriasNoMes, proporcionalAosDiasTrabalhados, type JanelaDeFerias } from "@/lib/folha/feriasNoMes";
import { diasUteisFeriadosNoMes, diasUteisParaTransporte } from "@/lib/folha/feriadosEmpresa";
import { listarProgramacaoFerias } from "./programacaoFerias";
import { obterDiasUteis } from "./beneficiosDiasUteis";
import { listarDiasSemExpediente } from "./beneficiosFeriados";
import { obterExtras, listarCompetenciasFechadas } from "./folhaBreakdown";
import { obterVariaveis, type ItemVariavel } from "./beneficiosVariaveis";
import { detalharTransporteDoMes, arredondar, VT_DIARIO_IMPLAUSIVEL, type OrigemTransporte } from "@/lib/calc";
import { obterTotaisInformados } from "./beneficiosTotais";

export interface LinhaRateio {
  colaboradorId: number;
  nome: string;
  cpf: string | null;
  vinculo: string | null;
  departamento: string | null;
  /** Centro de rateio informado no D365; `null` = o agrupamento deduz pelo departamento. */
  rateioD365: string | null;
  cidade: string | null;
  tipoTransporte: string;
  valeTransporte: number;
  /** "cadastro" = veio do valor por dia do colaborador; o resto é suprimento, e a tela avisa. */
  origemVt: OrigemTransporte;
  /** Parte descontada do empregado (Lei 7.418/85) — o custo líquido da empresa é valeTransporte menos isto. */
  descontoVtEmpregado: number;
  /** Valor por dia útil alto demais para ser passagem — provável valor mensal na coluna errada. */
  vtDiarioImplausivel: boolean;
  /** Dias úteis de férias na competência — abatidos do transporte e da mobilidade. */
  diasUteisDeFerias: number;
  /** Datas do gozo que causou o abatimento, para a tela poder explicar. */
  feriasNoMes: JanelaDeFerias[];
  /**
   * Dias úteis do mesmo gozo que caem em OUTRAS competências.
   *
   * A Edilcelia sai em 31/08 e volta em 13/09: um dia útil em agosto e nove em
   * setembro. Mostrar a janela inteira ao lado de "1 dia" parecia erro de
   * conta; este número deixa explícito onde estão os outros.
   */
  feriasFora: number;
  valeAlimentacao: number;
  /** Valor fixo do plano odontológico, cadastrado no Quadro de Colaboradores; sobrescrito quando a planilha de extras do Breakdown de Folha (Relatório detalhado) traz um valor diferente para o mês. */
  odontologico: number | null;
  solides: number | null;
  solidesSaude: number | null;
  flash: number | null;
  totalPass: number | null;
  bonificacao: number | null;
  outrosCustos: number | null;
  /** Soma de todas as planilhas de "Variável" importadas nessa competência para o colaborador — acumula, nunca sobrescreve. */
  variaveis: number;
  variaveisItens: ItemVariavel[];
}



function competenciaParaAnoMes(competencia: string): { ano: number; mes: number } {
  const [ano, mes] = competencia.split("-").map(Number);
  return { ano, mes };
}


/**
 * Rateio de benefícios do mês — VT/VA calculados a partir do cadastro (fonte
 * única de verdade), com override opcional por planilha importada (Importar
 * rateio) para casos em que o valor real do mês diverge do calculado.
 */
export async function gerarRateio(competencia: string): Promise<{ linhas: LinhaRateio[]; diasUteis: number }> {
  const { ano, mes } = competenciaParaAnoMes(competencia);
  const diasUteis = await obterDiasUteis(ano, mes);
  const extras = await obterOverridesRateio(competencia);
  // Feriados marcados no calendário do Rateio + feriados nacionais lançados no
  // Calendário do Portal ENDO (só se caem em dia útil) — só abatem o Vale-Transporte
  // (tipoTransporte diferente de vm_fixo); Mobilidade e Alimentação seguem os
  // dias úteis normais, por pedido do DP.
  // Férias atravessam a virada do ano (dez–jan): sem os feriados do ano vizinho,
  // o 25/12 contaria como dia útil ao olhar a competência de janeiro.
  const semExpediente = [
    ...new Set((await Promise.all([ano - 1, ano, ano + 1].map((a) => listarDiasSemExpediente(a)))).flat()),
  ].sort();
  const diasFeriadosEmpresa = diasUteisFeriadosNoMes(competencia, semExpediente);

  // Janelas de gozo vindas da Programação/Controle de Férias — a mesma fonte
  // que as duas telas usam. Cancelada não conta: as férias não vão acontecer.
  const feriasPorColaborador = new Map<number, JanelaDeFerias[]>();
  for (const item of await listarProgramacaoFerias()) {
    if (item.status === "cancelada") continue;
    const inicio = item.dataInicio;
    if (!inicio) continue;
    // Sem data de retorno registrada, o fim sai dos dias do lançamento — as
    // férias contam dias corridos a partir do início (Art. 130 CLT).
    const fim =
      item.dataRetorno ??
      new Date(new Date(`${inicio}T00:00:00Z`).getTime() + (item.dias - 1) * 86400000).toISOString().slice(0, 10);
    const atual = feriasPorColaborador.get(item.colaboradorId) ?? [];
    atual.push({ inicio, fim });
    feriasPorColaborador.set(item.colaboradorId, atual);
  }
  const extrasFolha = await obterExtras(competencia);
  const variaveis = await obterVariaveis(competencia);

  // Benefício é da folha CLT do mês: quem já saiu não recebe mais, quem ainda
  // não entrou não recebe ainda, e PJ não tem benefício nenhum — emite nota.
  // Sem este filtro o rateio listava desligados e PJs com valor cheio, e o
  // alerta de "sem valor de VT cadastrado" cobrava cadastro de gente que não
  // deveria estar na conta.
  // Quem entra ou sai no meio do mês conta só os dias úteis trabalhados (até o TRCT, no
  // mês da saída) — mesma regra do Breakdown, para os dois módulos fecharem.
  const doMes = (await listarColaboradores())
    .filter((c) => c.vinculo !== "PJ")
    .map((c) => ({ c, periodo: periodoNaFolha(c, competencia) }))
    .flatMap(({ c, periodo }) => (periodo ? [{ c, periodo, trabalho: diasUteisTrabalhados(periodo, competencia, diasUteis, semExpediente) }] : []));

  /** Dias úteis de todas as janelas, sem recorte de competência. */
  const diasUteisDeTodoOGozo = (janelas: JanelaDeFerias[], feriados: string[]): number =>
    janelas.reduce((soma, j) => {
      // Um mês por vez, para reusar a mesma contagem de dias úteis.
      const meses = new Set<string>();
      for (let d = new Date(`${j.inicio}T00:00:00Z`); d <= new Date(`${j.fim}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
        meses.add(d.toISOString().slice(0, 7));
      }
      return soma + Array.from(meses).reduce((s, m) => s + diasUteisDeFeriasNoMes(m, [j], feriados), 0);
    }, 0);

  const linhas: LinhaRateio[] = doMes.map(({ c, periodo, trabalho }) => {
    // Dia sem expediente não tem deslocamento: sai do VT e da mobilidade com valor
    // por dia. Só a mobilidade de valor fixo mensal e a alimentação ficam de fora.
    const diasBaseTransporte = diasUteisParaTransporte(c, diasUteis, diasFeriadosEmpresa);
    const transporte = detalharTransporteDoMes(c, diasBaseTransporte);

    // Transporte e mobilidade pagam deslocamento: em dia de férias não há
    // deslocamento. Alimentação fica fora — o DP paga o mês cheio.
    const janelas = feriasPorColaborador.get(c.id) ?? [];
    // Feriado dentro das férias não é dia útil de férias: não conta, nem para a
    // mobilidade de valor fixo mensal (01/01 em férias de dez–jan não abate).
    const diasDeFerias = diasUteisDeFeriasNoMes(competencia, janelas, semExpediente);
    const transporteDoPeriodo = trabalho.razao < 1 ? arredondar(transporte.bruto * trabalho.razao) : transporte.bruto;
    const transporteComFerias =
      diasDeFerias > 0
        ? arredondar(
            proporcionalAosDiasTrabalhados(
              transporteDoPeriodo,
              trabalho.razao < 1 ? Math.round(diasBaseTransporte * trabalho.razao) : diasBaseTransporte,
              diasDeFerias,
            ),
          )
        : transporteDoPeriodo;
    const override = extras.get(c.id);
    const extraFolha = extrasFolha.get(c.id);
    const variavelColaborador = variaveis.get(c.id);

    return {
      colaboradorId: c.id,
      nome: c.nome,
      cpf: c.cpf,
      vinculo: c.vinculo,
      departamento: c.departamento,
      rateioD365: c.rateioD365,
      cidade: c.cidade,
      tipoTransporte: c.tipoTransporte,
      // Bruto, não líquido: no rateio o que interessa é o valor do vale, que é
      // o que a operadora fatura. O desconto do empregado vai à parte.
      valeTransporte: override?.valeTransporte ?? transporteComFerias,
      descontoVtEmpregado: override?.valeTransporte !== null && override?.valeTransporte !== undefined ? 0 : transporte.descontoEmpregado,
      origemVt: override?.valeTransporte !== null && override?.valeTransporte !== undefined ? "cadastro" : transporte.origem,
      vtDiarioImplausivel:
        c.tipoTransporte !== "vm_fixo" && (c.valorTransporteDia ?? 0) > VT_DIARIO_IMPLAUSIVEL,
      // O override da planilha manda: se o DP informou o valor, ele já vem com
      // o desconto que quiser, e o portal não abate de novo por cima.
      diasUteisDeFerias:
        override?.valeTransporte !== null && override?.valeTransporte !== undefined ? 0 : diasDeFerias,
      feriasNoMes: janelas.filter((j) => diasUteisDeFeriasNoMes(competencia, [j], semExpediente) > 0),
      // Só as janelas que tocam ESTE mês entram na conta: contar as outras
      // férias da pessoa fazia a Elen, cujo gozo cabe todo em agosto, dizer que
      // tinha 21 dias úteis fora da competência.
      feriasFora: Math.max(
        0,
        diasUteisDeTodoOGozo(
          janelas.filter((j) => diasUteisDeFeriasNoMes(competencia, [j], semExpediente) > 0),
          semExpediente,
        ) - diasDeFerias,
      ),
      // Desligado no mês: R$ 38,21 por dia útil trabalhado (corte no TRCT); admitido no mês: proporcional.
      valeAlimentacao:
        override?.valeAlimentacao ??
        (periodo.desligadoNoMes
          ? arredondar(VA_DIA_UTIL_DESLIGADO * trabalho.dias)
          : trabalho.razao < 1
            ? arredondar((c.alimentacaoValor ?? 0) * trabalho.razao)
            : (c.alimentacaoValor ?? 0)),
      // Planilha importada manda; sem ela, vale o plano fixo do cadastro.
      odontologico: extraFolha?.odontologico ?? c.odontologicoValor ?? null,
      solides: extraFolha?.solides ?? null,
      solidesSaude: extraFolha?.solidesSaude ?? null,
      flash: extraFolha?.flash ?? null,
      totalPass: extraFolha?.totalPass ?? null,
      bonificacao: extraFolha?.bonificacao ?? null,
      outrosCustos: extraFolha?.outrosCustos ?? null,
      // Informado na planilha de rateio manda; senão, o calculado do mês (hoje,
      // o presente de aniversário lido do Quadro de Colaboradores).
      variaveis: override?.variaveis ?? variavelColaborador?.total ?? 0,
      variaveisItens: variavelColaborador?.itens ?? [],
    };
  });

  return { linhas, diasUteis };
}

export interface ResumoMensalBeneficios {
  mes: number;
  /** Vale transporte — por dia útil. */
  vt: number;
  /** Vale mobilidade — valor fixo do mês. */
  vm: number;
  /** Vale refeição. */
  vr: number;
  odontoPlataformas: number;
  brindes: number;
  variaveis: number;
  total: number;
  /**
   * Total que o DP informou para o mês, quando existe — para conferência com a
   * fatura da operadora. NÃO substitui o rateio: o dashboard mostra o rateio e
   * usa isto para apontar a diferença.
   */
  informadoVt: number | null;
  informadoVm: number | null;
  informadoVr: number | null;
  /** Há algum total informado neste mês. */
  informado: boolean;
  /** Mês fechado no Breakdown — não aceita mais edição em lugar nenhum do portal. */
  fechado: boolean;
}

/**
 * Custo de benefícios por mês do ano.
 *
 * O número que vale é o do RATEIO: a soma colaborador a colaborador que a aba
 * ao lado mostra. Antes o total informado pelo DP substituía essa soma, e o
 * topo do dashboard discordava da tabela logo abaixo sem que houvesse como
 * saber por quê — ao corrigir o VT de alguém no Quadro, o cartão não se mexia.
 *
 * O informado continua guardado e volta como `informadoVt/Vm/Vr`, para o
 * dashboard mostrar a diferença contra a fatura da operadora. Divergir é
 * esperado (recarga proporcional, catraca não usada, ajuste de crédito) — o
 * que não pode é a divergência ficar invisível.
 */
export async function obterResumoAnualBeneficios(ano: number, escopo: Set<number> | null = null): Promise<ResumoMensalBeneficios[]> {
  const informados = await obterTotaisInformados(ano);
  const fechadas = new Set(await listarCompetenciasFechadas());

  return Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const mes = i + 1;
      const competencia = `${ano}-${String(mes).padStart(2, "0")}`;
      const { linhas: todas } = await gerarRateio(competencia);
      const linhas = escopo ? todas.filter((l) => escopo.has(l.colaboradorId)) : todas;

      let vt = 0;
      let vm = 0;
      let vr = 0;
      let odontoPlataformas = 0;
      let brindes = 0;
      let variaveis = 0;
      for (const l of linhas) {
        if (l.tipoTransporte === "vm_fixo") vm += l.valeTransporte;
        else vt += l.valeTransporte;
        vr += l.valeAlimentacao;
        odontoPlataformas +=
          (l.odontologico ?? 0) +
          (l.solides ?? 0) +
          (l.solidesSaude ?? 0) +
          (l.flash ?? 0) +
          (l.totalPass ?? 0);
        brindes += (l.bonificacao ?? 0) + (l.outrosCustos ?? 0);
        variaveis += l.variaveis;
      }

      // Totais informados pelo DP são da empresa inteira: não valem para uma equipe.
      const t = escopo ? undefined : informados.get(mes);

      return {
        mes,
        vt: arredondar(vt),
        vm: arredondar(vm),
        vr: arredondar(vr),
        odontoPlataformas: arredondar(odontoPlataformas),
        brindes: arredondar(brindes),
        variaveis: arredondar(variaveis),
        total: arredondar(vt + vm + vr + odontoPlataformas + brindes + variaveis),
        informadoVt: t?.vt ?? null,
        informadoVm: t?.vm ?? null,
        informadoVr: t?.vr ?? null,
        informado: t !== undefined && (t.vt !== null || t.vm !== null || t.vr !== null),
        fechado: fechadas.has(competencia),
      };
    }),
  );
}

/**
 * Grava os valores informados para a competência.
 *
 * Célula em branco NÃO apaga o que já estava lá: uma planilha só com a coluna
 * Variáveis preenchida zerava o transporte e a alimentação importados antes. É
 * a mesma regra da importação de verbas — o que não vem na planilha fica como
 * está. Para zerar de propósito, informe 0.
 */
export async function upsertOverrideRateio(colaboradorId: number, competencia: string, extras: OverrideRateio): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO beneficios_rateio_extras (colaborador_id, competencia, vale_transporte, vale_alimentacao, variaveis)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(colaborador_id, competencia) DO UPDATE SET
         vale_transporte = COALESCE(excluded.vale_transporte, beneficios_rateio_extras.vale_transporte),
         vale_alimentacao = COALESCE(excluded.vale_alimentacao, beneficios_rateio_extras.vale_alimentacao),
         variaveis = COALESCE(excluded.variaveis, beneficios_rateio_extras.variaveis)`,
    args: [colaboradorId, competencia, extras.valeTransporte, extras.valeAlimentacao, extras.variaveis],
  });
}

export interface LinhaImportacaoRateio {
  codigo: string | null;
  nomeColaborador: string;
  valeTransporte: number | null;
  valeAlimentacao: number | null;
  variaveis: number | null;
}

export interface ResultadoImportacaoRateio {
  aplicadas: number;
  /** Quantas linhas trouxeram valor em cada coluna — para a tela poder dizer o que entrou. */
  aplicadasPorCampo: { transporte: number; alimentacao: number; variaveis: number };
  descartados: { linha: number; motivo: string }[];
}

/** Aplica VT/VA importados de planilha à competência — casamento por código (se houver) e, senão, por nome. */
export async function importarRateio(itens: LinhaImportacaoRateio[], competencia: string): Promise<ResultadoImportacaoRateio> {
  const colaboradores = await listarColaboradores();
  const porCodigo = new Map(colaboradores.map((c) => [String(c.id), c]));

  let aplicadas = 0;
  const aplicadasPorCampo = { transporte: 0, alimentacao: 0, variaveis: 0 };
  const descartados: ResultadoImportacaoRateio["descartados"] = [];

  for (const [indice, item] of itens.entries()) {
    const linha = indice + 2;
    // Casamento tolerante a acento, caixa e conectivos — o mesmo do Quadro de
    // Colaboradores. A comparação era por texto exato em minúsculas, e um
    // acento a menos na planilha descartava a linha em silêncio.
    const porCodigoAchado = item.codigo ? porCodigo.get(item.codigo.trim()) : undefined;
    const casamento = porCodigoAchado
      ? { encontrado: porCodigoAchado, ambiguo: false }
      : casarPorNome(item.nomeColaborador, colaboradores, (c) => c.nome);

    if (!casamento.encontrado) {
      descartados.push({
        linha,
        motivo: casamento.ambiguo
          ? `"${item.nomeColaborador}" casa com mais de um colaborador — informe o código para não aplicar na pessoa errada.`
          : `Colaborador "${item.nomeColaborador}" não encontrado no cadastro.`,
      });
      continue;
    }
    const colaborador = casamento.encontrado;

    await upsertOverrideRateio(colaborador.id, competencia, {
      valeTransporte: item.valeTransporte,
      valeAlimentacao: item.valeAlimentacao,
      variaveis: item.variaveis,
    });
    if (item.valeTransporte !== null) aplicadasPorCampo.transporte++;
    if (item.valeAlimentacao !== null) aplicadasPorCampo.alimentacao++;
    if (item.variaveis !== null) aplicadasPorCampo.variaveis++;
    aplicadas++;
  }

  return { aplicadas, aplicadasPorCampo, descartados };
}
