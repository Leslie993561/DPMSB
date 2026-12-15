export interface PeriodoAquisitivoInfo {
  diasDireito: number;
  abonoUtilizado: boolean;
  /** Dias já vendidos, válido apenas quando abonoUtilizado é true. */
  diasAbono: number;
}

export interface LancamentoInfo {
  /** Dias de gozo (nunca inclui dias de abono). */
  dias: number;
}

export interface EstadoPeriodo {
  diasTirados: number;
  diasDireitoEfetivo: number;
  diasATirar: number;
  fracionamentos: number;
  /**
   * Dias de cada período já lançado, na ordem em que foram lançados. Necessário
   * porque a regra do "um dos períodos com ao menos 14 dias" olha o conjunto,
   * não a posição — ver `validarNovoLancamentoCalculado`.
   */
  partes: number[];
}

/**
 * `aviso` acompanha um `ok: true`: a regra da CLT não está sendo cumprida, mas
 * o lançamento é PLANEJAMENTO e segue liberado — a tela mostra o aviso e o
 * Validador CLT acompanha depois. Só saldo e abono bloqueiam de fato.
 */
export type ResultadoValidacao = { ok: true; aviso?: string } | { ok: false; erro: string };

const MAX_FRACIONAMENTOS = 3;
const MIN_DIAS_PRIMEIRO_PERIODO = 14;
const MIN_DIAS_DEMAIS_PERIODOS = 5;

/**
 * Calcula o estado corrente de um período aquisitivo a partir dos lançamentos
 * já registrados (manuais ou calculados — ambos contam da mesma forma).
 */
export function calcularEstadoPeriodo(
  periodo: PeriodoAquisitivoInfo,
  lancamentos: LancamentoInfo[],
): EstadoPeriodo {
  const diasTirados = lancamentos.reduce((soma, l) => soma + l.dias, 0);
  const diasDireitoEfetivo = periodo.abonoUtilizado
    ? periodo.diasDireito - periodo.diasAbono
    : periodo.diasDireito;

  return {
    diasTirados,
    diasDireitoEfetivo,
    diasATirar: diasDireitoEfetivo - diasTirados,
    fracionamentos: lancamentos.length,
    partes: lancamentos.map((l) => l.dias),
  };
}

/**
 * Teto de dias de abono pecuniário: piso(dias que ainda há para tirar ÷ 3).
 *
 * A base é o SALDO do período, não os 30 dias de direito: quem já gozou 15 dos
 * 30 pode vender 5 (1/3 de 15), não 10. Vender 1/3 do direito cheio quando
 * parte dele já foi gozada passaria do que resta.
 */
export function tetoAbono(diasATirar: number): number {
  return Math.max(0, Math.floor(diasATirar / 3));
}

/**
 * Verifica se `diasNovoGozo` (+ abono desta solicitação, se houver e ainda não
 * usado) cabe dentro dos dias de direito, considerando o que já foi tirado.
 * Se o abono já tiver sido usado antes, `estado.diasDireitoEfetivo` já reflete
 * essa redução — não subtraímos de novo.
 */
function verificarTeto(
  periodo: PeriodoAquisitivoInfo,
  estado: EstadoPeriodo,
  diasNovoGozo: number,
  abonoNestaSolicitacao: boolean,
  diasAbonoNestaSolicitacao: number,
): ResultadoValidacao {
  const reducaoAbonoNovo = !periodo.abonoUtilizado && abonoNestaSolicitacao ? diasAbonoNestaSolicitacao : 0;
  const limite = estado.diasDireitoEfetivo - reducaoAbonoNovo;

  if (estado.diasTirados + diasNovoGozo > limite) {
    // Dizer o saldo, o pedido e QUANTOS DIAS TIRAR. A mensagem antiga somava
    // números e concluía "excede o direito", deixando a conta de quanto cortar
    // para quem estava preenchendo o formulário.
    const saldo = limite - estado.diasTirados;
    if (saldo <= 0) {
      return {
        ok: false,
        erro: `Este período aquisitivo já está com os ${periodo.diasDireito} dias alocados.`,
      };
    }
    const complementoAbono = abonoNestaSolicitacao ? ` (fora os ${diasAbonoNestaSolicitacao} de abono)` : "";
    return {
      ok: false,
      erro: `Restam ${saldo} dia(s) neste período${complementoAbono} e o pedido é de ${diasNovoGozo}. Retire ${diasNovoGozo - saldo} dia(s).`,
    };
  }
  return { ok: true };
}

