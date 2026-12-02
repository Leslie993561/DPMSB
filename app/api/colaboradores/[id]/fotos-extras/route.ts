import { obterSessaoAtual } from "@/lib/auth/sessao";
import { adicionarFotoExtra, listarFotosExtras } from "@/lib/db/colaboradorFotos";
import { buscarColaborador } from "@/lib/db/colaboradores";

export const runtime = "nodejs";

const TAMANHO_MAX = 10 * 1024 * 1024;
const TIPOS_ACEITOS = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

/** Fotos de familiares/dependentes são dado pessoal: só o RH (administrador ou gestor com edição de colaboradores). */
async function exigirRh() {
  const s = await obterSessaoAtual();
  return s && (s.tipo === "administrador" || s.editorColaboradores === true) ? s : null;
}

function idValido(v: string): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await exigirRh())) return Response.json({ erro: "Sem permissão." }, { status: 403 });
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });
  return Response.json({ fotos: await listarFotosExtras(id) });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await exigirRh())) return Response.json({ erro: "Sem permissão." }, { status: 403 });
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });
  if (!(await buscarColaborador(id))) return Response.json({ erro: "Colaborador não encontrado." }, { status: 404 });

  const form = await request.formData();
  const arquivo = form.get("arquivo");
  const nome = String(form.get("nome") ?? "").trim();
  const parentesco = String(form.get("parentesco") ?? "").trim();
  if (!(arquivo instanceof File)) return Response.json({ erro: "Envie uma imagem." }, { status: 400 });
  if (!nome) return Response.json({ erro: "Informe o nome de quem aparece na foto." }, { status: 400 });
  if (!parentesco) return Response.json({ erro: "Informe o grau de parentesco." }, { status: 400 });
  if (nome.length > 120 || parentesco.length > 60) return Response.json({ erro: "Nome ou parentesco muito longo." }, { status: 400 });
  if (!TIPOS_ACEITOS.has(arquivo.type)) return Response.json({ erro: "Use uma imagem JPG, PNG ou WebP." }, { status: 400 });
  if (arquivo.size > TAMANHO_MAX) return Response.json({ erro: "A foto não pode passar de 10MB." }, { status: 400 });

  try {
    await adicionarFotoExtra(id, nome, parentesco, Buffer.from(await arquivo.arrayBuffer()));
  } catch {
    return Response.json({ erro: "Não foi possível ler essa imagem." }, { status: 400 });
  }
  return Response.json({ ok: true }, { status: 201 });
}
