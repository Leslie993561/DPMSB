import { redirect } from "next/navigation";
import { obterSessaoAtual } from "@/lib/auth/sessao";
import { acessaSst } from "@/lib/auth/perfil";
import { CATALOGO_EXAMES_OCUPACIONAIS } from "@/lib/sst/domain";
import { escopoColaboradoresDoGestor } from "@/lib/acesso/equipeGestor";
import { listarColaboradoresParaExames, obterCargosOcupacionais, obterCustosExames, obterMatrizExames } from "@/lib/sst/exames";
import { PageHeader } from "@/components/shared/PageHeader";
import { AcoesCabecalhoExames } from "@/components/modules/sst/AcoesCabecalhoExames";
import { ExamesPageClient, type AbaExames } from "@/components/modules/sst/ExamesPageClient";

export const metadata = { title: "Exames Ocupacionais — Portal Recursos Humanos" };

const ABAS_VALIDAS: AbaExames[] = ["colaboradores", "matriz", "ocupacional", "custos", "documentos"];

export default async function SstExamesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // proxy.ts já bloqueia /sst/* pra quem não é administrador; checagem extra
  // aqui só por segurança (mesmo padrão da Gestão de EPI).
  const sessao = await obterSessaoAtual();
  if (!acessaSst(sessao)) {
    redirect("/sem-acesso");
  }

  const abaParam = (await searchParams).aba;
  const aba: AbaExames = ABAS_VALIDAS.includes(abaParam as AbaExames) ? (abaParam as AbaExames) : "colaboradores";

  // Gestor comum só enxerga a própria equipe; admin/RH-editor (null) veem tudo.
  const escopo = await escopoColaboradoresDoGestor();
  const [colaboradores, matrizExames, setoresOcupacionais, custos] = await Promise.all([
    listarColaboradoresParaExames(escopo),
    obterMatrizExames(),
    obterCargosOcupacionais(),
    obterCustosExames(escopo),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="SST" titulo="Exames Ocupacionais" subtitulo="Colaboradores, matriz por função, matriz ocupacional e custos" acao={<AcoesCabecalhoExames />} />
      <ExamesPageClient
        aba={aba}
        colaboradores={colaboradores}
        matrizExames={matrizExames}
        setoresOcupacionais={setoresOcupacionais}
        catalogoExames={CATALOGO_EXAMES_OCUPACIONAIS.map((c) => ({ nome: c.nome, periodicidade: c.periodicidade }))}
        custos={custos}
      />
    </div>
  );
}