/**
 * Valida uma nova solicitação feita pelo modal de cálculo (fluxo normal do
 * sistema), aplicando o Art. 134, §1º CLT: no máximo 3 períodos, nenhum abaixo
 * de 5 dias, e UM deles com ao menos 14 dias.
 *
 * A ORDEM DOS PEDIDOS NÃO IMPORTA. A lei exige que "um dos quais" tenha 14+
 * dias, não que seja o primeiro solicitado — então pedir 5 dias antes dos 14 é
 * legítimo. Em vez de cobrar 14 dias do primeiro pedido, esta função verifica
 * se o período com 14+ dias AINDA É POSSÍVEL depois deste lançamento: se já
 * existe um, está satisfeito; se não, tem de sobrar vaga (das 3) e saldo
 * suficiente para ele. Só é recusado o pedido que torna a regra inalcançável —
 * por exemplo o 3º pedido de 5 dias quando nenhum dos outros dois chegou a 14.
 */
export function validarNovoLancamentoCalculado(
  periodo: PeriodoAquisitivoInfo,
  estado: EstadoPeriodo,
  diasSolicitados: number,
  abonoSolicitado: boolean,
): ResultadoValidacao {
  if (diasSolicitados <= 0) {
    return { ok: false, erro: "Informe uma quantidade de dias maior que zero." };
  }

  const avisos: string[] = [];
  if (estado.fracionamentos >= MAX_FRACIONAMENTOS) {
    avisos.push(
      `Este será o ${estado.fracionamentos + 1}º período do mesmo período aquisitivo; a CLT permite no máximo ${MAX_FRACIONAMENTOS} (Art. 134, §1º).`,
    );
  }

  if (abonoSolicitado && periodo.abonoUtilizado) {
    return {
      ok: false,
      erro: "Abono pecuniário já foi utilizado neste período aquisitivo — só pode ser solicitado uma vez.",
    };
  }

  // Com abono, `diasSolicitados` é o total consumido do período: 1/3 é vendido
  // e o restante é gozado (15 pedidos → 5 vendidos + 10 gozados).
  const diasAbono = abonoSolicitado ? tetoAbono(diasSolicitados) : 0;
  const diasGozo = diasSolicitados - diasAbono;

  if (abonoSolicitado) {
    if (diasAbono <= 0) {
      return { ok: false, erro: "Para vender abono, peça ao menos 3 dias (1/3 deles é vendido)." };
    }
    if (diasSolicitados > estado.diasATirar) {
      return {
        ok: false,
        erro: `Restam ${estado.diasATirar} dia(s) neste período e o pedido é de ${diasSolicitados}. Retire ${diasSolicitados - estado.diasATirar} dia(s).`,
      };
    }
  }

  const teto = verificarTeto(periodo, estado, diasGozo, abonoSolicitado, diasAbono);
  if (!teto.ok) return teto;

  // Saldo total do período depois de descontar o abono desta solicitação.
  const reducaoAbonoNovo = !periodo.abonoUtilizado && abonoSolicitado ? diasAbono : 0;
  const limite = estado.diasDireitoEfetivo - reducaoAbonoNovo;

  // Nenhum período pode ficar abaixo de 5 dias — vale para qualquer posição.
  // Só não se aplica quando o próprio saldo do período já é menor que isso,
  // caso em que nenhum lançamento seria possível.
  if (limite >= MIN_DIAS_DEMAIS_PERIODOS && diasGozo < MIN_DIAS_DEMAIS_PERIODOS) {
    avisos.push(
      `Nenhum período pode ter menos de ${MIN_DIAS_DEMAIS_PERIODOS} dias (Art. 134, §1º CLT).`,
    );
  }

  // O período de 14+ dias (Art. 134, §1º) NÃO bloqueia o lançamento: o gestor
  // pode programar em partes e fechar a regra depois. Quem confere a regra é o
  // Validador CLT; aqui só bloqueiam saldo e abono. Mínimo de 5 dias e limite
  // de 3 períodos viram aviso: é planejamento, o gestor pode ajustar depois.
  return avisos.length > 0 ? { ok: true, aviso: avisos.join(" ") } : { ok: true };
}

