import { describe, expect, it } from "vitest";
import { rotuloSetor, siglaSetor } from "../setores";

describe("setor com sigla embutida", () => {
  it("mostra só a sigla na seleção e nos filtros", () => {
    expect(rotuloSetor("P&D, Pesquisa e Desenvolvimento")).toBe("P&D");
    expect(siglaSetor("P&D - Pesquisa e Desenvolvimento")).toBe("P&D");
  });
  it("não mexe em setores sem sigla", () => {
    expect(rotuloSetor("Pesquisa e Desenvolvimento")).toBe("Pesquisa e Desenvolvimento");
    expect(rotuloSetor("Pós - venda")).toBe("Pós - venda");
    expect(siglaSetor("Recursos Humanos")).toBe("RH");
  });
});
