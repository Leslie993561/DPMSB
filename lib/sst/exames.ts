import "server-only";
import { randomUUID } from "node:crypto";
import { buscarColaborador, listarColaboradores, type Vinculo } from "@/lib/db/colaboradores";
import { sstQuery, sstTransacao } from "./db";
import { emEscopo, type EscopoColaboradores } from "./escopo";
import { CATALOGO_EXAMES_OCUPACIONAIS } from "./domain";

/**
 * As 31 funções da Matriz Ocupacional real da empresa (Leslie repassou a
 * planilha função → exame). Bem mais ampla que a Matriz de EPI (10 funções,
 * só quem usa EPI) porque exame ocupacional é para todo mundo, não só o
 * chão de fábrica.
 */
export const FUNCOES_MATRIZ_EXAMES = [
  "Analista Administrativo",
  "Analista De Engenharia",
  "Analista De Engenharia De Processo",
  "Analista De Engenharia De Produtos",
  "Analista De Engenharia De Projetos",
  "Analista De Gente E Gestão",
  "Analista De Melhoria Contínua",
  "Analista De Pcp",
  "Analista De Qualidade",
  "Analista Financeiro",
  "Assistente De Controle Da Qualidade",
  "Assistente De Operações De Vendas",
  "Assistente De Pcp",
  "Assistente De Rh",
  "Assistente De Tecnologia Da Informação",
  "Assistente De Vendas",
  "Assistente Logístico",
  "Auxiliar De Produção",
  "Auxiliar De Produção I",
  "Auxiliar De Produção II",
  "Auxiliar De Produção III",
  "Auxiliar De Serviços Gerais",
  "Coordenador (a) De Garantia Da Qualidade E Assuntos Regulatórios",
  "Estagiário De Projetos",
  "Inspetora Da Qualidade",
  "Jovem Aprendiz Administrativo",
  "Jovem Aprendiz De Logística",
  "Líder De Manutenção",
  "Supervisor (a) De Produção",
  "Supervisor De Vendas",
  "Técnico Em Manutenção Geral",
];

const PALAVRAS_IGNORADAS = new Set(["de", "da", "do", "das", "dos", "em", "e", "a", "i", "ii", "iii"]);

/** Mesmo algoritmo de casamento cargo/setor → função de lib/sst/epi.ts, parametrizado pela lista de funções. */
function radicais(texto: string | null): string[] {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((p) => p && !PALAVRAS_IGNORADAS.has(p))
    .map((p) => p.slice(0, 5));
}

function funcaoCorrespondente(cargo: string | null, departamento: string | null, funcoes: string[]): string | null {
  const doCargo = radicais(cargo);
  if (doCargo.length === 0) return null;
  const doColaborador = new Set([...doCargo, ...radicais(departamento)]);

  let melhor: { funcao: string; cobertura: number; tamanho: number } | null = null;
  for (const funcao of funcoes) {
    const daFuncao = radicais(funcao);
    if (!doCargo.every((r) => daFuncao.includes(r))) continue;
    const cobertura = daFuncao.filter((r) => doColaborador.has(r)).length / daFuncao.length;
    if (cobertura < 0.6) continue;
    if (!melhor || cobertura > melhor.cobertura || (cobertura === melhor.cobertura && funcao.length < melhor.tamanho)) {
      melhor = { funcao, cobertura, tamanho: funcao.length };
    }
  }
  return melhor?.funcao ?? null;
}

// ---------- Matriz por função (função → exames obrigatórios) ----------

export interface FuncaoExames {
  funcao: string;
  exames: string[];
}

async function obterExamesPorFuncao(): Promise<Map<string, string[]>> {
  const linhas = await sstQuery<{ funcao: string; exames: string[] }>("SELECT funcao, exames FROM sst_matriz_exames_funcao");
  return new Map(linhas.map((l) => [l.funcao, l.exames]));
}

/** Funções fixas (FUNCOES_MATRIZ_EXAMES) que a RH removeu da tela — não dá pra apagar a constante do código, só "esconder". */
async function obterFuncoesRemovidas(): Promise<Set<string>> {
  const linhas = await sstQuery<{ funcao: string }>("SELECT funcao FROM sst_matriz_exames_removidas");
  return new Set(linhas.map((l) => l.funcao));
}

/**
 * Fixas (FUNCOES_MATRIZ_EXAMES) + as que a RH cadastrou na tela, menos as
 * que ela removeu. RH pode adicionar cargo/função novo e remover qualquer
 * um, fixo ou não — igual à Matriz de EPI.
 */
