"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Colaborador } from "@/lib/db/colaboradores";
import { FilterChip } from "@/components/shared/FilterChip";
import { Drawer } from "@/components/shared/Drawer";
import { BotaoPrimario } from "@/components/shared/PageHeader";
import { ColaboradorForm } from "./ColaboradorForm";
import { ColaboradorDetalheLeitura } from "./ColaboradorDetalheLeitura";
import { ColaboradoresTable } from "./ColaboradoresTable";
import { ImportarColaboradoresPanel } from "./ImportarColaboradoresPanel";
import { OrganogramaTab } from "./OrganogramaTab";
import { FotosGaleria } from "./FotosGaleria";
import { FotoPerfil } from "./FotoPerfil";
import { siglaSetor } from "@/lib/setores";

/** Valor sentinela de `filtroPrincipal` para o filtro "Desl" — não é um nome de departamento real. */
const DESLIGADOS = "__DESLIGADOS__";

export function ColaboradoresPageClient() {
  const searchParams = useSearchParams();
  const aba = searchParams.get("aba") === "organograma" ? "organograma" : "quadro";
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroPrincipal, setFiltroPrincipal] = useState("");
  const [drawer, setDrawer] = useState<"fechado" | "novo" | Colaborador>("fechado");
  const [importarAberto, setImportarAberto] = useState(false);
  const [modoFotos, setModoFotos] = useState(false);
  const [setoresExtras, setSetoresExtras] = useState<string[]>([]);
  useEffect(() => {
    void fetch("/api/setores")
      .then((r) => r.json())
      .then((d: { extras?: string[] }) => setSetoresExtras(d.extras ?? []))
      .catch(() => {});
  }, []);

  async function adicionarSetor() {
    const nome = window.prompt("Nome do novo setor:")?.trim();
    if (!nome) return;
    const resp = await fetch("/api/setores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    const dados = (await resp.json().catch(() => ({}))) as { nome?: string; erro?: string };
    if (!resp.ok) {
      window.alert(dados.erro ?? "Não foi possível adicionar o setor.");
      return;
    }
    setSetoresExtras((atual) => [...atual, dados.nome ?? nome]);
    // Já abre o cadastro de colaborador: o setor só aparece nos filtros quando alguém é cadastrado nele.
    setDrawer("novo");
  }
  // Gestor só visualiza a própria equipe (dados profissionais, sem os
  // pessoais — LGPD); quem cadastra, edita e importa/exporta é sempre o RH.
  const [tipoSessao, setTipoSessao] = useState<"administrador" | "gestor" | null>(null);
  const [editorRh, setEditorRh] = useState(false);
  const somenteLeitura = tipoSessao === "gestor" && !editorRh;

  useEffect(() => {
    fetch("/api/auth/sessao")
      .then((r) => r.json())
      .then((d) => {
        setTipoSessao(d.tipo ?? null);
        setEditorRh(d.editorColaboradores === true);
      })
      .catch(() => setTipoSessao(null));
  }, []);

  const verDesligados = filtroPrincipal === DESLIGADOS;

  async function recarregar() {
    try {
      // A própria API já restringe a "minha equipe" e some com os dados
      // pessoais quando quem chama é gestor (ver escopoColaboradoresDoGestor
      // e paraColaboradorProfissional) — nenhum parâmetro extra necessário.
      const res = await fetch("/api/colaboradores");
      const data = await res.json();
      setColaboradores(data.colaboradores ?? []);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void recarregar();
  }, []);

  const ativos = useMemo(() => colaboradores.filter((c) => c.status !== "desligado"), [colaboradores]);
  const desligados = useMemo(() => colaboradores.filter((c) => c.status === "desligado"), [colaboradores]);

  const setores = useMemo(
    () =>
      Array.from(new Set([...ativos.map((c) => c.departamento), ...setoresExtras].filter((d): d is string => Boolean(d)))).sort(),
    [ativos, setoresExtras],
  );

  const filtrados = useMemo(() => {
    const buscaNorm = busca.trim().toLowerCase();
    const base = verDesligados ? desligados : ativos;
    return base.filter((c) => {
      const bateBusca = !buscaNorm || c.nome.toLowerCase().includes(buscaNorm);
      const bateSetor = verDesligados || !filtroPrincipal || c.departamento === filtroPrincipal;
      return bateBusca && bateSetor;
    });
  }, [ativos, desligados, busca, filtroPrincipal, verDesligados]);

  const vinculos = Array.from(new Set(ativos.map((c) => c.vinculo).filter(Boolean)));

  return (
    <div className="space-y-3">
      {carregando ? (
        <p className="text-sm text-foreground-muted">Carregando...</p>
      ) : aba === "organograma" ? (
        <>
          <CabecalhoQuadro
            titulo="Organograma"
            subtitulo={`${ativos.length} colaborador(es)${vinculos.length ? ` · ${vinculos.join(", ")}` : ""}`}
            onAdicionar={() => setDrawer("novo")}
            importarAberto={importarAberto}
            onImportar={() => setImportarAberto((v) => !v)}
            onFecharImportar={() => setImportarAberto(false)}
            somenteLeitura={somenteLeitura}
          >
            <ImportarColaboradoresPanel
              onImportado={() => {
                setImportarAberto(false);
                void recarregar();
              }}
            />
          </CabecalhoQuadro>
          <OrganogramaTab colaboradores={ativos} />
        </>
      ) : (
        <>
          <CabecalhoQuadro
            titulo="Quadro de colaboradores"
            subtitulo={`${ativos.length} colaborador(es)${vinculos.length ? ` · ${vinculos.join(", ")}` : ""}`}
            onAdicionar={() => setDrawer("novo")}
            importarAberto={importarAberto}
            onImportar={() => setImportarAberto((v) => !v)}
            onFecharImportar={() => setImportarAberto(false)}
            somenteLeitura={somenteLeitura}
          >
            <ImportarColaboradoresPanel
              onImportado={() => {
                setImportarAberto(false);
                void recarregar();
              }}
            />
          </CabecalhoQuadro>

          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome"
              className="w-40 rounded border border-hairline bg-background px-2 py-1 text-[11px] text-foreground dark:border-brand-neutral/30"
            />
            {setores.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <FilterChip ativo={!verDesligados && !filtroPrincipal} onClick={() => setFiltroPrincipal("")}>
                  Todos
                </FilterChip>
                {setores.map((s) => (
                  <FilterChip
                    key={s}
                    ativo={!verDesligados && filtroPrincipal === s}
                    onClick={() => setFiltroPrincipal(s)}
                    title={s}
                  >
                    {siglaSetor(s)}
                  </FilterChip>
                ))}
                <button
                  type="button"
                  onClick={() => setFiltroPrincipal(verDesligados ? "" : DESLIGADOS)}
                  title="Mostrar apenas colaboradores desligados"
                  className={
                    verDesligados
                      ? "rounded-full border border-status-danger bg-status-danger-bg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-status-danger"
                      : "rounded-full border border-hairline bg-background px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-status-danger transition-colors hover:bg-status-danger-bg"
                  }
                >
                  Desl
                </button>
                {!somenteLeitura && (
                  <button
                    type="button"
                    onClick={() => void adicionarSetor()}
                    title="Adicionar novo setor"
                    aria-label="Adicionar novo setor"
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-background text-[14px] leading-none font-semibold text-brand-primary transition-colors hover:bg-brand-primary-100"
                  >
                    +
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModoFotos((v) => !v)}
                  title="Fotos dos colaboradores"
                  aria-label="Fotos dos colaboradores"
                  aria-pressed={modoFotos}
                  className={
                    modoFotos
                      ? "flex h-6 w-6 items-center justify-center rounded-full border border-brand-primary/50 bg-brand-primary-100 text-brand-primary-800"
                      : "flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-background text-brand-primary transition-colors hover:bg-brand-primary-100"
                  }
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
                    <path
                      fillRule="evenodd"
                      d="M1 6a2 2 0 0 1 2-2h1.5l.7-1.05A1 1 0 0 1 6.03 2.5h7.94a1 1 0 0 1 .83.45L15.5 4H17a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6Zm9 8.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {modoFotos ? (
            <FotosGaleria colaboradores={filtrados} somenteLeitura={somenteLeitura} />
          ) : (
            <div className="rounded-md border border-hairline bg-background shadow-card">
              {/* Na visão de desligados o que interessa é outro conjunto de colunas:
                  a data de saída e o valor da rescisão, no lugar do aniversário. */}
              <ColaboradoresTable
                colaboradores={filtrados}
                onEditar={setDrawer}
                desligados={verDesligados}
                somenteLeitura={somenteLeitura}
              />
            </div>
          )}
        </>
      )}

      <Drawer
        aberto={drawer !== "fechado"}
        onFechar={() => setDrawer("fechado")}
        icone={
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
            <path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 7c0-2.76 2.24-5 5-5s5 2.24 5 5v1H2v-1Zm13-4h1.5v-2H15v-1.5h-1.5V10H12v1.5h-1.5v2H12V15h1.5v-2H15Z" />
          </svg>
        }
        avatar={
          drawer !== "fechado" && drawer !== "novo" ? (
            <FotoPerfil key={drawer.id} colaboradorId={drawer.id} nome={drawer.nome} somenteLeitura={somenteLeitura} />
          ) : undefined
        }
        titulo={
          drawer !== "fechado" && drawer !== "novo"
            ? somenteLeitura
              ? "Dados do colaborador"
              : "Editar colaborador"
            : "Adicionar colaborador"
        }
        subtitulo={
          drawer !== "fechado" && drawer !== "novo" ? `${drawer.nome} · ${drawer.cargo ?? "—"}` : undefined
        }
      >
        {drawer !== "fechado" &&
          (somenteLeitura && drawer !== "novo" ? (
            <ColaboradorDetalheLeitura colaborador={drawer} />
          ) : (
            <ColaboradorForm
              colaboradores={colaboradores}
              colaboradorEditando={drawer === "novo" ? undefined : drawer}
              onCancelar={() => setDrawer("fechado")}
              onSalvo={() => {
                setDrawer("fechado");
                void recarregar();
              }}
            />
          ))}
      </Drawer>
    </div>
  );
}

