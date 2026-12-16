import { describe, expect, it } from "vitest";
import { reaisPorExtenso } from "../extenso";

describe("reaisPorExtenso", () => {
  it.each([
    [3400, "três mil e quatrocentos reais"],
    [1, "um real"],
    [100, "cem reais"],
    [2500.5, "dois mil e quinhentos reais e cinquenta centavos"],
    [4321, "quatro mil, trezentos e vinte e um reais"],
    [12000, "doze mil reais"],
    [1500000, "um milhão e quinhentos mil reais"],
  ])("%s", (v, esperado) => expect(reaisPorExtenso(v)).toBe(esperado));
});