export async function obterMatrizExames(): Promise<FuncaoExames[]> {
  const [mapa, removidas] = await Promise.all([obterExamesPorFuncao(), obterFuncoesRemovidas()]);
  const funcoes = [...new Set([...FUNCOES_MATRIZ_EXAMES, ...mapa.keys()])].filter((f) => !removidas.has(f));
  return funcoes.sort((a, b) => a.localeCompare(b, "pt-BR")).map((funcao) => ({ funcao, exames: mapa.get(funcao) ?? [] }));
}

/** RH adiciona/edita os exames de uma função — nova ou já existente. */
export async function atualizarExamesDaFuncao(funcao: string, exames: string[]): Promise<void> {
  const nome = funcao.trim();
  if (!nome) throw new Error("Informe o nome do cargo/função.");
  const limpos = [...new Set(exames.map((e) => e.trim()).filter(Boolean))];
  await sstQuery(
    `INSERT INTO sst_matriz_exames_funcao (funcao, exames, atualizado_em) VALUES ($1, $2, now())
       ON CONFLICT (funcao) DO UPDATE SET exames = EXCLUDED.exames, atualizado_em = now()`,
    [nome, limpos],
  );
  await sstQuery("DELETE FROM sst_matriz_exames_removidas WHERE funcao = $1", [nome]);
}

/** RH remove um cargo/função inteiro da matriz — fixo (só some da tela) ou cadastrado por ela (some de vez). */
export async function removerFuncaoDaMatriz(funcao: string): Promise<void> {
  await sstQuery("DELETE FROM sst_matriz_exames_funcao WHERE funcao = $1", [funcao]);
  await sstQuery(
    `INSERT INTO sst_matriz_exames_removidas (funcao) VALUES ($1) ON CONFLICT (funcao) DO NOTHING`,
    [funcao],
  );
}

// ---------- Matriz Ocupacional (setor → cargo → riscos/EPIs/exames) ----------

/** Uma linha de risco do PGR: agente (ex.: "Ruído continuo ou intermitente") e frequência de exposição. */
export interface RiscoCargo {
  /** Grupo do agente: "ACIDENTES / MECÂNICOS", "ERGONÔMICOS", "FÍSICOS", "QUÍMICOS", "BIOLÓGICOS". */
  tipo: string;
  descricao: string;
  frequencia: string;
}

export interface CargoOcupacional {
  cargo: string;
  cbo: string;
  setor: string;
  riscos: RiscoCargo[];
  epis: string[];
  /** Nomes dos exames — mesmo catálogo de domain.ts; periodicidade vem de lá, não é repetida aqui. */
  exames: string[];
  /** Quantos colaboradores reais do Quadro têm esse cargo neste departamento. */
  totalColaboradores: number;
  /** Nenhum cargo cadastrado (planilha de riscos) deu match — ainda não tem risco/EPI/exame levantado para este cargo real. */
  semDadosCadastrados: boolean;
}

export interface SetorOcupacional {
  setor: string;
  cargos: CargoOcupacional[];
}

interface CargoCadastrado {
  cargo: string;
  cbo: string;
  setor: string;
  riscos: RiscoCargo[];
  epis: string[];
  exames: string[];
}

async function obterCargosCadastrados(): Promise<CargoCadastrado[]> {
  return sstQuery<CargoCadastrado>(
    "SELECT cargo, cbo, setor, riscos, epis, exames FROM sst_cargos_ocupacionais ORDER BY cargo",
  );
}

/**
 * Matriz Ocupacional agrupada pelo Departamento e Cargo REAIS do Quadro de
 * Colaboradores — não pela planilha de riscos isolada, porque "os cargos que
 * envolvem cada setor dependem do que for colocado no quadro" (ela muda
 * conforme contratações). O risco/EPI/exame de cada cargo real vem do melhor
 * match (mesmo algoritmo de radical usado pra Matriz por Função) contra a
 * planilha de riscos (scripts/seed-cargos-ocupacionais.js); sem match
 * confiável, o cargo aparece mesmo assim, só marcado como sem dados — nunca
 * inventamos risco pra fechar a lista.
 */