function CabecalhoQuadro({
  titulo,
  subtitulo,
  onAdicionar,
  importarAberto,
  onImportar,
  onFecharImportar,
  somenteLeitura,
  children,
}: {
  titulo: string;
  subtitulo: string;
  onAdicionar: () => void;
  importarAberto: boolean;
  onImportar: () => void;
  onFecharImportar: () => void;
  /** Gestor: só visualiza — cadastrar, editar e importar/exportar (que carrega dado pessoal) é exclusivo do RH. */
  somenteLeitura: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-background px-4 py-3 shadow-card">
      <div>
        <p className="text-[10px] font-semibold tracking-[0.1em] text-brand-primary-800 uppercase">Colaboradores</p>
        <h1 className="text-[15px] font-semibold text-foreground">{titulo}</h1>
        <p className="text-[11.5px] font-light text-foreground-muted">{subtitulo}</p>
      </div>
      {!somenteLeitura && (
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={onImportar}
              className="rounded border border-hairline px-3 py-2 text-[12.5px] font-medium text-foreground-muted transition-colors hover:bg-surface-page dark:border-brand-neutral/30"
            >
              Importar/Exportar
            </button>
            {importarAberto && (
              <>
                <div className="fixed inset-0 z-20" onClick={onFecharImportar} />
                <div className="absolute top-full right-0 z-30 mt-1.5 w-[420px] rounded-md border border-hairline bg-background p-3 shadow-drawer">
                  {children}
                </div>
              </>
            )}
          </div>
          <BotaoPrimario onClick={onAdicionar} className="px-3 py-2 text-[12.5px]">
            <span aria-hidden>+</span> Adicionar colaborador
          </BotaoPrimario>
        </div>
      )}
    </div>
  );
}
