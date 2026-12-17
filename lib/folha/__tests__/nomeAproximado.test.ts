import { describe, expect, it } from "vitest";
import { nomeMaisParecido } from "../nomeAproximado";

const cadastro = [
  { nome: "Alice Coutinho da Cruz" },
  { nome: "Edilcélia Souza de Jesus" },
  { nome: "Yasmin Batista Santos" },
  { nome: "Victor Antunes Silva Barbosa" },
  { nome: "Janete Carvalho de Jesus" },
  { nome: "Taisa Trindade da Cruz" },
  { nome: "Silvana Trindade Pires dos Santos" },
];

describe("nomeMaisParecido", () => {
  it.each([
    ["ALICE SOUTINHO DA CRUZ", "Alice Coutinho da Cruz"],
    ["EDR CELIA SOUZA DE JESUS", "Edilcélia Souza de Jesus"],
    ["YASH BATISTA SANTOS", "Yasmin Batista Santos"],
    ["VICTOR ANTUR ES SILVA BARBOSA", "Victor Antunes Silva Barbosa"],
    ["JANETE GARVALHO DE JESUS", "Janete Carvalho de Jesus"],
    ["TAISA TRINDADE DA GRUZ", "Taisa Trindade da Cruz"],
    ["SITYANA TRINDADE PIRES DOS SANTOS", "Silvana Trindade Pires dos Santos"],
  ])("%s → %s", (lido, esperado) => {
    expect(nomeMaisParecido(lido, cadastro)?.nome).toBe(esperado);
  });

  it("não chuta quando nada se parece", () => {
    expect(nomeMaisParecido("FULANO DE TAL QUALQUER", cadastro)).toBeNull();
  });
});