export async function obterCargosOcupacionais(): Promise<SetorOcupacional[]> {
  const [colaboradores, cadastrados] = await Promise.all([listarColaboradores(), obterCargosCadastrados()]);
  const nomesCadastrados = cadastrados.map((c) => c.cargo);

  const porDepartamento = new Map<string, Map<string, number>>();
  for (const c of colaboradores) {
    if (!c.cargo || !c.departamento) continue;
    const porCargo = porDepartamento.get(c.departamento) ?? new Map<string, number>();
    porCargo.set(c.cargo, (porCargo.get(c.cargo) ?? 0) + 1);
    porDepartamento.set(c.departamento, porCargo);
  }

  return [...porDepartamento.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([departamento, porCargo]) => ({
      setor: departamento,
      cargos: [...porCargo.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cargoReal, totalColaboradores]) => {
          const nomeMatch = funcaoCorrespondente(cargoReal, departamento, nomesCadastrados);
          const dados = nomeMatch ? cadastrados.find((c) => c.cargo === nomeMatch) : undefined;
          return {
            cargo: cargoReal,
            cbo: dados?.cbo ?? "",
            setor: departamento,
            riscos: dados?.riscos ?? [],
            epis: dados?.epis ?? [],
            exames: dados?.exames ?? [],
            totalColaboradores,
            semDadosCadastrados: !dados,
          };
        }),
    }));
}

// ---------- Vencimento (periodicidade do catálogo × última realização) ----------

const PERIODICIDADE_POR_EXAME = new Map(CATALOGO_EXAMES_OCUPACIONAIS.map((c) => [c.nome, c.periodicidade]));

/** "12 meses" → 12; "Sem periódico"/vazio → null (feito uma vez, nunca vence de novo). */
function mesesDaPeriodicidade(exame: string): number | null {
  const m = /^(\d+)\s*mes/i.exec((PERIODICIDADE_POR_EXAME.get(exame) ?? "").trim());
  return m ? Number(m[1]) : null;
}

/** "DD/MM/AAAA" + N meses → "DD/MM/AAAA". */
function somarMeses(dataBr: string, meses: number): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1 + meses, Number(m[1]));
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/**
 * ECG — periodicidade por idade (ambos os sexos): 40 anos completos ou mais na
 * data de referência → a cada 12 meses. Abaixo de 40 não se aplica
 * automaticamente (nem exige, nem vence). Sem data de nascimento não dá pra
 * saber a idade, então a regra também não se aplica.
 */
const EXAME_ECG = "ECG";
const IDADE_MINIMA_ECG = 40;
const MESES_ECG = 12;

