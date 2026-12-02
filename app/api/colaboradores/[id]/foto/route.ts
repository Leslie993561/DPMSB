import { obterSessaoAtual } from "@/lib/auth/sessao";
import { buscarFoto, salvarFoto } from "@/lib/db/colaboradorFotos";
import { buscarColaborador } from "@/lib/db/colaboradores";

export const runtime = "nodejs";

const TAMANHO_MAX = 10 * 1024 * 1024; // 10MB — a foto é reduzida para ~30KB ao gravar
const TIPOS_ACEITOS = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

function idValido(valor: string): number | null {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Foto do colaborador. Qualquer pessoa logada vê; só o RH troca. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await obterSessaoAtual())) return Response.json({ erro: "Sem permissão." }, { status: 401 });
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });

  const foto = await buscarFoto(id);
  if (!foto) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(foto.dados), {
    headers: {
      "Content-Type": foto.tipo,
      // A URL leva ?v=<atualizadoEm>, então pode ser cacheada com folga.
      "Cache-Control": "private, max-age=86400",
    },
  });
}

/** Envia ou troca a foto (convertida para JPEG). Só administrador (ou gestor com edição de colaboradores). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessaoAtual();
  if (!sessao || (sessao.tipo !== "administrador" && sessao.editorColaboradores !== true)) {
    return Response.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });
  if (!(await buscarColaborador(id))) return Response.json({ erro: "Colaborador não encontrado." }, { status: 404 });

  const form = await request.formData();
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return Response.json({ erro: "Envie uma imagem." }, { status: 400 });
  if (!TIPOS_ACEITOS.has(arquivo.type)) return Response.json({ erro: "Use uma imagem JPG, PNG ou WebP." }, { status: 400 });
  if (arquivo.size > TAMANHO_MAX) return Response.json({ erro: "A foto não pode passar de 10MB." }, { status: 400 });

  try {
    await salvarFoto(id, Buffer.from(await arquivo.arrayBuffer()));
  } catch {
    return Response.json({ erro: "Não foi possível ler essa imagem." }, { status: 400 });
  }
  return Response.json({ ok: true });
}
