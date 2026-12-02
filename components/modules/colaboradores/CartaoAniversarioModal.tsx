"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/shared/Modal";
import { baixarCartao, gerarCartaoAniversario, type FormatoCartao, type ItemCartao } from "./cartaoAniversario";

const FORMATOS: { valor: FormatoCartao; rotulo: string }[] = [
  { valor: "pdf", rotulo: "PDF" },
  { valor: "jpg", rotulo: "JPG" },
  { valor: "png", rotulo: "PNG" },
];

/** Cartão de parabéns dos aniversariantes do mês, em janela suspensa, com download em PDF, JPG ou PNG. */
export function CartaoAniversarioModal({ mes, itens, onFechar }: { mes: string; itens: ItemCartao[]; onFechar: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [menu, setMenu] = useState(false);
  const [baixando, setBaixando] = useState(false);

  useEffect(() => {
    let vivo = true;
    gerarCartaoAniversario(mes, itens)
      .then((c) => {
        if (!vivo) return;
        canvasRef.current = c;
        setPrevia(c.toDataURL("image/jpeg", 0.92));
      })
      .catch(() => {
        if (vivo) setErro("Não foi possível gerar o cartão.");
      });
    return () => {
      vivo = false;
    };
  }, [mes, itens]);

  async function baixar(formato: FormatoCartao) {
    if (!canvasRef.current) return;
    setMenu(false);
    setBaixando(true);
    try {
      await baixarCartao(canvasRef.current, formato, `aniversariantes-${mes.toLowerCase()}`);
    } catch {
      setErro("Não foi possível baixar o cartão.");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <Modal
      aberto
      onFechar={onFechar}
      eyebrow="Aniversariantes"
      titulo={`Cartão de ${mes}`}
      subtitulo={`${itens.length} aniversariante(s)`}
      largura="60rem"
      rodape={
        <div className="relative ml-auto">
          <button
            type="button"
            onClick={() => setMenu((v) => !v)}
            disabled={!previa || baixando}
            aria-haspopup="menu"
            aria-expanded={menu}
            className="flex items-center gap-1.5 rounded bg-brand-primary px-3 py-1.5 text-[12.5px] font-medium text-brand-white transition-colors hover:bg-brand-primary-hover disabled:opacity-50"
          >
            {baixando ? "Baixando..." : "Baixar"} <span aria-hidden>▾</span>
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <ul role="menu" className="absolute right-0 bottom-full z-20 mb-1 w-28 overflow-hidden rounded-md border border-hairline bg-background shadow-drawer">
                {FORMATOS.map((f) => (
                  <li key={f.valor}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void baixar(f.valor)}
                      className="w-full px-3 py-2 text-left text-[12.5px] text-foreground transition-colors hover:bg-brand-primary-050"
                    >
                      {f.rotulo}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      }
    >
      {erro ? (
        <p className="text-[12.5px] text-status-danger">{erro}</p>
      ) : !previa ? (
        <p className="py-10 text-center text-[12.5px] text-foreground-muted">Gerando o cartão...</p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previa} alt={`Cartão de aniversariantes de ${mes}`} className="mx-auto w-full rounded-md border border-hairline" />
      )}
    </Modal>
  );
}
