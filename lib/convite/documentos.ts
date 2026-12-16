/**
 * Documentos pessoais que o colaborador/candidato anexa pelo link de
 * auto-cadastro. Sem "server-only" de propósito: o mesmo catálogo serve a
 * tela pública (lista + clipe) e a validação nas rotas.
 *
 * Nenhum item é obrigatório — o que faltar só aparece em vermelho.
 */
import { abreviarNome } from "@/lib/format";

export type FormatoAceito = "pdf" | "foto";

export interface DocumentoConvite {
  chave: string;
  nome: string;
  /** Regra/observação mostrada embaixo do nome (a "pegadinha" de cada item). */
  dica?: string;
  /** "foto" = JPG/PNG (foto 3x4); padrão = só PDF. */
  formato?: FormatoAceito;
}

export const DOCUMENTOS_PESSOAIS: DocumentoConvite[] = [
  { chave: "curriculo", nome: "Currículo Profissional Atualizado" },
  { chave: "foto_3x4", nome: "1 foto modelo 3x4 — digital", dica: "Foto digital em JPG ou PNG, de frente e com fundo claro.", formato: "foto" },
  {
    chave: "foto_descontraida",
    nome: "1 foto descontraída — modelo WhatsApp ou Instagram",
    dica: "Foto sua, sorrindo e de rosto bem visível, como a de perfil do WhatsApp ou Instagram. Em JPG ou PNG.",
    formato: "foto",
  },
  { chave: "declaracao_escola", nome: "Declaração da escola dos filhos de 7 a 14 anos", dica: "Precisa estar com a data atual (do ano vigente)." },
  { chave: "conta_bancaria", nome: "Conta salário (Itaú)", dica: "Comprovante da conta salário no Itaú (cartão ou extrato com agência e conta)." },
  { chave: "carta_recomendacao", nome: "Carta de recomendação do último emprego" },
  { chave: "ctps", nome: "Cópia da CTPS — 1ª folha frente e verso", dica: "Anexe frente e verso em um único PDF." },
  { chave: "identidade", nome: "Identidade", dica: "Frente e verso em um único PDF." },
  { chave: "cpf", nome: "CPF" },
  { chave: "habilitacao", nome: "Habilitação", dica: "Confira se está dentro da validade." },
  { chave: "titulo_eleitor", nome: "Título de eleitor" },
  { chave: "reservista", nome: "Reservista (para homens)" },
  { chave: "pis", nome: "Cartão do PIS ou nº" },
  {
    chave: "comprovante_residencia",
    nome: "Comprovante de residência",
    dica: "Se não estiver no nome do candidato, dos pais ou do cônjuge, anexe também a declaração de residência.",
  },
  { chave: "escolaridade", nome: "Comprovante de escolaridade" },
  { chave: "certidao_casamento", nome: "Certidão de casamento ou doc. união estável" },
  { chave: "cpf_conjuge", nome: "CPF do cônjuge ou companheiro(a)" },
  { chave: "certidao_filhos", nome: "Certidão de nascimento dos filhos", dica: "Um arquivo por filho (ou todos juntos em um PDF)." },
  { chave: "cpf_filhos", nome: "CPF dos filhos" },
  { chave: "vacina_filhos", nome: "Cartão de vacina — filhos menores de 7 anos" },
  { chave: "laudo_pcd", nome: "Laudo Médico Caracterizador para PCD" },
  { chave: "certificados", nome: "Certificados de Cursos (conforme função)" },
  { chave: "termo_estagio", nome: "Termo de Compromisso de Estágio", dica: "Somente para estagiários." },
];

/** Bloco "Estrangeiro" — itens de anexo; os campos (data, sim/não, visto) ficam em ESTRANGEIRO_CAMPOS. */
export const DOCUMENTOS_ESTRANGEIRO: DocumentoConvite[] = [
  { chave: "est_data_chegada", nome: "Documento de data de chegada ao Brasil" },
  { chave: "est_rne", nome: "Carteira RNE" },
];

/** Carta proposta assinada no Gov.br — 1º item da etapa de documentos nos convites com carta. */
export const DOCUMENTO_CARTA: DocumentoConvite = {
  chave: "carta_proposta_assinada",
  nome: "Carta proposta assinada (Gov.br)",
  dica: "O mesmo PDF que você baixou na etapa 1, já assinado pelo Gov.br.",
};

/** Documentos de quem é contratado como PJ — chaves próprias, para não se misturarem com os da lista CLT. */
export const DOCUMENTOS_PJ: DocumentoConvite[] = [
  { chave: "pj_rg", nome: "RG", dica: "Frente e verso em um único PDF." },
  { chave: "pj_cpf", nome: "CPF" },
  { chave: "pj_cnpj", nome: "Cartão CNPJ" },
  { chave: "pj_comprovante_residencia", nome: "Comprovante de residência" },
  {
    chave: "pj_foto_descontraida",
    nome: "1 foto descontraída — modelo WhatsApp ou Instagram",
    dica: "Foto sua, sorrindo e de rosto bem visível, como a de perfil do WhatsApp ou Instagram. Em JPG ou PNG.",
    formato: "foto",
  },
];

export type TipoContratacao = "CLT" | "PJ";

export const TODOS_DOCUMENTOS: DocumentoConvite[] = [DOCUMENTO_CARTA, ...DOCUMENTOS_PESSOAIS, ...DOCUMENTOS_ESTRANGEIRO, ...DOCUMENTOS_PJ];

export function buscarDocumentoConvite(chave: string): DocumentoConvite | undefined {
  return TODOS_DOCUMENTOS.find((d) => d.chave === chave);
}

export const VISTOS = ["Temporário", "Permanente", "Turista"] as const;

export interface DadosEstrangeiro {
  dataNaturalizacao: string | null;
  casadoComBrasileiro: boolean | null;
  filhoComBrasileiro: boolean | null;
  visto: (typeof VISTOS)[number] | null;
}

export const REGRAS_ANEXO = {
  tamanhoMaxBytes: 10 * 1024 * 1024,
  maxArquivosPorItem: 5,
  maxArquivosTotal: 60,
} as const;

export const TIPOS_MIME: Record<FormatoAceito, string[]> = {
  pdf: ["application/pdf"],
  foto: ["image/jpeg", "image/png"],
};

export const ACCEPT_HTML: Record<FormatoAceito, string> = {
  pdf: "application/pdf,.pdf",
  foto: "image/jpeg,image/png,.jpg,.jpeg,.png",
};

/**
 * Nome exibido de um anexo do auto-cadastro: "Nome abreviado - Nome do documento.ext" — o campo onde a pessoa
 * anexou, nunca o nome do arquivo que ela enviou. `indice` (1, 2, 3...) numera arquivos do mesmo documento.
 */
export function nomeDocumentoAutocadastro(colaboradorNome: string, tipo: string, nomeArmazenado: string, indice: number): string {
  const item = buscarDocumentoConvite(tipo);
  if (!item) return nomeArmazenado;
  const ponto = nomeArmazenado.lastIndexOf(".");
  const extensao = ponto > nomeArmazenado.length - 6 && ponto > 0 ? nomeArmazenado.slice(ponto).toLowerCase() : "";
  const sufixo = indice > 1 ? ` (${indice})` : "";
  return `${abreviarNome(colaboradorNome)} - ${item.nome}${sufixo}${extensao}`.trim();
}