/** Data de nascimento do cadastro (ISO "aaaa-mm-dd" ou "DD/MM/AAAA") → Date local, ou null. */
function parseNascimento(valor: string | null | undefined): Date | null {
  const s = (valor ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  const [a, m, d] = iso ? [iso[1], iso[2], iso[3]] : br ? [br[3], br[2], br[1]] : [];
  if (!a) return null;
  const data = new Date(Number(a), Number(m) - 1, Number(d));
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Idade completa em anos na data de referência; null se não há data de nascimento válida. */
function idadeEm(nascimento: string | null | undefined, referencia: Date): number | null {
  const n = parseNascimento(nascimento);
  if (!n) return null;
  let idade = referencia.getFullYear() - n.getFullYear();
  if (referencia.getMonth() < n.getMonth() || (referencia.getMonth() === n.getMonth() && referencia.getDate() < n.getDate())) idade--;
  return idade;
}

function ecgSeAplica(nascimento: string | null | undefined, referencia: Date): boolean {
  const idade = idadeEm(nascimento, referencia);
  return idade !== null && idade >= IDADE_MINIMA_ECG;
}

function dataBrParaDate(dataBr: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

/** Próxima data prevista pra um exame, a partir de quando foi feito — null se o exame não repete ("Sem periódico"). */
function calcularDataPrevista(exame: string, dataRealizacaoBr: string, nascimento?: string | null): string | null {
  if (exame === EXAME_ECG) {
    const feitoEm = dataBrParaDate(dataRealizacaoBr);
    return feitoEm && ecgSeAplica(nascimento, feitoEm) ? somarMeses(dataRealizacaoBr, MESES_ECG) : null;
  }
  const meses = mesesDaPeriodicidade(exame);
  return meses ? somarMeses(dataRealizacaoBr, meses) : null;
}

/** Datas de nascimento (como no cadastro) dos colaboradores — a idade decide a regra do ECG. */
async function obterNascimentos(ids?: number[]): Promise<Map<number, string | null>> {
  const linhas = ids
    ? await sstQuery<{ id: number; data_nascimento: string | null }>(
        "SELECT id, data_nascimento FROM colaboradores WHERE id = ANY($1)",
        [ids],
      )
    : await sstQuery<{ id: number; data_nascimento: string | null }>("SELECT id, data_nascimento FROM colaboradores");
  return new Map(linhas.map((l) => [Number(l.id), l.data_nascimento]));
}

/** "DD/MM/AAAA" já passou da data de hoje? */
function dataPassou(dataBr: string, hoje: Date): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  if (!m) return false;
  const alvo = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return alvo < new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
}

/**
 * Vencido = nunca foi feito, OU foi feito mas a data prevista (periodicidade)
 * já passou. Exame sem periodicidade ("Sem periódico") feito uma vez nunca
 * vence de novo.
 */
function exameVencido(dataPrevista: string | null | undefined, feito: boolean, hoje: Date): boolean {
  if (!feito) return true;
  if (!dataPrevista) return false;
  return dataPassou(dataPrevista, hoje);
}

/** Última realização de cada exame do colaborador (uma nova realização substitui a anterior). */
async function obterUltimasRealizacoes(colaboradorId: number): Promise<Map<string, { dataRealizacao: string; dataPrevista: string | null }>> {
  const linhas = await sstQuery<{ exame: string; data_realizacao: string; data_prevista: string | null }>(
    `SELECT DISTINCT ON (exame) exame, data_realizacao, data_prevista FROM sst_exames_realizados
       WHERE colab_id = $1 ORDER BY exame, to_date(NULLIF(data_realizacao, ''), 'DD/MM/YYYY') DESC NULLS LAST, created_at DESC`,
    [colaboradorId],
  );
  return new Map(linhas.map((l) => [l.exame, { dataRealizacao: l.data_realizacao, dataPrevista: l.data_prevista }]));
}

export interface ExameVencido {
  exame: string;
  /** Data em que a periodicidade estourou — null se o exame nunca foi realizado. */
  dataVencimento: string | null;
}

/** Exames obrigatórios da função que estão vencidos (nunca feitos ou fora da periodicidade) — o que entra no checklist de "Anexar exame". */
function calcularVencidos(
  examesObrigatorios: string[],
  realizados: Map<string, { dataRealizacao?: string; dataPrevista: string | null }>,
  hoje = new Date(),
  nascimento?: string | null,
): ExameVencido[] {
  /** Data prevista efetiva: o ECG recalcula pela idade de hoje (quem fez antes dos 40 e já completou 40 passa a ter 12 meses). */
  const previstaDe = (exame: string): string | null => {
    const info = realizados.get(exame);
    if (exame === EXAME_ECG && info?.dataRealizacao && ecgSeAplica(nascimento, hoje)) return somarMeses(info.dataRealizacao, MESES_ECG);
    return info?.dataPrevista ?? null;
  };
  return examesObrigatorios
    .filter((exame) => {
      // ECG abaixo de 40 anos: regra não se aplica automaticamente, não entra como vencido.
      if (exame === EXAME_ECG && !ecgSeAplica(nascimento, hoje)) return false;
      return exameVencido(previstaDe(exame), realizados.has(exame), hoje);
    })
    .map((exame) => ({ exame, dataVencimento: previstaDe(exame) }));
}

// ---------- Colaboradores (mesmo cadastro do Quadro, igual Gestão de EPI) ----------

export interface ColaboradorExame {
  id: number;
  nome: string;
  cargo: string | null;
  departamento: string | null;
  vinculo: Vinculo | null;
  email: string | null;
  funcaoMatriz: string | null;
  examesObrigatorios: string[];
  /** Quantos dos obrigatórios estão vencidos (nunca feitos ou fora da periodicidade) — mostrado como chip na lista. */
  examesVencidos: number;
}

/**
 * Usa o MESMO cadastro do Quadro de Colaboradores — não uma base à parte.
 * "Vencidos" já considera o histórico real de sst_exames_realizados (ficha de
 * exame, ver mais abaixo) — igual à situação de EPI.
 */
export async function listarColaboradoresParaExames(escopo: EscopoColaboradores = null): Promise<ColaboradorExame[]> {
  const [todos, mapaExames, nascimentos, ultimasRealizacoes] = await Promise.all([
    listarColaboradores(),
    obterExamesPorFuncao(),
    obterNascimentos(),
    sstQuery<{ colab_id: string; exame: string; data_realizacao: string; data_prevista: string | null }>(
      `SELECT DISTINCT ON (colab_id, exame) colab_id, exame, data_realizacao, data_prevista FROM sst_exames_realizados
         ORDER BY colab_id, exame, to_date(NULLIF(data_realizacao, ''), 'DD/MM/YYYY') DESC NULLS LAST, created_at DESC`,
    ),
  ]);
  const realizadosPorColaborador = new Map<number, Map<string, { dataRealizacao: string; dataPrevista: string | null }>>();
  for (const r of ultimasRealizacoes) {
    const id = Number(r.colab_id);
    const mapa = realizadosPorColaborador.get(id) ?? new Map<string, { dataRealizacao: string; dataPrevista: string | null }>();
    mapa.set(r.exame, { dataRealizacao: r.data_realizacao, dataPrevista: r.data_prevista });
    realizadosPorColaborador.set(id, mapa);
  }

  const hoje = new Date();
  return todos
    .filter((c) => c.status !== "desligado" && emEscopo(escopo, c.id))
    .map((c) => {
      const funcao = funcaoCorrespondente(c.cargo, c.departamento, FUNCOES_MATRIZ_EXAMES);
      const examesObrigatorios = funcao ? (mapaExames.get(funcao) ?? []) : [];
      const vencidos = calcularVencidos(examesObrigatorios, realizadosPorColaborador.get(c.id) ?? new Map(), hoje, nascimentos.get(c.id));
      return {
        id: c.id,
        nome: c.nome,
        cargo: c.cargo,
        departamento: c.departamento,
        vinculo: c.vinculo,
        email: c.email,
        funcaoMatriz: funcao,
        examesObrigatorios,
        examesVencidos: vencidos.length,
      };
    });
}

// ---------- Ficha de exame ocupacional (ASO) ----------

export const TIPOS_ASO = [
  { valor: "admissional", label: "Admissional" },
  { valor: "periodico", label: "Periódico" },
  { valor: "retorno", label: "Retorno ao Trabalho" },
  { valor: "demissional", label: "Demissional" },
  { valor: "alteracao_cargo", label: "Alteração de Cargo" },
];

export interface NovaFichaExame {
  colaboradorId: number;
  tipoAso: string;
  /** Um item por exame marcado — todos com a MESMA data de realização (mesmo atendimento). */
  exames: { exame: string; dataRealizacao: string }[];
  /** Só em "Alteração de Cargo": cargo para o qual o colaborador foi promovido e a data (DD/MM/AAAA). */
  novoCargo?: string | null;
  dataPromocao?: string | null;
  anexoUrl?: string | null;
  anexoNome?: string | null;
}

export interface ItemFichaExame {
  exame: string;
  codigo: string;
  dataRealizacao: string;
  /** Próxima data prevista pela periodicidade — null se o exame não repete ("Sem periódico"). */
  dataVencimento: string | null;
}

export interface FichaExameResumo {
  id: string;
  tipoAso: string;
  dataRealizacao: string;
  exames: string[];
  itens: ItemFichaExame[];
  anexoUrl: string | null;
  anexoNome: string | null;
}

/** Registra a ficha (comprovante) e os exames feitos naquele atendimento — data prevista calculada aqui, não vem da tela. */
export async function criarFichaExame(nova: NovaFichaExame, responsavel: string): Promise<{ fichaId: string }> {
  const colaborador = await buscarColaborador(nova.colaboradorId);
  if (!colaborador) throw new Error("Colaborador não encontrado no Quadro.");
  if (nova.exames.length === 0) throw new Error("Selecione ao menos um exame.");

  const fichaId = randomUUID();
  const nascimento = (await obterNascimentos([colaborador.id])).get(colaborador.id);
  await sstTransacao(async (q) => {
    await q(
      `INSERT INTO sst_fichas_exame (id, colab_id, tipo_aso, novo_cargo, data_promocao, anexo_url, anexo_nome, responsavel)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [fichaId, colaborador.id, nova.tipoAso, nova.novoCargo ?? null, nova.dataPromocao ?? null, nova.anexoUrl ?? null, nova.anexoNome ?? null, responsavel],
    );
    for (const item of nova.exames) {
      const dataPrevista = calcularDataPrevista(item.exame, item.dataRealizacao, nascimento);
      await q(
        `INSERT INTO sst_exames_realizados (id, ficha_id, colab_id, exame, data_realizacao, data_prevista)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), fichaId, colaborador.id, item.exame, item.dataRealizacao, dataPrevista],
      );
    }
  });
  return { fichaId };
}

