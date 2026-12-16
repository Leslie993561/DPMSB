"use client";

/** Faixa "Etapa X de 3" no topo do link: a pessoa sempre sabe onde está e o que vem depois. */
export function EtapasConvite({ atual, comCarta }: { atual: "carta" | "dados" | "documentos"; comCarta: boolean }) {
  const etapas = [
    ...(comCarta ? [{ chave: "carta", titulo: "Baixar a carta" }] : []),
    { chave: "dados", titulo: "Seus dados" },
    { chave: "documentos", titulo: "Documentos" },
  ];
  const indiceAtual = etapas.findIndex((e) => e.chave === atual);

  return (
    <ol className="mb-1 flex items-center gap-1.5" aria-label={`Etapa ${indiceAtual + 1} de ${etapas.length}`}>
      {etapas.map((e, i) => {
        const feita = i < indiceAtual;
        const ativa = i === indiceAtual;
        return (
          <li key={e.chave} className="flex flex-1 flex-col gap-1">
            <span
              className={`h-1.5 rounded-full ${feita || ativa ? "bg-brand-primary" : "bg-hairline"} ${ativa ? "" : feita ? "opacity-60" : ""}`}
            />
            <span
              className={`text-[10.5px] ${ativa ? "font-semibold text-brand-primary-800" : "text-foreground-muted"}`}
            >
              {feita ? "✓ " : `${i + 1}. `}
              {e.titulo}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export const CNPJ_EMPRESA = "06.167.295/0001-71";
