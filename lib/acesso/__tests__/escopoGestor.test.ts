import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Teste de isolamento: um gestor logado só pode ver / programar férias da
 * PRÓPRIA equipe. Simula a sessão de um gestor comum (gestor 1) e tenta
 * alcançar um colaborador de outro gestor (gestor 2).
 */

const SESSAO_GESTOR = {
  email: "gestor1@msbbrasil.com",
  nome: "Gestor Um",
  cargo: "Gerente",
  tipo: "gestor" as const,
  gestorId: 1,
  colaboradorId: 1,
  liberados: ["ferias.controle", "ferias.planejamento"],
  editorColaboradores: false,
};

const mocks = vi.hoisted(() => ({
  obterSessaoAtual: vi.fn(),
  listarColaboradores: vi.fn(),
  buscarPeriodo: vi.fn(),
  listarPorPeriodo: vi.fn(),
  criarLancamentoCalculado: vi.fn(),
  criarLancamentoManual: vi.fn(),
  donoDoLancamento: vi.fn(),
  cancelarLancamento: vi.fn(),
  darBaixa: vi.fn(),
  reverterBaixa: vi.fn(),
  listarAtivos: vi.fn(),
}));

vi.mock("@/lib/auth/sessao", () => ({ obterSessaoAtual: mocks.obterSessaoAtual }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/db/colaboradores", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/colaboradores")>()),
  listarColaboradores: mocks.listarColaboradores,
}));
vi.mock("@/lib/db/periodosAquisitivos", () => ({ buscarPeriodo: mocks.buscarPeriodo }));
vi.mock("@/lib/db/lancamentosFerias", () => ({
  ErroValidacaoFerias: class ErroValidacaoFerias extends Error {},
  listarPorPeriodo: mocks.listarPorPeriodo,
  criarLancamentoCalculado: mocks.criarLancamentoCalculado,
  criarLancamentoManual: mocks.criarLancamentoManual,
  donoDoLancamento: mocks.donoDoLancamento,
  cancelarLancamento: mocks.cancelarLancamento,
  darBaixa: mocks.darBaixa,
  reverterBaixa: mocks.reverterBaixa,
  listarLancamentosAtivosComContexto: mocks.listarAtivos,
}));

function colab(id: number, nome: string, gestorId: number | null) {
  return {
    id,
    nome,
    gestorId,
    liderDiretoNome: null,
    status: "ativo",
    cpf: "123.456.789-00",
    salarioBase: 9999,
    cargo: "Analista",
    departamento: "Qualidade",
    vinculo: "CLT",
  };
}

// Equipe do gestor 1: 10 e 11. Equipe do gestor 2: 20. Sem gestor: 30.
const TODOS = [
  colab(1, "Gestor Um", null),
  colab(2, "Gestor Dois", null),
  colab(10, "Ana Equipe Um", 1),
  colab(11, "Bruno Equipe Um", 1),
  colab(20, "Carla Equipe Dois", 2),
  colab(30, "Davi Sem Gestor", null),
];

// periodo 100 -> colaborador 10 (minha equipe) | 200 -> 20 (outra equipe) | 101 -> eu mesmo (1)
const PERIODOS: Record<number, { id: number; colaboradorId: number }> = {
  100: { id: 100, colaboradorId: 10 },
  101: { id: 101, colaboradorId: 1 },
  200: { id: 200, colaboradorId: 20 },
};

const jsonReq = (body: unknown) =>
  new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) }) as never;

const BODY_CALCULADO = { diasSolicitados: 10, dataInicioPrevista: "2027-02-01", operador: "Gestor Um" };
const BODY_MANUAL = { diasGozados: 10, dataInicioGozo: "2027-02-01", dataFimGozo: "2027-02-10", operador: "Gestor Um" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessaoAtual.mockResolvedValue(SESSAO_GESTOR);
  mocks.listarColaboradores.mockResolvedValue(TODOS);
  mocks.buscarPeriodo.mockImplementation(async (id: number) => PERIODOS[id] ?? null);
  mocks.listarPorPeriodo.mockResolvedValue([{ id: 1 }]);
  mocks.criarLancamentoCalculado.mockResolvedValue({ id: 999 });
  mocks.criarLancamentoManual.mockResolvedValue({ id: 999 });
  // lançamento 5001 é de colaborador da minha equipe (10); 5002 é da outra equipe (20)
  mocks.donoDoLancamento.mockImplementation(async (id: number) =>
    id === 5001 ? { colaboradorId: 10, pj: false } : id === 5002 ? { colaboradorId: 20, pj: false } : null,
  );
  mocks.cancelarLancamento.mockResolvedValue({ id: 1 });
  mocks.darBaixa.mockResolvedValue({ id: 1 });
  mocks.reverterBaixa.mockResolvedValue({ id: 1 });
  mocks.listarAtivos.mockResolvedValue([
    { colaboradorId: 10, colaboradorNome: "ANA" },
    { colaboradorId: 1, colaboradorNome: "GESTOR UM" },
    { colaboradorId: 20, colaboradorNome: "CARLA" },
    { colaboradorId: 30, colaboradorNome: "DAVI" },
  ]);
});