interface LinhaFichaExame {
  id: string;
  tipo_aso: string;
  anexo_url: string | null;
  anexo_nome: string | null;
}

const CODIGO_POR_EXAME = new Map(CATALOGO_EXAMES_OCUPACIONAIS.map((c) => [c.nome, c.codigo]));

/** Histórico de fichas do colaborador (uma linha por atendimento) — pro drawer da Gestão de Exames e a aba Documentos ASO do Quadro. */
export async function listarFichasExameDoColaborador(colaboradorId: number): Promise<FichaExameResumo[]> {
  const [fichas, itens] = await Promise.all([
    sstQuery<LinhaFichaExame>(
      "SELECT id, tipo_aso, anexo_url, anexo_nome FROM sst_fichas_exame WHERE colab_id = $1 ORDER BY created_at DESC",
      [colaboradorId],
    ),
    sstQuery<{ ficha_id: string; exame: string; data_realizacao: string; data_prevista: string | null }>(
      "SELECT ficha_id, exame, data_realizacao, data_prevista FROM sst_exames_realizados WHERE colab_id = $1 ORDER BY created_at",
      [colaboradorId],
    ),
  ]);
  const itensPorFicha = new Map<string, ItemFichaExame[]>();
  for (const i of itens) {
    const lista = itensPorFicha.get(i.ficha_id) ?? [];
    lista.push({
      exame: i.exame,
      codigo: CODIGO_POR_EXAME.get(i.exame) ?? "—",
      dataRealizacao: i.data_realizacao,
      dataVencimento: i.data_prevista,
    });
    itensPorFicha.set(i.ficha_id, lista);
  }
  return fichas.map((f) => {
    const itensDaFicha = itensPorFicha.get(f.id) ?? [];
    return {
      id: f.id,
      tipoAso: f.tipo_aso,
      dataRealizacao: itensDaFicha[0]?.dataRealizacao ?? "",
      exames: itensDaFicha.map((i) => i.exame),
      itens: itensDaFicha,
      anexoUrl: f.anexo_url,
      anexoNome: f.anexo_nome,
    };
  });
}

