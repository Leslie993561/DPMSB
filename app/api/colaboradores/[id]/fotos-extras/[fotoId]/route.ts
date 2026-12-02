import { obterSessaoAtual } from "@/lib/auth/sessao";
import { buscarFotoExtra, excluirFotoExtra } from "@/lib/db/colaboradorFotos";

export const runtime = "nodejs";

async function exigirRh() {
  const s = await obterSessaoAtual();
  return Boolean(s && (s.tipo === "administrador" || s.editorColaboradores === true));
}

async function carregar(params: Promise<{ id: string; fotoId: string }>) {
  const { id, fotoId } = await params;
  const foto = await buscarFotoExtra(Number(fotoId));
  return foto && foto.colaboradorId === Number(id) ? { foto, fotoId: Number(fotoId) } : null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; fotoId: string }> }) {
  if (!(await exigirRh())) return Response.json({ erro: "Sem permissão." }, { status: 403 });
  const achada = await carregar(params);
  if (!achada) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(achada.foto.dados), {
    headers: { "Content-Type": achada.foto.tipo, "Cache-Control": "private, max-age=86400" },
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; fotoId: string }> }) {
  if (!(await exigirRh())) return Response.json({ erro: "Sem permissão." }, { status: 403 });
  const achada = await carregar(params);
  if (!achada) return Response.json({ erro: "Foto não encontrada." }, { status: 404 });
  await excluirFotoExtra(achada.fotoId);
  return Response.json({ ok: true });
}
