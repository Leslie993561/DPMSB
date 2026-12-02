import { obterSessaoAtual } from "@/lib/auth/sessao";
import { blobConfigurado, baixarArquivoPrivado, subirArquivoPrivado } from "@/lib/storage";
import { buscarCaminhoFoto, salvarFoto } from "@/lib/db/colaboradorFotos";
import { buscarColaborador } from "@/lib/db/colaboradores";

export const runtime = "nodejs";

const TAMANHO_MAX = 5 * 1024 * 1024; // 5MB
const TIPOS_ACEITOS = new Set(["image/jpeg", "image/png", "image/webp"]);

function idValido(valor: string): number | null {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Foto do colaborador (proxy do bucket privado). Qualquer pessoa logada vê; só o RH troca. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await obterSessaoAtual())) return Response.json({ erro: "Sem permissão." }, { status: 401 });
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });

  const caminho = await buscarCaminhoFoto(id);
  if (!caminho) return new Response(null, { status: 404 });
  const resposta = await baixarArquivoPrivado(caminho);
  if (!resposta.ok || !resposta.body) return new Response(null, { status: 502 });

  return new Response(resposta.body, {
    headers: {
      "Content-Type": resposta.headers.get("content-type") ?? "image/jpeg",
      // A URL leva ?v=<atualizadoEm>, então pode ser cacheada com folga.
      "Cache-Control": "private, max-age=86400",
    },
  });
}

/** Envia ou troca a foto. Só administrador (ou gestor com edição de colaboradores). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessaoAtual();
  if (!sessao || (sessao.tipo !== "administrador" && sessao.editorColaboradores !== true)) {
    return Response.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = idValido((await params).id);
  if (!id) return Response.json({ erro: "Colaborador inválido." }, { status: 400 });
  if (!(await buscarColaborador(id))) return Response.json({ erro: "Colaborador não encontrado." }, { status: 404 });
  if (!blobConfigurado()) {
    return Response.json({ erro: "Armazenamento de arquivos ainda não configurado no portal." }, { status: 400 });
  }

  const form = await request.formData();
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return Response.json({ erro: "Envie uma imagem." }, { status: 400 });
  if (!TIPOS_ACEITOS.has(arquivo.type)) return Response.json({ erro: "Use uma imagem JPG, PNG ou WebP." }, { status: 400 });
  if (arquivo.size > TAMANHO_MAX) return Response.json({ erro: "A foto não pode passar de 5MB." }, { status: 400 });

  const { url } = await subirArquivoPrivado("colaboradores/fotos", arquivo.name || "foto", arquivo);
  await salvarFoto(id, url);
  return Response.json({ ok: true });
}