/** Exames obrigatórios da função que ainda estão vencidos — é o checklist de "Anexar exame ocupacional" (só o que falta, não a lista toda). */
export async function obterExamesVencidosDoColaborador(colaboradorId: number, examesObrigatorios: string[]): Promise<ExameVencido[]> {
  const [realizados, nascimentos] = await Promise.all([obterUltimasRealizacoes(colaboradorId), obterNascimentos([colaboradorId])]);
  return calcularVencidos(examesObrigatorios, realizados, new Date(), nascimentos.get(colaboradorId));
}

/** Dono (colaboradores.id) de uma ficha de exame — as rotas por id de ficha checam o escopo da equipe com isso. */
export async function obterColaboradorIdDaFichaExame(fichaId: string): Promise<number | null> {
  const [f] = await sstQuery<{ colab_id: number }>("SELECT colab_id FROM sst_fichas_exame WHERE id = $1", [fichaId]);
  return f ? Number(f.colab_id) : null;
}

export async function obterAnexoFichaExame(fichaId: string): Promise<{ url: string; nome: string | null } | null> {
  const [f] = await sstQuery<{ anexo_url: string | null; anexo_nome: string | null }>(
    "SELECT anexo_url, anexo_nome FROM sst_fichas_exame WHERE id = $1",
    [fichaId],
  );
  if (!f?.anexo_url) return null;
  return { url: f.anexo_url, nome: f.anexo_nome };
}

