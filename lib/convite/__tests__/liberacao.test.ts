import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarTokenLiberacao, emailConfereComConvite, tokenLiberacaoValido } from "../tokenLiberacao";

const SEGREDO = "segredo-de-teste";
const AGORA = 1_800_000_000;

describe("token de liberação", () => {
  it("aceita o token certo para o convite e a finalidade certos", () => {
    const t = criarTokenLiberacao("link", 7, AGORA + 60, SEGREDO);
    expect(tokenLiberacaoValido("link", 7, t, SEGREDO, AGORA)).toBe(true);
  });

  it("recusa token de outro convite, de outra finalidade, expirado, adulterado ou com outro segredo", () => {
    const t = criarTokenLiberacao("link", 7, AGORA + 60, SEGREDO);
    expect(tokenLiberacaoValido("link", 8, t, SEGREDO, AGORA)).toBe(false);
    expect(tokenLiberacaoValido("acesso", 7, t, SEGREDO, AGORA)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, t, SEGREDO, AGORA + 61)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, t, "outro-segredo", AGORA)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, t.replace(/.$/, (c) => (c === "a" ? "b" : "a")), SEGREDO, AGORA)).toBe(false);
    // estender a validade sem reassinar
    expect(tokenLiberacaoValido("link", 7, `${AGORA + 9999}.${t.split(".")[1]}`, SEGREDO, AGORA)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, "", SEGREDO, AGORA)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, undefined, SEGREDO, AGORA)).toBe(false);
    expect(tokenLiberacaoValido("link", 7, "lixo", SEGREDO, AGORA)).toBe(false);
  });
});

describe("e-mail digitado x e-mail do convite", () => {
  it("ignora maiúsculas e espaços, mas exige o mesmo endereço", () => {
    expect(emailConfereComConvite("  Ana@Empresa.com ", "ana@empresa.com")).toBe(true);
    expect(emailConfereComConvite("outra@empresa.com", "ana@empresa.com")).toBe(false);
  });
});

// ---- Rotas: nada do conteúdo do link abre sem a liberação por e-mail ----

const jar = new Map<string, string>();
const mocks = vi.hoisted(() => ({ enviarEmail: vi.fn(), buscarConvitePorToken: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nome: string) => (jar.has(nome) ? { value: jar.get(nome) } : undefined),
    set: (nome: string, valor: string) => void jar.set(nome, valor),
  }),
}));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/email", () => ({ emailConfigurado: () => true, enviarEmail: mocks.enviarEmail }));
vi.mock("@/lib/db/convites", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/convites")>()),
  buscarConvitePorToken: mocks.buscarConvitePorToken,
  marcarConviteAberto: vi.fn(),
  marcarConviteUsado: vi.fn(),
}));

const EM_UMA_HORA = () => new Date(Date.now() + 3600_000).toISOString();
const CONVITES = {
  // colaborador já cadastrado
  "tok-existente": { id: 1, colaboradorId: 10, email: "ana@empresa.com", token: "tok-existente", abertoEm: null, usadoEm: null, dadosEnviadosEm: null },
  // pré-cadastro (novo colaborador)
  "tok-novo": { id: 2, colaboradorId: null, email: "novo@gmail.com", token: "tok-novo", abertoEm: null, usadoEm: null, dadosEnviadosEm: null },
} as const;

const ctx = (token: string) => ({ params: Promise.resolve({ token }) }) as never;
const post = (corpo: unknown) =>
  new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules(); // zera o limite de pedidos (memória do módulo) entre os testes
  jar.clear();
  process.env.AUTH_SECRET = SEGREDO;
  mocks.buscarConvitePorToken.mockImplementation(async (t: string) => {
    const c = CONVITES[t as keyof typeof CONVITES];
    return c ? { ...c, criadoEm: new Date().toISOString(), expiraEm: EM_UMA_HORA() } : null;
  });
});

/** Pede o e-mail de liberação e devolve o código (?liberar=) que foi no e-mail. */
async function pedirEClicar(token: string, email: string): Promise<string> {
  const { POST } = await import("@/app/api/convites/token/[token]/liberacao/route");
  const res = await POST(post({ email }), ctx(token));
  expect(res.status).toBe(200);
  const corpo = mocks.enviarEmail.mock.calls.at(-1)?.[0] as { texto: string };
  return new URL(corpo.texto.match(/https?:\/\/\S+/)![0]).searchParams.get("liberar")!;
}

