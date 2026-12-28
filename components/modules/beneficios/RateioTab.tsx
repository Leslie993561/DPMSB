"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buscarSemCache, useAtualizacaoAoVoltar } from "@/lib/useAtualizacaoAoVoltar";
import { formatarDataBr, formatarMoeda } from "@/lib/format";
import { Modal } from "@/components/shared/Modal";
import { RiskCallout } from "@/components/shared/RiskCallout";
import { PageHeader } from "@/components/shared/PageHeader";
import { cn } from "@/lib/cn";

interface ItemVariavel {
  categoria: "transporte" | "mobilidade" | "alimentacao" | "aniversario";
  valor: number;
  motivo: string | null;
  arquivo: string | null;
}

interface LinhaRateio {
  colaboradorId: number;
  nome: string;
  cpf: string | null;
  vinculo: string | null;
  departamento: string | null;
  cidade: string | null;
  tipoTransporte: string;
  valeTransporte: number;
  /** "cadastro" = veio do valor por dia do colaborador; o resto é suprimento. */
  origemVt: "cadastro" | "sem-valor" | "vm-fixo";
  vtDiarioImplausivel: boolean;
  diasUteisDeFerias: number;
  feriasNoMes: { inicio: string; fim: string }[];
  /** Dias úteis do mesmo gozo que caem em outras competências. */
  feriasFora: number;
  valeAlimentacao: number;
  variaveis: number;
  variaveisItens: ItemVariavel[];
}

const ROTULO_CATEGORIA_VARIAVEL: Record<ItemVariavel["categoria"], string> = {
  transporte: "Transporte",
  mobilidade: "Mobilidade",
  alimentacao: "Alimentação",
  aniversario: "Aniversário",
};

const MESES_ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MESES_COMPLETOS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function competenciaAtual(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
}

function competenciaLonga(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  return `${MESES_COMPLETOS[mes - 1]} de ${ano}`;
}

function rotuloVale(tipoTransporte: string): string {
  return tipoTransporte === "vm_fixo" ? "VM" : "VT";
}

const DIAS_SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Semanas (domingo a sábado) do mês, em datas AAAA-MM-DD — null nas células fora do mês. */
function gradeDoMes(ano: number, mes: number): (string | null)[][] {
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const offset = new Date(ano, mes - 1, 1).getDay();
  const celulas: (string | null)[] = Array(offset).fill(null);
  for (let dia = 1; dia <= ultimoDia; dia++) {
    celulas.push(`${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`);
  }
  while (celulas.length % 7 !== 0) celulas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celulas.length; i += 7) semanas.push(celulas.slice(i, i + 7));
  return semanas;
}

function ehFimDeSemana(dataIso: string): boolean {
  const dia = new Date(`${dataIso}T00:00:00Z`).getUTCDay();
  return dia === 0 || dia === 6;
}