/** RH corrige uma ficha: tipo do ASO e os exames (com data própria). Datas em DD/MM/AAAA; a data prevista é recalculada. */
export async function atualizarFichaExame(
  fichaId: string,
  dados: { tipoAso: string; exames: { exame: string; dataRealizacao: string }[] },
): Promise<boolean> {
  if (dados.exames.length === 0) throw new Error("Selecione ao menos um exame.");
  return sstTransacao(async (q) => {
    const atualizadas = await q<{ colab_id: number }>(
      "UPDATE sst_fichas_exame SET tipo_aso = $2 WHERE id = $1 RETURNING colab_id",
      [fichaId, dados.tipoAso],
    );
    if (atualizadas.length === 0) return false;
    await q("DELETE FROM sst_exames_realizados WHERE ficha_id = $1", [fichaId]);
    const [{ data_nascimento: nascimento } = { data_nascimento: null }] = await q<{ data_nascimento: string | null }>(
      "SELECT data_nascimento FROM colaboradores WHERE id = $1",
      [atualizadas[0].colab_id],
    );
    for (const item of dados.exames) {
      await q(
        `INSERT INTO sst_exames_realizados (id, ficha_id, colab_id, exame, data_realizacao, data_prevista)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), fichaId, atualizadas[0].colab_id, item.exame, item.dataRealizacao, calcularDataPrevista(item.exame, item.dataRealizacao, nascimento)],
      );
    }
    return true;
  });
}

export async function excluirFichaExame(fichaId: string): Promise<boolean> {
  const apagadas = await sstQuery<{ id: string }>("DELETE FROM sst_fichas_exame WHERE id = $1 RETURNING id", [fichaId]);
  return apagadas.length > 0;
}

// ---------- Custo e Valores (catálogo de exames) ----------

export interface LinhaCustoExame {
  codigo: string;
  nome: string;
  cargos: number;
  valorUnitario: number;
  /** Previsto p/ o ano corrente (até 31/12): preço × quantos cargos precisam dele — 1 exame por cargo no ano. */
  valorEstimado: number;
  /** Já gasto de fato — sempre 0 por enquanto: não existe registro de exame REALIZADO neste módulo ainda. */
  valorRealizado: number;
}

/** Preço vigente de cada exame: catálogo estático (domain.ts), sobrescrito pelo que estiver em sst_exame_precos. */
export async function obterPrecosExames(): Promise<Map<string, number>> {
  const precos = await sstQuery<{ codigo: string; valor: number }>("SELECT codigo, valor::float8 AS valor FROM sst_exame_precos");
  return new Map<string, number>([
    ...CATALOGO_EXAMES_OCUPACIONAIS.map((c) => [c.codigo, c.valor] as const),
    ...precos.map((p) => [p.codigo, p.valor] as const),
  ]);
}

/** Estimativa pro ano corrente (até 31/12): preço × quantos cargos precisam dele. Realizado = exames de fato registrados este ano (sst_exames_realizados), no preço vigente. */
export async function obterCustosExames(escopo: EscopoColaboradores = null): Promise<LinhaCustoExame[]> {
  const anoAtual = new Date().getFullYear();
  const [precos, realizados] = await Promise.all([
    obterPrecosExames(),
    sstQuery<{ colab_id: number; exame: string; data_realizacao: string }>("SELECT colab_id, exame, data_realizacao FROM sst_exames_realizados"),
  ]);
  const qtdRealizadaPorExame = new Map<string, number>();
  for (const r of realizados) {
    if (!emEscopo(escopo, r.colab_id)) continue;
    const ano = Number(r.data_realizacao.slice(6, 10));
    if (ano !== anoAtual) continue;
    qtdRealizadaPorExame.set(r.exame, (qtdRealizadaPorExame.get(r.exame) ?? 0) + 1);
  }

  return CATALOGO_EXAMES_OCUPACIONAIS.map((c) => {
    const valorUnitario = precos.get(c.codigo) ?? c.valor;
    const qtdRealizada = qtdRealizadaPorExame.get(c.nome) ?? 0;
    return {
      codigo: c.codigo,
      nome: c.nome,
      cargos: c.cargos,
      valorUnitario,
      valorEstimado: valorUnitario * c.cargos,
      valorRealizado: valorUnitario * qtdRealizada,
    };
  }).sort((a, b) => b.valorEstimado - a.valorEstimado);
}

// ---------- Exportação em planilha ----------

export type SituacaoExame = "Pendente" | "Vencido" | "A vencer" | "Em dia";

export interface LinhaSituacaoExame {
  colaborador: string;
  cargo: string;
  departamento: string;
  vinculo: string;
  funcao: string;
  exame: string;
  situacao: SituacaoExame;
  ultimaRealizacao: string;
  vencimento: string;
}

export interface LinhaHistoricoExame {
  colaborador: string;
  cargo: string;
  departamento: string;
  status: string;
  tipoAso: string;
  exame: string;
  dataRealizacao: string;
  dataPrevista: string;
  anexo: string;
}

const DIAS_A_VENCER = 30;

/** Situação atual de cada exame obrigatório de cada colaborador ativo (mesma regra do chip "Vencido" da lista). */
export async function listarSituacaoExamesParaExportar(escopo: EscopoColaboradores = null): Promise<LinhaSituacaoExame[]> {
  const [todos, mapaExames, nascimentos, ultimas] = await Promise.all([
    listarColaboradores(),
    obterExamesPorFuncao(),
    obterNascimentos(),
    sstQuery<{ colab_id: string; exame: string; data_realizacao: string; data_prevista: string | null }>(
      `SELECT DISTINCT ON (colab_id, exame) colab_id, exame, data_realizacao, data_prevista FROM sst_exames_realizados
         ORDER BY colab_id, exame, to_date(NULLIF(data_realizacao, ''), 'DD/MM/YYYY') DESC NULLS LAST, created_at DESC`,
    ),
  ]);
  const porColab = new Map<number, Map<string, { dataRealizacao: string; dataPrevista: string | null }>>();
  for (const r of ultimas) {
    const id = Number(r.colab_id);
    const mapa = porColab.get(id) ?? new Map<string, { dataRealizacao: string; dataPrevista: string | null }>();
    mapa.set(r.exame, { dataRealizacao: r.data_realizacao, dataPrevista: r.data_prevista });
    porColab.set(id, mapa);
  }

  const hoje = new Date();
  const limite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + DIAS_A_VENCER);
  const linhas: LinhaSituacaoExame[] = [];
  for (const c of todos) {
    if (c.status === "desligado" || !emEscopo(escopo, c.id)) continue;
    const funcao = funcaoCorrespondente(c.cargo, c.departamento, FUNCOES_MATRIZ_EXAMES);
    const obrigatorios = funcao ? (mapaExames.get(funcao) ?? []) : [];
    const realizados = porColab.get(c.id) ?? new Map<string, { dataRealizacao: string; dataPrevista: string | null }>();
    const nascimento = nascimentos.get(c.id);
    for (const exame of obrigatorios) {
      // ECG abaixo de 40 anos não é exigido.
      if (exame === EXAME_ECG && !ecgSeAplica(nascimento, hoje)) continue;
      const info = realizados.get(exame);
      const prevista =
        exame === EXAME_ECG && info?.dataRealizacao && ecgSeAplica(nascimento, hoje)
          ? somarMeses(info.dataRealizacao, MESES_ECG)
          : (info?.dataPrevista ?? null);
      let situacao: SituacaoExame;
      if (!info) situacao = "Pendente";
      else if (exameVencido(prevista, true, hoje)) situacao = "Vencido";
      else {
        const d = prevista ? dataBrParaDate(prevista) : null;
        situacao = d && d <= limite ? "A vencer" : "Em dia";
      }
      linhas.push({
        colaborador: c.nome,
        cargo: c.cargo ?? "",
        departamento: c.departamento ?? "",
        vinculo: c.vinculo ?? "",
        funcao: funcao ?? "",
        exame,
        situacao,
        ultimaRealizacao: info?.dataRealizacao ?? "",
        vencimento: prevista ?? "",
      });
    }
  }
  return linhas.sort((a, b) => a.colaborador.localeCompare(b.colaborador, "pt-BR") || a.exame.localeCompare(b.exame, "pt-BR"));
}

/** Histórico completo: toda realização de exame já registrada (todas as fichas), de todos os colaboradores no escopo. */
export async function listarHistoricoExamesParaExportar(escopo: EscopoColaboradores = null): Promise<LinhaHistoricoExame[]> {
  const [todos, registros] = await Promise.all([
    listarColaboradores(),
    sstQuery<{
      colab_id: string;
      exame: string;
      data_realizacao: string;
      data_prevista: string | null;
      tipo_aso: string | null;
      anexo_nome: string | null;
    }>(
      `SELECT r.colab_id, r.exame, r.data_realizacao, r.data_prevista, f.tipo_aso, f.anexo_nome
         FROM sst_exames_realizados r LEFT JOIN sst_fichas_exame f ON f.id = r.ficha_id
         ORDER BY r.colab_id, to_date(NULLIF(r.data_realizacao, ''), 'DD/MM/YYYY') DESC NULLS LAST, r.exame`,
    ),
  ]);
  const porId = new Map(todos.map((c) => [c.id, c]));
  const rotuloAso = new Map(TIPOS_ASO.map((t) => [t.valor, t.label]));
  const linhas: LinhaHistoricoExame[] = [];
  for (const r of registros) {
    const id = Number(r.colab_id);
    const c = porId.get(id);
    if (!c || !emEscopo(escopo, id)) continue;
    linhas.push({
      colaborador: c.nome,
      cargo: c.cargo ?? "",
      departamento: c.departamento ?? "",
      status: c.status === "desligado" ? "Desligado" : "Ativo",
      tipoAso: r.tipo_aso ? (rotuloAso.get(r.tipo_aso) ?? r.tipo_aso) : "",
      exame: r.exame,
      dataRealizacao: r.data_realizacao,
      dataPrevista: r.data_prevista ?? "",
      anexo: r.anexo_nome ?? "",
    });
  }
  return linhas.sort((a, b) => a.colaborador.localeCompare(b.colaborador, "pt-BR"));
}