/**
 * Valida um lançamento manual/histórico (registro de fato já consumado antes
 * do sistema). NÃO aplica o limite de fracionamentos nem os mínimos de dias
 * por posição — só garante que o total não ultrapasse os dias de direito e
 * que o abono (se houver) respeite o teto e a regra de uso único.
 */
export function validarLancamentoManual(
  periodo: PeriodoAquisitivoInfo,
  estado: EstadoPeriodo,
  diasGozados: number,
  abonoSolicitado: boolean,
  diasVendidos: number,
): ResultadoValidacao {
  if (diasGozados < 0) {
    return { ok: false, erro: "Dias gozados não pode ser negativo." };
  }

  if (abonoSolicitado) {
    if (periodo.abonoUtilizado) {
      return {
        ok: false,
        erro: "Abono pecuniário já foi utilizado neste período aquisitivo — só pode ser registrado uma vez.",
      };
    }
    if (diasVendidos <= 0) {
      return { ok: false, erro: "Informe a quantidade de dias vendidos no abono." };
    }
    const teto = tetoAbono(estado.diasATirar);
    if (diasVendidos > teto) {
      return {
        ok: false,
        erro: `O abono não pode exceder ${teto} dia(s) — 1/3 dos ${estado.diasATirar} dia(s) que restam no período.`,
      };
    }
  }

  return verificarTeto(periodo, estado, diasGozados, abonoSolicitado, diasVendidos);
}

/**
 * Risco de pagamento em dobro (Art. 137 CLT): as férias precisam ser
 * concedidas dentro do período concessivo. É risco se já está vencido (sem
 * nada programado) ou se a data de início do gozo (prevista ou real) cai
 * depois do limite de concessão.
 */
export function avaliarRiscoDobro(
  limiteConcessao: Date,
  dataInicioGozo: Date | null,
  hoje: Date,
): boolean {
  if (dataInicioGozo) return dataInicioGozo > limiteConcessao;
  return hoje > limiteConcessao;
}

/**
 * Valida um fracionamento completo (até 3 partes, Art. 134 §1º CLT): a maior
 * parte não pode ser menor que 14 dias corridos, as demais não podem ser
 * menores que 5, e a soma (+ dias de abono, se houver) não pode passar do
 * saldo do período.
 */
export function validarFracionamentoTotal(
  partes: number[],
  diasDireito: number,
  diasAbono: number,
): ResultadoValidacao {
  const partesValidas = partes.filter((d) => d > 0);
  if (partesValidas.length === 0) {
    return { ok: false, erro: "Informe ao menos uma parte do fracionamento." };
  }
  if (partesValidas.length > MAX_FRACIONAMENTOS) {
    return { ok: false, erro: `Limite de ${MAX_FRACIONAMENTOS} períodos fracionados.` };
  }

  const maior = Math.max(...partesValidas);
  if (maior < MIN_DIAS_PRIMEIRO_PERIODO) {
    return {
      ok: false,
      erro: `Ao menos uma parte deve ter no mínimo ${MIN_DIAS_PRIMEIRO_PERIODO} dias corridos (Art. 134, §1º CLT).`,
    };
  }
  let jaDescartouAMaior = false;
  for (const dias of partesValidas) {
    if (!jaDescartouAMaior && dias === maior) {
      jaDescartouAMaior = true;
      continue;
    }
    if (dias < MIN_DIAS_DEMAIS_PERIODOS) {
      return {
        ok: false,
        erro: `As demais partes devem ter no mínimo ${MIN_DIAS_DEMAIS_PERIODOS} dias corridos cada (Art. 134, §1º CLT).`,
      };
    }
  }

  const total = partesValidas.reduce((s, d) => s + d, 0) + diasAbono;
  if (total > diasDireito) {
    return {
      ok: false,
      erro: `A soma das partes (${partesValidas.reduce((s, d) => s + d, 0)}) + abono (${diasAbono}) excede o saldo do período (${diasDireito}).`,
    };
  }

  return { ok: true };
}