/** Valor + lápis: clicar troca por um campo editável ali mesmo na célula (mesmo padrão do Custo e Valores do EPI e do Orçamento do Endomarketing). */
function CelulaValorEditavel({
  valor,
  editando,
  rascunho,
  salvando,
  bloqueado,
  corTexto,
  ariaLabel,
  onIniciarEdicao,
  onMudarRascunho,
  onSalvar,
  onCancelar,
}: {
  valor: number;
  editando: boolean;
  rascunho: string;
  salvando: boolean;
  bloqueado: boolean;
  corTexto?: string;
  ariaLabel: string;
  onIniciarEdicao: () => void;
  onMudarRascunho: (v: string) => void;
  onSalvar: () => void;
  onCancelar: () => void;
}) {
  if (editando) {
    return (
      <div className="flex items-center justify-end gap-1">
        <input
          type="number"
          min={0}
          step="0.01"
          value={rascunho}
          onChange={(e) => onMudarRascunho(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSalvar()}
          autoFocus
          className="w-20 rounded border border-hairline bg-background px-1.5 py-0.5 text-right text-[11.5px] text-foreground outline-none focus:border-brand-primary"
        />
        <button
          type="button"
          onClick={onSalvar}
          disabled={salvando}
          className="rounded px-1 py-0.5 text-[12px] text-status-success hover:bg-status-success-bg disabled:opacity-50"
          aria-label="Confirmar valor"
        >
          ✓
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded px-1 py-0.5 text-[12px] text-foreground-muted hover:bg-surface-page"
          aria-label="Cancelar edição"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <div className={corTexto ?? "text-foreground"}>{formatarMoeda(valor)}</div>
      <button
        type="button"
        onClick={onIniciarEdicao}
        disabled={bloqueado}
        title="Editar valor"
        aria-label={ariaLabel}
        className="rounded p-0.5 text-foreground-muted/50 hover:bg-surface-page hover:text-foreground disabled:opacity-30"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-2.5 w-2.5" aria-hidden>
          <path d="M14.85 2.15a1.5 1.5 0 0 1 2.12 0l.88.88a1.5 1.5 0 0 1 0 2.12l-1.1 1.1-3-3 1.1-1.1Zm-2.16 2.16 3 3L6.94 16.06a1 1 0 0 1-.46.26l-3.1.83.83-3.1a1 1 0 0 1 .26-.46L12.7 4.3Z" />
        </svg>
      </button>
    </div>
  );
}

export function RateioTab() {
  const [competencia, setCompetencia] = useState(competenciaAtual());
  const [linhas, setLinhas] = useState<LinhaRateio[]>([]);
  const [diasUteis, setDiasUteis] = useState(0);
  const [busca, setBusca] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [importarAberto, setImportarAberto] = useState(false);
  // Meses fechados no Breakdown: fechar lá vale para o portal inteiro, então o
  // cadeado tem de aparecer aqui também. Sem ele a pessoa só descobria que o
  // mês estava fechado quando a gravação era recusada.
  const [mesesFechados, setMesesFechados] = useState<number[]>([]);
  const [avisosAbertos, setAvisosAbertos] = useState(false);
  const avisosRef = useRef<HTMLDivElement>(null);
  const [feriados, setFeriados] = useState<Set<string>>(new Set());
  /** Feriados nacionais lançados no Calendário do Portal ENDO (data → nome) — só leitura aqui. */
  const [nacionaisEndo, setNacionaisEndo] = useState<Map<string, string>>(new Map());
  const [feriadosAbertos, setFeriadosAbertos] = useState(false);
  const feriadosRef = useRef<HTMLDivElement>(null);
  const [mesCalendario, setMesCalendario] = useState<number>(Number(competencia.slice(5, 7)));
  const [salvandoFeriado, setSalvandoFeriado] = useState<string | null>(null);
  const [colaboradorHover, setColaboradorHover] = useState<number | null>(null);
  const [edicaoValor, setEdicaoValor] = useState<{ colaboradorId: number; campo: "vt" | "va" } | null>(null);
  const [valorRascunho, setValorRascunho] = useState("");
  const [salvandoValor, setSalvandoValor] = useState(false);
  const ajustouCompetenciaInicial = useRef(false);

  const recarregar = useCallback(async function recarregar() {
    try {
      const res = await buscarSemCache(`/api/beneficios/rateio?competencia=${competencia}`);
      const data = await res.json();
      setLinhas(data.linhas ?? []);
      setDiasUteis(data.diasUteis ?? 0);
    } finally {
      setCarregando(false);
    }
  }, [competencia]);

  useEffect(() => {
    void recarregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competencia]);

  // Importar planilha e voltar para a aba traz o número novo, sem F5.
  useAtualizacaoAoVoltar(recarregar);

  const filtrados = useMemo(() => {
    const buscaNorm = busca.trim().toLowerCase();
    return buscaNorm ? linhas.filter((l) => l.nome.toLowerCase().includes(buscaNorm)) : linhas;
  }, [linhas, busca]);

  // Quem tem VT calculado por tarifa da cidade em vez do valor cadastrado: para
  // essas pessoas, mexer no Quadro de Colaboradores não muda nada aqui, e sem
  // aviso não havia como descobrir isso olhando a tela.
  // Quem não tem valor de VT no Quadro fica com R$ 0,00: o portal deixou de
  // recorrer à tarifa média da cidade, que arbitrava folha em silêncio.
  const semValorNoCadastro = useMemo(() => linhas.filter((l) => l.origemVt === "sem-valor"), [linhas]);
  const diarioImplausivel = useMemo(() => linhas.filter((l) => l.vtDiarioImplausivel), [linhas]);

  useEffect(() => {
    if (!avisosAbertos) return;
    const aoClicarFora = (e: MouseEvent) => {
      if (!avisosRef.current?.contains(e.target as Node)) setAvisosAbertos(false);
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [avisosAbertos]);

  const ano = competencia.slice(0, 4);

  const diasSemExpediente = new Set([...feriados, ...nacionaisEndo.keys()]).size;

  const carregarFeriados = useCallback(() => {
    fetch(`/api/beneficios/feriados?ano=${ano}`)
      .then((r) => r.json())
      .then((d: { feriados?: string[]; nacionais?: { data: string; nome: string }[] }) => {
        setFeriados(new Set(d.feriados ?? []));
        setNacionaisEndo(new Map((d.nacionais ?? []).map((n) => [n.data, n.nome])));
      })
      .catch(() => {});
  }, [ano]);

  useEffect(() => {
    carregarFeriados();
  }, [carregarFeriados]);

  useEffect(() => {
    if (!feriadosAbertos) return;
    const aoClicarFora = (e: MouseEvent) => {
      if (!feriadosRef.current?.contains(e.target as Node)) setFeriadosAbertos(false);
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [feriadosAbertos]);

  async function alternarFeriado(data: string) {
    setSalvandoFeriado(data);
    setFeriados((s) => {
      const novo = new Set(s);
      if (novo.has(data)) novo.delete(data);
      else novo.add(data);
      return novo;
    });
    try {
      const r = await fetch("/api/beneficios/feriados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      if (!r.ok) {
        carregarFeriados(); // desfaz o otimista se a API recusou (ex.: mês fechado)
        window.alert((await r.json()).erro ?? "Não foi possível salvar.");
        return;
      }
      await recarregar();
    } finally {
      setSalvandoFeriado(null);
    }
  }

  function iniciarEdicaoValor(colaboradorId: number, campo: "vt" | "va", valorAtual: number) {
    setEdicaoValor({ colaboradorId, campo });
    setValorRascunho(String(valorAtual));
  }

  /** Corrige o VT/VM ou o VA desta pessoa nesta competência — grava como override (mesma tabela da importação de planilha). */
  async function salvarValor() {
    if (!edicaoValor) return;
    const valor = Number(valorRascunho.replace(",", "."));
    if (!Number.isFinite(valor) || valor < 0) return;
    setSalvandoValor(true);
    try {
      const corpo =
        edicaoValor.campo === "vt"
          ? { colaboradorId: edicaoValor.colaboradorId, competencia, valeTransporte: valor }
          : { colaboradorId: edicaoValor.colaboradorId, competencia, valeAlimentacao: valor };
      const r = await fetch("/api/beneficios/rateio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      if (!r.ok) {
        window.alert((await r.json()).erro ?? "Não foi possível salvar.");
        return;
      }
      setEdicaoValor(null);
      await recarregar();
    } finally {
      setSalvandoValor(false);
    }
  }

  useEffect(() => {
    let cancelado = false;
    fetch(`/api/beneficios/resumo-anual?ano=${ano}`)
      .then((r) => r.json())
      .then((d: { meses?: { mes: number; fechado?: boolean }[] }) => {
        if (cancelado) return;
        const fechados = (d.meses ?? []).filter((m) => m.fechado).map((m) => m.mes);
        setMesesFechados(fechados);

        // Ao entrar na aba, pula direto para o próximo mês aberto: cair num mês
        // fechado obriga a pessoa a clicar de novo antes de conseguir lançar algo.
        if (!ajustouCompetenciaInicial.current) {
          ajustouCompetenciaInicial.current = true;
          const mesAtual = Number(competencia.slice(5, 7));
          if (fechados.includes(mesAtual)) {
            const proximoAberto = Array.from({ length: 12 - mesAtual }, (_, i) => mesAtual + 1 + i).find(
              (mesNum) => !fechados.includes(mesNum),
            );
            if (proximoAberto) setCompetencia(`${ano}-${String(proximoAberto).padStart(2, "0")}`);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ano]);

  // As ações da aba ficam na mesma linha do título, como no Quadro de
  // Colaboradores. Por isso a aba desenha o próprio cabeçalho: os botões
  // dependem da competência e do estado de importação, que vivem aqui.
  const acoes = (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={`/api/beneficios/rateio/exportar?competencia=${competencia}`}
        download
        className="flex items-center gap-1.5 rounded border border-hairline px-3 py-2 text-[12.5px] font-medium text-foreground-muted transition-colors hover:bg-surface-page dark:border-brand-neutral/30"
      >
        <span aria-hidden>📄</span> Exportar rateio
      </a>
      <button
        type="button"
        onClick={() => setImportarAberto(true)}
        className="flex items-center gap-1.5 rounded bg-brand-primary px-3 py-2 text-[12.5px] font-medium text-brand-white shadow-card transition-colors hover:bg-brand-primary-hover"
      >
        <span aria-hidden>⬆</span> Importar rateio
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Benefícios"
        titulo="Rateio de benefícios"
        subtitulo="Distribuição do custo de cada benefício entre setores e colaboradores"
        acao={acoes}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={ano}
            onChange={(e) => setCompetencia(`${e.target.value}-${competencia.slice(5, 7)}`)}
            aria-label="Ano"
            className="rounded-md border border-hairline bg-background px-2 py-1.5 text-[12.5px] font-semibold text-foreground dark:border-brand-neutral/30"
          >
            {Array.from(new Set([2025, 2026, 2027, Number(ano)]))
              .sort()
              .map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
          </select>
          {MESES_ABREV.map((m, i) => {
            const mesNum = i + 1;
            const ativo = Number(competencia.slice(5, 7)) === mesNum;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setCompetencia(`${ano}-${String(mesNum).padStart(2, "0")}`)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors",
                  ativo
                    ? "border-brand-primary-100 bg-brand-primary-100 font-bold text-brand-primary-800"
                    : "border-hairline bg-background text-foreground-muted hover:border-brand-primary",
                )}
              >
                {mesesFechados.includes(mesNum) && (
                  <span aria-label="mês fechado" title="Mês fechado no Breakdown de folha" className="mr-1">
                    🔒
                  </span>
                )}
                {m}
              </button>
            );
          })}
        </div>
        <label className="relative">
          <span aria-hidden className="absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted">
            🔍
          </span>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar colaborador..."
            className="w-56 rounded-md border border-hairline bg-background py-1.5 pl-8 pr-3 text-[12.5px] text-foreground dark:border-brand-neutral/30"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        {(semValorNoCadastro.length > 0 || diarioImplausivel.length > 0) && (
        <div ref={avisosRef} className="relative self-start">
          {/* Os dois avisos ocupavam um terço da tela toda vez que a aba abria.
              Ficam atrás de uma bolinha: o número continua à vista, o texto
              inteiro aparece a um clique. */}
          <button
            type="button"
            onClick={() => setAvisosAbertos((v) => !v)}
            aria-expanded={avisosAbertos}
            aria-label={`${semValorNoCadastro.length + diarioImplausivel.length} aviso(s) sobre vale-transporte`}
            className={cn(
              "flex items-center gap-2 rounded-full border py-1.5 pr-3 pl-2 text-[12px] font-semibold transition-colors",
              diarioImplausivel.length > 0
                ? "border-status-danger-border bg-status-danger-bg text-status-danger hover:brightness-95"
                : "border-status-warning-border bg-status-warning-bg text-status-warning hover:brightness-95",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-brand-white",
                diarioImplausivel.length > 0 ? "bg-status-danger" : "bg-status-warning",
              )}
            >
              {semValorNoCadastro.length + diarioImplausivel.length}
            </span>
            Vale-transporte {avisosAbertos ? "▴" : "▾"}
          </button>

          {avisosAbertos && (
            <div className="absolute top-full left-0 z-50 mt-1.5 w-[min(46rem,calc(100vw-3rem))] space-y-2 rounded-xl border border-hairline bg-background p-3 shadow-lg dark:border-brand-neutral/30">
              {diarioImplausivel.length > 0 && (
                <RiskCallout nivel="critico">
                  <strong>
                    {diarioImplausivel.length} colaborador(es) com valor de VT por dia útil acima de R$ 100,00.
                  </strong>{" "}
                  Passagem por dia não chega perto disso — quase sempre é o valor MENSAL digitado na coluna do dia, e
                  cada um deles multiplica por {"~"}21 no total do mês:{" "}
                  <span className="uppercase">{diarioImplausivel.map((l) => l.nome).join(", ")}</span>.
                </RiskCallout>
              )}

              {semValorNoCadastro.length > 0 && (
                <RiskCallout nivel="atencao">
                  <strong>{semValorNoCadastro.length} colaborador(es) com VT R$ 0,00.</strong> Não há valor por dia útil
                  no Quadro de Colaboradores, e o portal não arbitra valor de folha:{" "}
                  <span className="uppercase">{semValorNoCadastro.map((l) => l.nome).join(", ")}</span>.
                </RiskCallout>
              )}

           </div>
          )}
        </div>
        )}

        <div ref={feriadosRef} className="relative self-start">
          <button
            type="button"
            onClick={() => {
              setMesCalendario(Number(competencia.slice(5, 7)));
              setFeriadosAbertos((v) => !v);
            }}
            aria-expanded={feriadosAbertos}
            aria-label={`${diasSemExpediente} dia(s) sem expediente marcado(s) em ${ano}`}
            className={cn(
              "flex items-center gap-2 rounded-full border py-1.5 pr-3 pl-2 text-[12px] font-semibold transition-colors",
              diasSemExpediente > 0
                ? "border-brand-primary/40 bg-brand-primary-050 text-brand-primary-800 hover:brightness-95"
                : "border-hairline bg-background text-foreground-muted hover:border-brand-primary",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-brand-white",
                diasSemExpediente > 0 ? "bg-brand-primary" : "bg-brand-neutral",
              )}
            >
              📅
            </span>
            Dias sem expediente {feriadosAbertos ? "▴" : "▾"}
          </button>

          {feriadosAbertos && (
            <div className="absolute top-full left-0 z-50 mt-1.5 w-64 rounded-xl border border-hairline bg-background p-3 shadow-lg dark:border-brand-neutral/30">
              <p className="text-[11px] text-foreground-muted">
                Marque os dias em que a empresa não vai funcionar (feriado local, ponto facultativo, recesso). Abate
                do <strong>Vale-Transporte</strong> e da <strong>Mobilidade por dia</strong> — Mobilidade fixa e Alimentação não mudam. Os feriados nacionais
                lançados no Portal ENDO entram sozinhos (em azul) e só reduzem se caírem em dia útil.
              </p>
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMesCalendario((m) => (m === 1 ? 12 : m - 1))}
                  aria-label="Mês anterior"
                  className="rounded px-1.5 py-0.5 text-foreground-muted hover:bg-surface-page"
                >
                  ◀
                </button>
                <span className="text-[12.5px] font-semibold text-foreground">
                  {MESES_COMPLETOS[mesCalendario - 1]} de {ano}
                </span>
                <button
                  type="button"
                  onClick={() => setMesCalendario((m) => (m === 12 ? 1 : m + 1))}
                  aria-label="Próximo mês"
                  className="rounded px-1.5 py-0.5 text-foreground-muted hover:bg-surface-page"
                >
                  ▶
                </button>
              </div>
              <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-foreground-muted">
                {DIAS_SEMANA.map((d, i) => (
                  <span key={i}>{d}</span>
                ))}
              </div>
              <div className="mt-1 flex flex-col gap-1">
                {gradeDoMes(Number(ano), mesCalendario).map((semana, i) => (
                  <div key={i} className="grid grid-cols-7 gap-1">
                    {semana.map((dataIso, j) => {
                      if (!dataIso) return <span key={j} />;
                      const fimDeSemana = ehFimDeSemana(dataIso);
                      const marcado = feriados.has(dataIso);
                      const nomeNacional = nacionaisEndo.get(dataIso);
                      return (
                        <button
                          key={dataIso}
                          type="button"
                          disabled={fimDeSemana || Boolean(nomeNacional) || salvandoFeriado === dataIso}
                          onClick={() => void alternarFeriado(dataIso)}
                          title={
                            nomeNacional
                              ? `${nomeNacional} — feriado nacional lançado no Portal ENDO`
                              : fimDeSemana
                                ? "Fim de semana — não conta como dia útil"
                                : dataIso
                          }
                          className={cn(
                            "flex h-6 items-center justify-center rounded text-[11px] transition-colors",
                            fimDeSemana
                              ? "text-foreground-muted/40"
                              : nomeNacional
                                ? "bg-blue-100 font-bold text-blue-800"
                                : marcado
                                ? "bg-brand-primary font-bold text-brand-white"
                                : "text-foreground hover:bg-surface-page",
                          )}
                        >
                          {Number(dataIso.slice(8, 10))}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {carregando ? (
        <p className="text-sm text-foreground-muted">Carregando...</p>
      ) : filtrados.length === 0 ? (
        <p className="rounded-xl border border-hairline bg-background p-5 text-sm text-foreground-muted dark:border-brand-neutral/30">
          Nenhum colaborador encontrado.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-hairline bg-background dark:border-brand-neutral/30">
          <table className="w-full min-w-[720px] text-[12.5px]">
            <thead>
              <tr className="border-b border-hairline text-left text-[9.5px] font-semibold tracking-wide text-foreground-muted uppercase">
                <th className="px-4 py-2">Colaborador</th>
                <th className="px-4 py-2 text-right">Transporte</th>
                <th className="px-4 py-2 text-right">Alimentação</th>
                <th className="px-4 py-2 text-right">Variáveis</th>
                <th className="px-4 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((l) => (
                <tr key={l.colaboradorId} className="border-b border-hairline/60 last:border-0">
                  <td className="px-4 py-2">
                    <div className="font-semibold text-foreground-muted uppercase">{l.nome}</div>
                    <div className="flex items-center gap-1 text-[10.5px] text-foreground-muted">
                      <span>
                        {l.vinculo ?? "—"} · {l.departamento ?? "—"}
                      </span>

                      {/* Transporte e mobilidade abatidos pelos dias de férias.
                          O aviso fica ao lado do setor porque é ali que se olha
                          quando um valor destoa dos colegas do mesmo time. */}
                      {l.diasUteisDeFerias > 0 && (
                        <span className="group relative inline-flex">
                          <span
                            tabIndex={0}
                            role="button"
                            aria-label={`Valor ajustado por ${l.diasUteisDeFerias} dia(s) útil(eis) de férias`}
                            className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-status-warning text-[9px] font-bold text-brand-white"
                          >
                            !
                          </span>
                          <span className="pointer-events-none absolute top-full left-0 z-50 hidden w-[min(24rem,calc(100vw-3rem))] rounded-lg border border-status-warning-border bg-status-warning-bg px-3 py-2 text-[11px] leading-snug font-normal text-status-warning shadow-lg group-hover:block group-focus-within:block">
                            Transporte e mobilidade reduzidos em{" "}
                            <strong>
                              {l.diasUteisDeFerias} dia(s) útil(eis)
                            </strong>{" "}
                            de férias neste mês.
                            {l.feriasNoMes.length > 0 && (
                              <>
                                {" "}
                                Gozo de{" "}
                                {l.feriasNoMes
                                  .map((f) => `${formatarDataBr(f.inicio)} a ${formatarDataBr(f.fim)}`)
                                  .join("; ")}
                                {l.feriasFora > 0 && (
                                  <>
                                    {" "}
                                    — os outros {l.feriasFora} dia(s) útil(eis) caem fora desta competência e são
                                    abatidos no mês em que ocorrem
                                  </>
                                )}
                                .
                              </>
                            )}{" "}
                            A alimentação não é abatida.
                          </span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right">
                    {/* Valor integral do vale: valor do dia × dias úteis do mês.
                        Sem abater os 6% do empregado — é o valor do benefício, e
                        é ele que fecha com a fatura da operadora. */}
                    <CelulaValorEditavel
                      valor={l.valeTransporte}
                      editando={edicaoValor?.colaboradorId === l.colaboradorId && edicaoValor.campo === "vt"}
                      rascunho={valorRascunho}
                      salvando={salvandoValor}
                      bloqueado={mesesFechados.includes(Number(competencia.slice(5, 7)))}
                      ariaLabel={`Editar VT de ${l.nome}`}
                      onIniciarEdicao={() => iniciarEdicaoValor(l.colaboradorId, "vt", l.valeTransporte)}
                      onMudarRascunho={setValorRascunho}
                      onSalvar={() => void salvarValor()}
                      onCancelar={() => setEdicaoValor(null)}
                    />
                    <div className="text-[10.5px] text-foreground-muted">
                      {rotuloVale(l.tipoTransporte)} · {l.cidade ?? "—"}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right">
                    <CelulaValorEditavel
                      valor={l.valeAlimentacao}
                      editando={edicaoValor?.colaboradorId === l.colaboradorId && edicaoValor.campo === "va"}
                      rascunho={valorRascunho}
                      salvando={salvandoValor}
                      bloqueado={mesesFechados.includes(Number(competencia.slice(5, 7)))}
                      corTexto="text-[#2b82c2]"
                      ariaLabel={`Editar VA de ${l.nome}`}
                      onIniciarEdicao={() => iniciarEdicaoValor(l.colaboradorId, "va", l.valeAlimentacao)}
                      onMudarRascunho={setValorRascunho}
                      onSalvar={() => void salvarValor()}
                      onCancelar={() => setEdicaoValor(null)}
                    />
                  </td>
                  <td className="px-4 py-2 text-right">
                    {l.variaveisItens.length === 0 ? (
                      <span className="text-foreground-muted">{formatarMoeda(0)}</span>
                    ) : (
                      <div
                        className="relative inline-block cursor-default"
                        onMouseEnter={() => setColaboradorHover(l.colaboradorId)}
                        onMouseLeave={() => setColaboradorHover((atual) => (atual === l.colaboradorId ? null : atual))}
                      >
                        <span className="text-foreground underline decoration-dotted underline-offset-2">
                          {formatarMoeda(l.variaveis)}
                        </span>
                        {colaboradorHover === l.colaboradorId && (
                          <div className="absolute top-full right-0 z-30 mt-1.5 w-64 rounded-md border border-hairline bg-background py-1.5 text-left shadow-drawer">
                            <p className="px-3 pb-1 text-[9.5px] font-semibold tracking-wide text-foreground-muted uppercase">
                              Discriminação
                            </p>
                            <ul>
                              {l.variaveisItens.map((item, i) => (
                                <li key={i} className="border-t border-hairline/60 px-3 py-1.5 first:border-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-foreground">
                                      {ROTULO_CATEGORIA_VARIAVEL[item.categoria]}
                                    </span>
                                    <span className="text-[11px] text-foreground">{formatarMoeda(item.valor)}</span>
                                  </div>
                                  {item.motivo && (
                                    <p className="mt-0.5 text-[10.5px] text-foreground-muted">{item.motivo}</p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-foreground">
                    {formatarMoeda(l.valeTransporte + l.valeAlimentacao + l.variaveis)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10.5px] text-foreground-muted">{diasUteis} dias úteis em {competenciaLonga(competencia)}</p>

      {importarAberto && (
        <ImportarRateioModal
          competenciaInicial={competencia}
          onFechar={() => setImportarAberto(false)}
          onImportado={() => void recarregar()}
        />
      )}

    </div>
  );
}

function ImportarRateioModal({
  competenciaInicial,
  onFechar,
  onImportado,
}: {
  competenciaInicial: string;
  onFechar: () => void;
  onImportado: () => void;
}) {
  const [mesReferencia, setMesReferencia] = useState(competenciaInicial);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    aplicadas: number;
    aplicadasPorCampo?: { transporte: number; alimentacao: number; variaveis: number };
    colunasReconhecidas?: string[];
    colunasIgnoradas?: string[];
    totalLinhas?: number;
    descartados: { linha: number; motivo: string }[];
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function aplicar() {
    if (!arquivo) {
      setErro("Anexe a planilha antes de continuar.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      const formData = new FormData();
      formData.append("arquivo", arquivo);
      formData.append("competencia", mesReferencia);
      const res = await fetch("/api/beneficios/rateio/importar", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Erro ao ler a planilha.");
        return;
      }
      setResultado(data);
      onImportado();
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto
      onFechar={onFechar}
      eyebrow="Benefícios · Rateio"
      titulo="Importar rateio"
      subtitulo="Atualiza Transporte e Alimentação de cada colaborador na competência escolhida"
      rodape={
        <>
          <button
            type="button"
            onClick={onFechar}
            className="rounded-md border border-hairline px-4 py-2 text-sm text-foreground-muted hover:bg-surface-page dark:border-brand-neutral/30"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={aplicar}
            disabled={enviando || !arquivo}
            className="ml-auto rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-brand-white hover:bg-brand-primary-700 disabled:opacity-50"
          >
            {enviando ? "Lendo..." : `✓ Ler planilha e aplicar em ${competenciaLonga(mesReferencia)}`}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 rounded border border-hairline bg-surface-page px-3 py-2.5">
          <p className="text-[11px] leading-relaxed text-foreground-muted">
            A leitura identifica as colunas Transporte e Alimentação pelo cabeçalho (não pela posição) e casa cada
            linha por código ou nome do colaborador.
          </p>
          <a
            href="/api/beneficios/rateio/modelo"
            download
            className="shrink-0 text-[11px] font-semibold text-brand-primary-800 hover:underline"
          >
            Baixar modelo
          </a>
        </div>

        <label className="block text-[10px] font-semibold tracking-wide text-foreground-muted uppercase">
          Mês de referência da planilha
          <input
            type="month"
            value={mesReferencia}
            onChange={(e) => setMesReferencia(e.target.value)}
            className="mt-1 w-full rounded-md border border-hairline bg-background px-2.5 py-1.5 text-[12px] font-normal text-foreground normal-case"
          />
        </label>

        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-md border-2 border-dashed border-hairline px-4 py-5 text-center hover:border-brand-primary">
          <span aria-hidden className="text-xl text-brand-primary">
            ☁
          </span>
          <span className="text-[12px] font-medium text-foreground">
            {arquivo ? arquivo.name : "Arraste a planilha aqui ou clique para anexar"}
          </span>
          <span className="text-[10px] text-foreground-muted">XLSX, XLS ou CSV · até 10 MB</span>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              setResultado(null);
              setErro(null);
              setArquivo(e.target.files?.[0] ?? null);
            }}
          />
        </label>

        {erro && <RiskCallout nivel="critico">{erro}</RiskCallout>}
        {resultado && (
          <RiskCallout nivel={resultado.aplicadas === 0 ? "atencao" : "sucesso"}>
            {/* A importação dizia só "N aplicadas". Quando o valor não
                aparecia depois, não havia como saber se a coluna não foi
                reconhecida, se o nome não casou ou se o arquivo veio vazio. */}
            {resultado.aplicadas} de {resultado.totalLinhas ?? resultado.aplicadas} linha(s) aplicada(s)
            {resultado.aplicadasPorCampo && (
              <>
                {" — "}
                {[
                  `transporte: ${resultado.aplicadasPorCampo.transporte}`,
                  `alimentação: ${resultado.aplicadasPorCampo.alimentacao}`,
                  `variáveis: ${resultado.aplicadasPorCampo.variaveis}`,
                ].join(" · ")}
              </>
            )}
            {resultado.colunasReconhecidas && resultado.colunasReconhecidas.length > 0 && (
              <span className="mt-1 block text-foreground-muted">
                Colunas lidas: {resultado.colunasReconhecidas.join(", ")}.
              </span>
            )}
            {resultado.colunasIgnoradas && resultado.colunasIgnoradas.length > 0 && (
              <span className="mt-0.5 block font-semibold text-status-warning">
                ⚠ Colunas ignoradas (o portal não reconheceu o cabeçalho):{" "}
                {resultado.colunasIgnoradas.join(", ")}.
              </span>
            )}
            {resultado.descartados.length > 0 && (
              <>
                <br />
                {resultado.descartados.length} linha(s) descartada(s):
                <ul className="mt-1 list-inside list-disc">
                  {resultado.descartados.slice(0, 5).map((d, i) => (
                    <li key={i}>
                      Linha {d.linha}: {d.motivo}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </RiskCallout>
        )}
      </div>
    </Modal>
  );
}

