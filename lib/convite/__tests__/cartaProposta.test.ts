import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { gerarCartaProposta } from "../cartaProposta";
import type { ConviteCadastro } from "@/lib/db/convites";

const convite: ConviteCadastro = {
  id: 1, colaboradorId: null, email: "x@y.com", token: "t", criadoEm: "2026-12-16T10:00:00.000Z",
  expiraEm: "2026-12-19T10:00:00.000Z", abertoEm: null, usadoEm: null, dadosEnviadosEm: null,
  nomeCandidato: "João Ávila", cargo: "Analista de RH", setor: "Pessoas", localBase: "Lauro de Freitas",
  dataAdmissao: "2027-01-04", salarioMensal: 3500, cartaBaixadaEm: null,
};

describe("gerarCartaProposta", () => {
  it("gera um PDF de uma página com os dados do convite", async () => {
    const bytes = await gerarCartaProposta(convite);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});