describe("gestor vê só a própria equipe", () => {
  it("GET /api/colaboradores devolve só os liderados, sem dados pessoais", async () => {
    const { GET } = await import("@/app/api/colaboradores/route");
    const res = await GET();
    const { colaboradores } = (await res.json()) as { colaboradores: Record<string, unknown>[] };

    expect(colaboradores.map((c) => c.id).sort()).toEqual([10, 11]);
    for (const c of colaboradores) {
      expect(c.cpf).toBeNull();
      expect(c.salarioBase).toBe(0);
    }
  });

  it("administrador continua vendo todos", async () => {
    mocks.obterSessaoAtual.mockResolvedValue({ ...SESSAO_GESTOR, tipo: "administrador", colaboradorId: null });
    const { GET } = await import("@/app/api/colaboradores/route");
    const { colaboradores } = (await (await GET()).json()) as { colaboradores: unknown[] };
    expect(colaboradores).toHaveLength(TODOS.length);
  });
});

describe("gestor só programa férias da própria equipe (e dele mesmo)", () => {
  it("calculado: programa liderado e a si mesmo; bloqueia outra equipe", async () => {
    const { POST } = await import("@/app/api/periodos-aquisitivos/[id]/lancamentos/calculado/route");

    expect((await POST(jsonReq(BODY_CALCULADO), ctx(100))).status).toBe(201);
    expect((await POST(jsonReq(BODY_CALCULADO), ctx(101))).status).toBe(201);

    const fora = await POST(jsonReq(BODY_CALCULADO), ctx(200));
    expect(fora.status).toBe(403);
    expect(mocks.criarLancamentoCalculado).toHaveBeenCalledTimes(2);
  });

  it("manual: bloqueia período de colaborador de outra equipe", async () => {
    const { POST } = await import("@/app/api/periodos-aquisitivos/[id]/lancamentos/manual/route");

    expect((await POST(jsonReq(BODY_MANUAL), ctx(100))).status).toBe(201);

    const fora = await POST(jsonReq(BODY_MANUAL), ctx(200));
    expect(fora.status).toBe(403);
    expect(mocks.criarLancamentoManual).toHaveBeenCalledTimes(1);
  });

  it("lista de lançamentos: bloqueia período de outra equipe", async () => {
    const { GET } = await import("@/app/api/periodos-aquisitivos/[id]/lancamentos/route");
    const req = new Request("http://localhost/x");

    expect((await GET(req, ctx(100))).status).toBe(200);
    expect((await GET(req, ctx(200))).status).toBe(403);
  });
});

describe("gestor só altera lançamentos da própria equipe", () => {
  const BAIXA = { dataInicioReal: "2027-02-01", dataFimReal: "2027-02-10", dataRetorno: "2027-02-11", diasGozadosReal: 10, operador: "Gestor Um" };
  const CANCELAR = { motivo: "mudança de planos", operador: "Gestor Um" };
  const REVERTER = { operador: "Gestor Um" };

  it.each([
    ["baixa", () => import("@/app/api/lancamentos-ferias/[id]/baixa/route"), BAIXA, mocks.darBaixa],
    ["cancelar", () => import("@/app/api/lancamentos-ferias/[id]/cancelar/route"), CANCELAR, mocks.cancelarLancamento],
    ["reverter", () => import("@/app/api/lancamentos-ferias/[id]/reverter/route"), REVERTER, mocks.reverterBaixa],
  ])("%s: libera a equipe, bloqueia outra equipe", async (_nome, carregar, body, operacao) => {
    const { POST } = await carregar();
    expect((await POST(jsonReq(body), ctx(5001))).status).toBe(200);
    expect((await POST(jsonReq(body), ctx(5002))).status).toBe(403);
    expect(operacao).toHaveBeenCalledTimes(1);
  });

  it("ativos: devolve só a equipe e o próprio gestor", async () => {
    const { GET } = await import("@/app/api/lancamentos-ferias/ativos/route");
    const { lancamentos } = (await (await GET()).json()) as { lancamentos: { colaboradorId: number }[] };
    expect(lancamentos.map((l) => l.colaboradorId).sort((a, b) => a - b)).toEqual([1, 10]);
  });

  it("ativos: administrador vê todos", async () => {
    mocks.obterSessaoAtual.mockResolvedValue({ ...SESSAO_GESTOR, tipo: "administrador", colaboradorId: null });
    const { GET } = await import("@/app/api/lancamentos-ferias/ativos/route");
    const { lancamentos } = (await (await GET()).json()) as { lancamentos: unknown[] };
    expect(lancamentos).toHaveLength(4);
  });
});

/**
 * Rotas que mexem em férias de QUALQUER colaborador e não dão para exercitar
 * só com o id da URL: conferimos que o código chama o filtro de equipe.
 */
describe("rotas de férias que precisam checar a equipe do gestor", () => {
  const ROTAS = [
    "app/api/programacao-ferias/importar/route.ts",
    "app/api/lancamentos-ferias/[id]/cancelar/route.ts",
    "app/api/lancamentos-ferias/[id]/baixa/route.ts",
    "app/api/lancamentos-ferias/[id]/reverter/route.ts",
    "app/api/lancamentos-ferias/ativos/route.ts",
  ];
  const FILTROS = /podeLancarFeriasDe|dentroDoEscopo|filtrarPorEquipe|escopoFeriasDoGestor|escopoColaboradoresDoGestor|podeMexerNoLancamento|editaColaboradores/;

  it.each(ROTAS)("%s aplica filtro de equipe", (rota) => {
    const fonte = readFileSync(join(process.cwd(), rota), "utf8");
    expect(fonte).toMatch(FILTROS);
  });
});