describe.each(Object.keys(CONVITES))("link %s: conteúdo só abre depois de liberar por e-mail", (token) => {
  const email = CONVITES[token as keyof typeof CONVITES].email;

  it("sem liberar, todas as rotas do conteúdo respondem 401", async () => {
    const principal = await import("@/app/api/convites/token/[token]/route");
    const documentos = await import("@/app/api/convites/token/[token]/documentos/route");
    const estrangeiro = await import("@/app/api/convites/token/[token]/estrangeiro/route");
    const finalizar = await import("@/app/api/convites/token/[token]/finalizar/route");
    const apagar = await import("@/app/api/convites/token/[token]/documentos/[docId]/route");

    const respostas = [
      await principal.GET(new Request("http://localhost/x"), ctx(token)),
      await principal.PATCH(post({}), ctx(token)),
      await documentos.POST(new Request("http://localhost/x", { method: "POST", body: new FormData() }), ctx(token)),
      await estrangeiro.PUT(post({}), ctx(token)),
      await finalizar.POST(post({}), ctx(token)),
      await apagar.DELETE(new Request("http://localhost/x"), { params: Promise.resolve({ token, docId: "1" }) }),
    ];
    // Pré-cadastro: algumas rotas (anexos/finalizar) já dão 404 por não haver colaborador ainda — também sem conteúdo.
    const aceitos = token === "tok-novo" ? [401, 404] : [401];
    for (const r of respostas) {
      expect(aceitos).toContain(r.status);
      if (r.status === 401) expect(((await r.json()) as { requerLiberacao?: boolean }).requerLiberacao).toBe(true);
    }
    // as duas rotas que devolvem/gravam os dados pessoais exigem liberação em qualquer tipo de link
    expect(respostas[0].status).toBe(401);
    expect(respostas[1].status).toBe(401);
  });

  it("e-mail errado: resposta igual à do certo, mas nenhum e-mail sai", async () => {
    const { POST } = await import("@/app/api/convites/token/[token]/liberacao/route");
    const res = await POST(post({ email: "intruso@qualquer.com" }), ctx(token));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.enviarEmail).not.toHaveBeenCalled();
  });

  it("e-mail certo: o e-mail vai só para o endereço do convite e o clique libera o conteúdo", async () => {
    const codigo = await pedirEClicar(token, email.toUpperCase());
    expect(mocks.enviarEmail).toHaveBeenCalledTimes(1);
    expect(mocks.enviarEmail.mock.calls[0][0].para).toBe(email);

    const { POST: liberar } = await import("@/app/api/convites/token/[token]/liberar/route");
    expect((await liberar(post({ liberar: codigo }), ctx(token))).status).toBe(200);

    const { GET } = await import("@/app/api/convites/token/[token]/route");
    // pré-cadastro devolve o formulário em branco; colaborador existente consulta o banco (mockado): só importa não ser 401
    const aberto = await GET(new Request("http://localhost/x"), ctx(token)).catch(() => null);
    expect(aberto?.status).not.toBe(401);
    if (token === "tok-novo") expect(((await aberto!.json()) as { novo: boolean }).novo).toBe(true);
  });

  it("código de liberação inventado ou de outro convite não libera", async () => {
    const { POST: liberar } = await import("@/app/api/convites/token/[token]/liberar/route");
    expect((await liberar(post({ liberar: "123.inventado-qualquer" }), ctx(token))).status).toBe(400);

    const outro = Object.keys(CONVITES).find((t) => t !== token)!;
    const codigoDoOutro = await pedirEClicar(outro, CONVITES[outro as keyof typeof CONVITES].email);
    expect((await liberar(post({ liberar: codigoDoOutro }), ctx(token))).status).toBe(400);
    expect(jar.size).toBe(0);
  });
});

describe("limite de pedidos", () => {
  it("segundo pedido em seguida para o mesmo convite recebe 429", async () => {
    const { POST } = await import("@/app/api/convites/token/[token]/liberacao/route");
    const email = "ana@empresa.com";
    await POST(post({ email }), ctx("tok-existente"));
    const segundo = await POST(post({ email }), ctx("tok-existente"));
    expect(segundo.status).toBe(429);
  });
});
