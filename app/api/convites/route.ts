import { z } from "zod";
import { buscarColaborador } from "@/lib/db/colaboradores";
import { criarConvite } from "@/lib/db/convites";
import { obterSessaoAtual } from "@/lib/auth/sessao";

export const runtime = "nodejs";

const schema = z.object({
  // Ausente/null = pré-cadastro: ainda não existe colaborador, a própria pessoa cria o registro ao preencher o link.
  colaboradorId: z.number().int().positive().nullable().optional(),
  // Opcional quando já existe colaborador: usa o e-mail pessoal ou profissional que está no cadastro.
  email: z.string().email("Informe um e-mail válido.").optional(),
  // Dados da carta proposta: obrigatórios no link de colaborador novo (ver refine abaixo).
  carta: z
    .object({
      nomeCandidato: z.string().trim().optional(),
      cargo: z.string().trim().min(1, "Informe o cargo."),
      setor: z.string().trim().min(1, "Informe o setor."),
      localBase: z.string().trim().min(1, "Informe o local base de atuação."),
      dataAdmissao: z.iso.date("Informe a data de admissão."),
      salarioMensal: z.number().positive("Informe o salário fixo mensal."),
    })
    .optional(),
});

/** Só o administrador manda convite — quem decide quem entra é sempre uma pessoa, não um gestor de equipe. */
export async function POST(request: Request) {
  const sessao = await obterSessaoAtual();
  if (!sessao || sessao.tipo !== "administrador") {
    return Response.json({ erro: "Só o administrador pode enviar link de cadastro." }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }

  if (parsed.data.colaboradorId == null && !parsed.data.carta) {
    return Response.json({ erro: "Preencha os dados da carta proposta (cargo, setor, local, admissão e salário)." }, { status: 400 });
  }

  let colaboradorId: number | null = null;
  let emailCadastro: string | null = null;
  if (parsed.data.colaboradorId != null) {
    const colaborador = await buscarColaborador(parsed.data.colaboradorId);
    if (!colaborador) {
      return Response.json({ erro: "Colaborador não encontrado." }, { status: 404 });
    }
    colaboradorId = colaborador.id;
    emailCadastro = colaborador.emailPessoal || colaborador.email || null;
  }

  const emailConvite = parsed.data.email ?? emailCadastro;
  if (!emailConvite) {
    return Response.json({ erro: "Informe o e-mail da pessoa." }, { status: 400 });
  }

  const convite = await criarConvite(
    colaboradorId,
    emailConvite,
    parsed.data.carta && {
      ...parsed.data.carta,
      nomeCandidato: parsed.data.carta.nomeCandidato || null,
    },
  );
  const url = new URL(request.url);
  const link = `${url.protocol}//${url.host}/convite/${convite.token}`;

  return Response.json({ link, token: convite.token, expiraEm: convite.expiraEm }, { status: 201 });
}
