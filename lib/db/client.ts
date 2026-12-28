import "server-only";
import { Pool, type PoolClient } from "pg";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS colaboradores (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  data_admissao TEXT NOT NULL,
  salario_base REAL NOT NULL,
  dependentes INTEGER NOT NULL DEFAULT 0,
  cpf TEXT,
  email TEXT,
  cargo TEXT,
  departamento TEXT,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS periodos_aquisitivos (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  data_inicio TEXT NOT NULL,
  data_fim TEXT NOT NULL,
  dias_direito INTEGER NOT NULL DEFAULT 30,
  abono_utilizado INTEGER NOT NULL DEFAULT 0,
  dias_abono INTEGER NOT NULL DEFAULT 0,
  UNIQUE(colaborador_id, data_inicio)
);

CREATE TABLE IF NOT EXISTS lancamentos_ferias (
  id SERIAL PRIMARY KEY,
  periodo_aquisitivo_id INTEGER NOT NULL REFERENCES periodos_aquisitivos(id),
  origem TEXT NOT NULL CHECK (origem IN ('calculado','manual')),
  dias INTEGER NOT NULL,
  data_inicio_gozo TEXT,
  data_fim_gozo TEXT,
  abono INTEGER NOT NULL DEFAULT 0,
  dias_abono INTEGER NOT NULL DEFAULT 0,
  observacao TEXT,
  criado_por TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Links de entrada por e-mail (gestor confirma o acesso). Só o hash do token é guardado; uso único.
CREATE TABLE IF NOT EXISTS login_links (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expira_em TIMESTAMPTZ NOT NULL,
  usado_em TIMESTAMPTZ
);

-- Documentos mensais dos benefícios/contratos (Sólides, Flash, Porto Seguro, TotalPass).
-- "url" é o caminho do arquivo no bucket privado (lib/storage.ts).
CREATE TABLE IF NOT EXISTS beneficios_documentos (
  id SERIAL PRIMARY KEY,
  fornecedor TEXT NOT NULL,
  competencia TEXT NOT NULL,
  url TEXT NOT NULL,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Módulo DOC. DP: documentos mensais de cada aba (beneficios, programas, departamento-pessoal).
CREATE TABLE IF NOT EXISTS doc_dp_documentos (
  id SERIAL PRIMARY KEY,
  categoria TEXT NOT NULL,
  competencia TEXT NOT NULL,
  rotulo TEXT,
  url TEXT NOT NULL,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);
`;

/**
 * Colunas adicionadas depois da criação inicial das tabelas. `CREATE TABLE IF
 * NOT EXISTS` não altera tabelas já existentes — por isso migramos via
 * `ALTER TABLE ADD COLUMN`, verificando antes (via `information_schema`) se a
 * coluna já existe, para a migração poder rodar em toda inicialização sem
 * falhar num banco que já foi migrado.
 *
 * Os valores permitidos de `status` são validados na camada de aplicação
 * (lib/db/lancamentosFerias.ts, lib/db/periodosAquisitivos.ts), não via CHECK
 * — evita depender de detalhes de versão do banco para ALTER TABLE + CHECK.
 */
const MIGRACOES: { tabela: string; coluna: string; definicao: string }[] = [
  { tabela: "lancamentos_ferias", coluna: "status", definicao: "TEXT NOT NULL DEFAULT 'concluida'" },
  { tabela: "lancamentos_ferias", coluna: "data_inicio_prevista", definicao: "TEXT" },
  { tabela: "lancamentos_ferias", coluna: "data_retorno", definicao: "TEXT" },
  { tabela: "lancamentos_ferias", coluna: "data_baixa", definicao: "TEXT" },
  { tabela: "lancamentos_ferias", coluna: "observacao_baixa", definicao: "TEXT" },
  { tabela: "lancamentos_ferias", coluna: "anexo_nome", definicao: "TEXT" },
  // Datas do abono pecuniário. O relatório "Relação de Férias Calculadas" traz
  // o abono como um intervalo próprio, separado do intervalo de gozo — sem
  // estas colunas só a quantidade de dias caberia, e o histórico perderia
  // quando o abono foi pago.
  { tabela: "lancamentos_ferias", coluna: "abono_inicio", definicao: "TEXT" },
  { tabela: "lancamentos_ferias", coluna: "abono_fim", definicao: "TEXT" },
  // Adiantamento da 1ª parcela do 13º junto com as férias (pedido do colaborador).
  { tabela: "lancamentos_ferias", coluna: "adiantamento_13", definicao: "INTEGER NOT NULL DEFAULT 0" },
  // Base de cálculo do AVISO DE FÉRIAS, como o DP emitiu.
  //
  // A média de horas do Art. 142 §5º varia de aviso para aviso — o Iago tem
  // 49,44 num e 38,03 noutro, para o mesmo período aquisitivo — e o portal não
  // tem histórico de horas fundo o bastante para reproduzi-la. Guardar o que o
  // documento diz é a única forma de o portal responder o mesmo número que o
  // recibo que o colaborador assinou; recalcular por conta própria daria um
  // valor diferente do que foi pago.
  //
  // Vazio = nada informado, e aí o cálculo usa o cadastro de hoje.
  { tabela: "lancamentos_ferias", coluna: "media_horas", definicao: "REAL" },
  { tabela: "lancamentos_ferias", coluna: "media_valores", definicao: "REAL" },
  { tabela: "lancamentos_ferias", coluna: "outras_vantagens", definicao: "REAL" },
  { tabela: "lancamentos_ferias", coluna: "salario_base_aviso", definicao: "REAL" },
  { tabela: "periodos_aquisitivos", coluna: "status", definicao: "TEXT NOT NULL DEFAULT 'aberto'" },
  { tabela: "colaboradores", coluna: "gestor_id", definicao: "INTEGER REFERENCES colaboradores(id)" },
  { tabela: "colaboradores", coluna: "cidade", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "vinculo", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "alimentacao_valor", definicao: "REAL" },
  // Valor fixo do plano odontológico do colaborador — mesmo padrão de
  // alimentacao_valor: cadastro é a fonte, e o rateio de Benefícios só usa
  // outro valor quando uma planilha de extras importar algo diferente.
  { tabela: "colaboradores", coluna: "odontologico_valor", definicao: "REAL" },
  // Auxílio educação: mesmo padrão de alimentacao_valor/odontologico_valor —
  // valor fixo mensal cadastrado por pessoa, sem planilha de importação.
  { tabela: "colaboradores", coluna: "auxilio_educacao_valor", definicao: "REAL" },
  { tabela: "colaboradores", coluna: "data_nascimento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cbo", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "matricula", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia1_nome", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia1_parentesco", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia2_nome", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia2_parentesco", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia1_telefone", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "contato_emergencia2_telefone", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_cnpj", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_nome_empresarial", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_titulo", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_codigo_atividade", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_descricao_atividade", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pj_data_inscricao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "agencia", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "conta", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "tipo_transporte", definicao: "TEXT NOT NULL DEFAULT 'vt_diario'" },
  { tabela: "colaboradores", coluna: "valor_transporte_fixo", definicao: "REAL" },
  // Valor do VT por dia útil JÁ com ida e volta — é como o DP informa ("Valor
  // por dia útil"). Coluna separada de valor_transporte_fixo, que guarda o
  // mensal do vale mobilidade: uma só coluna para os dois significava
  // multiplicar o VM por dias úteis ou dobrar o VT sem ninguém perceber.
  { tabela: "colaboradores", coluna: "valor_transporte_dia", definicao: "REAL" },
  { tabela: "colaboradores", coluna: "lider_direto_nome", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "status", definicao: "TEXT NOT NULL DEFAULT 'ativo'" },
  { tabela: "colaboradores", coluna: "data_desligamento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "motivo_desligamento", definicao: "TEXT" },
  // Classificação do desligamento (dispensa, pedido de demissão...), escolhida ao desligar.
  { tabela: "colaboradores", coluna: "tipo_desligamento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "valor_rescisao", definicao: "REAL" },
  // Saldo de FGTS na rescisão, informado pelo DP. É valor de extrato do FGTS
  // Digital — com correção monetária e rendimentos — e não se calcula de fora:
  // o 8% × salário × meses que a rescisão usa como último recurso é estimativa
  // declarada, não o saldo real.
  { tabela: "colaboradores", coluna: "valor_fgts", definicao: "REAL" },
  // Centro de rateio no D365: "ADM" ou "PRO". Vazio significa não classificado,
  // e aí o portal volta a deduzir pelo departamento — que é palpite, não
  // classificação contábil.
  { tabela: "colaboradores", coluna: "rateio_d365", definicao: "TEXT" },
  // Variáveis informadas na planilha de rateio. Substituem o calculado (hoje o
  // presente de aniversário) em vez de somar: a importação de rateio é
  // idempotente por competência, e acumular faria reimportar o mesmo arquivo
  // dobrar o valor.
  { tabela: "beneficios_rateio_extras", coluna: "variaveis", definicao: "REAL" },
  // Dados pessoais
  { tabela: "colaboradores", coluna: "pis", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cidade_nascimento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "uf_nascimento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "nome_pai", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "nome_mae", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "telefone", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "sexo", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "email_pessoal", definicao: "TEXT" },
  // Dados profissionais
  { tabela: "colaboradores", coluna: "horario", definicao: "TEXT" },
  // Dados bancários
  { tabela: "colaboradores", coluna: "banco", definicao: "TEXT" },
  // Endereço
  { tabela: "colaboradores", coluna: "cep", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "estado", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "bairro", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "rua", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "numero", definicao: "TEXT" },
  // Cônjuge (1:1 — diferente de dependentes, que são vários e vivem em tabela própria)
  { tabela: "colaboradores", coluna: "conjuge_nome", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "conjuge_cpf", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "conjuge_nascimento", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "conjuge_sexo", definicao: "TEXT" },
  // Documentos pessoais e uniforme — mesmo bloco "Dados pessoais" do cadastro.
  { tabela: "colaboradores", coluna: "rg", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "rg_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cpf_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "pis_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "titulo_eleitor", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "titulo_eleitor_zona", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "titulo_eleitor_secao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "titulo_eleitor_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "ctps_numero", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "ctps_serie", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "ctps_uf", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "ctps_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cnh_categoria", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cnh_numero", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cnh_validade", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "cnh_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "reservista_serie", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "reservista_emissao", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "tamanho_camisa", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "tamanho_calca", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "tamanho_sapato", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "possui_veiculo_proprio", definicao: "TEXT" },
  // Deficiência (Sim/Não + tipo) e nacionalidade dos pais — mesmo bloco "Dados
  // pessoais". Escolaridade fica com o mesmo grupo por ser um dado cadastral
  // simples, sem tabela própria.
  { tabela: "colaboradores", coluna: "deficiente", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "deficiencia_tipo", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "nacionalidade_pai", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "nacionalidade_mae", definicao: "TEXT" },
  { tabela: "colaboradores", coluna: "escolaridade", definicao: "TEXT" },
  // Adicionais de salário. Percentuais e não valores: periculosidade incide
  // sobre o salário base (Art. 193 §1º) e insalubridade sobre o salário mínimo
  // (Art. 192) — guardar o valor calculado congelaria um número que muda com
  // dissídio e com o mínimo do ano.
  { tabela: "colaboradores", coluna: "periculosidade_percentual", definicao: "REAL" },
  { tabela: "colaboradores", coluna: "insalubridade_percentual", definicao: "REAL" },
  { tabela: "colaboradores", coluna: "adicional_fixo", definicao: "REAL" },
  { tabela: "colaboradores", coluna: "adicional_fixo_descricao", definicao: "TEXT" },
  // Fim do contrato por prazo determinado (vínculos JÁ e EST).
  { tabela: "colaboradores", coluna: "data_fim_contrato", definicao: "TEXT" },
  // Plano de saúde do mês: verba importada por planilha, como o odontológico.
  { tabela: "folha_extras", coluna: "plano_saude", definicao: "REAL" },
  // Hora extra e afins do Relatório detalhado. Vão em MIGRACOES e não no
  // CREATE TABLE porque folha_extras já existe em produção — o IF NOT EXISTS
  // não acrescenta coluna a uma tabela criada antes.
  { tabela: "folha_extras", coluna: "hora_extra_50", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "hora_extra_100", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "desconto_horas", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "hora_noturna", definicao: "REAL" },
  // As colunas acima guardavam VALOR; o DP lança HORAS ("08:01"). Estas
  // guardam a quantidade em horas decimais, e o valor passa a ser calculado
  // pelo salário — assim um reajuste corrige a folha inteira sozinho, em vez
  // de congelar reais que envelhecem.
  { tabela: "folha_extras", coluna: "horas_extra_50", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "horas_extra_100", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "horas_desconto", definicao: "REAL" },
  { tabela: "folha_extras", coluna: "horas_noturnas", definicao: "REAL" },
  // Verba separada de "solides": mesma plataforma, produto de saúde à parte.
  { tabela: "folha_extras", coluna: "solides_saude", definicao: "REAL" },
  // Plataforma nova do grupo "Plataformas" do Relatório detalhado.
  { tabela: "folha_extras", coluna: "total_pass", definicao: "REAL" },
  // Marca a primeira vez que o link de auto-cadastro foi aberto — a segunda
  // tentativa de abrir (recarregar, reenviar o link) já não é permitida.
  { tabela: "convites_cadastro", coluna: "aberto_em", definicao: "TEXT" },
  // Agrupa os itens de uma ação em blocos temáticos (ex.: "Brindes",
  // "Brinquedos") dentro do mesmo formulário — vazio/null é um único bloco
  // sem título, o comportamento de antes desta coluna existir.
  { tabela: "dho_evento_itens", coluna: "tema", definicao: "TEXT" },
];

/**
 * Tabelas novas dos módulos Breakdown de Folha e Benefícios. Seguem o mesmo
 * padrão de `SCHEMA` (CREATE TABLE IF NOT EXISTS) — não entram em `MIGRACOES`
 * porque não alteram tabela existente.
 */
const SCHEMA_EXTRA = `
CREATE TABLE IF NOT EXISTS folha_breakdown (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  competencia TEXT NOT NULL,
  salario_base REAL NOT NULL,
  inss REAL NOT NULL,
  irrf REAL NOT NULL,
  fgts REAL NOT NULL,
  provisao_decimo_terceiro REAL NOT NULL DEFAULT 0,
  vale_transporte REAL NOT NULL DEFAULT 0,
  vale_alimentacao REAL NOT NULL DEFAULT 0,
  outros_beneficios REAL NOT NULL DEFAULT 0,
  premiacao REAL NOT NULL DEFAULT 0,
  custo_total REAL NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(colaborador_id, competencia)
);

-- Competências fechadas que o RH reabriu para edição: o retrato gravado em
-- folha_breakdown continua valendo, só o bloqueio de escrita é levantado.
CREATE TABLE IF NOT EXISTS folha_competencias_reabertas (
  competencia TEXT PRIMARY KEY,
  reaberta_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS folha_extras (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  competencia TEXT NOT NULL,
  vm REAL,
  odontologico REAL,
  solides REAL,
  flash REAL,
  bonificacao REAL,
  premiacao REAL,
  outros_custos REAL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(colaborador_id, competencia)
);

CREATE TABLE IF NOT EXISTS beneficios_rateio_extras (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  competencia TEXT NOT NULL,
  vale_transporte REAL,
  vale_alimentacao REAL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(colaborador_id, competencia)
);

CREATE TABLE IF NOT EXISTS beneficios_variaveis (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  competencia TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria IN ('transporte','mobilidade','alimentacao')),
  valor REAL NOT NULL,
  motivo TEXT,
  arquivo TEXT,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Foto do colaborador (galeria do Quadro de Colaboradores, usada nos comunicados internos).
-- A foto é reduzida para um JPEG pequeno (~30KB) e guardada aqui mesmo, em "dados"
-- — não depende do Supabase Storage. "caminho" ficou só por compatibilidade. Uma foto por colaborador.
CREATE TABLE IF NOT EXISTS colaborador_fotos (
  colaborador_id INTEGER PRIMARY KEY REFERENCES colaboradores(id) ON DELETE CASCADE,
  caminho TEXT,
  dados BYTEA,
  tipo TEXT,
  atualizado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);
ALTER TABLE colaborador_fotos ALTER COLUMN caminho DROP NOT NULL;
ALTER TABLE colaborador_fotos ADD COLUMN IF NOT EXISTS dados BYTEA;
ALTER TABLE colaborador_fotos ADD COLUMN IF NOT EXISTS tipo TEXT;

-- Outras fotos do perfil (familiares, dependentes...): cada uma com o nome de
-- quem aparece e o grau de parentesco. Só o RH vê — é dado pessoal (LGPD).
CREATE TABLE IF NOT EXISTS colaborador_fotos_extras (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  parentesco TEXT NOT NULL,
  dados BYTEA NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'image/jpeg',
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Setores criados pelo RH no "+" do Quadro de Colaboradores (além da lista fixa de lib/setores.ts).
CREATE TABLE IF NOT EXISTS setores_extras (
  nome TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS movimentacoes_info (
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  movimento TEXT NOT NULL CHECK (movimento IN ('entrada','saida')),
  tipo TEXT,
  justificativa TEXT,
  PRIMARY KEY (colaborador_id, movimento)
);

CREATE TABLE IF NOT EXISTS beneficios_dias_uteis (
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  dias_uteis INTEGER NOT NULL,
  PRIMARY KEY (ano, mes)
);

-- Dias específicos em que a empresa não funciona (feriado local, ponto
-- facultativo, recesso) além do fim de semana — marcados no calendário do
-- Rateio. Só abatem o Vale-Transporte (quem não vai à empresa não desloca);
-- Mobilidade e Alimentação continuam pelo cálculo normal de dias úteis, por
-- pedido explícito do DP.
CREATE TABLE IF NOT EXISTS beneficios_feriados_empresa (
  data TEXT PRIMARY KEY
);

-- Totais REAIS de benefícios por mês, informados pelo DP.
--
-- O rateio calcula VT/VR pelo cadastro, colaborador a colaborador, e isso
-- serve para dividir custo por setor. Mas o valor que a empresa efetivamente
-- pagou no mês vem da operadora e não bate com a soma teórica: catraca não
-- usada, recarga proporcional, ajuste de crédito. Quando o DP informa o total
-- do mês, é ele que vale no Dashboard.
CREATE TABLE IF NOT EXISTS beneficios_totais_mes (
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  -- DOUBLE PRECISION, não REAL: float4 guarda ~7 dígitos significativos e
  -- devolvia R$ 40.926,25 como 40926.2. Total de benefício passa de R$ 40 mil,
  -- então o REAL usado no resto do schema perderia centavos exatamente aqui.
  vt DOUBLE PRECISION,
  vm DOUBLE PRECISION,
  vr DOUBLE PRECISION,
  PRIMARY KEY (ano, mes)
);

CREATE TABLE IF NOT EXISTS colaborador_dependentes (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  nome TEXT NOT NULL,
  cpf TEXT,
  sexo TEXT,
  data_nascimento TEXT,
  certidao_livro TEXT,
  certidao_folha TEXT,
  certidao_matricula TEXT,
  certidao_data_emissao TEXT,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Controle de acesso de gestores ao Portal Recursos Humanos (ícone "Gerenciar Acesso" no
-- perfil do administrador). Só quem está aqui pode ser considerado gestor
-- com acesso ao portal; o e-mail precisa bater com um colaborador que é
-- gestor de alguém (colaboradores.gestor_id apontando pra ele).
CREATE TABLE IF NOT EXISTS gestores_acesso (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER REFERENCES colaboradores(id),
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo')),
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Módulos/submódulos liberados por gestor. Presença da linha = liberado;
-- sem linha = bloqueado (todo módulo nasce bloqueado, de propósito).
CREATE TABLE IF NOT EXISTS gestor_permissoes (
  gestor_id INTEGER NOT NULL REFERENCES gestores_acesso(id) ON DELETE CASCADE,
  modulo TEXT NOT NULL,
  PRIMARY KEY (gestor_id, modulo)
);

-- Documentos anexados ao cadastro (RG, CNH, comprovante...). Arquivo mora no
-- Supabase Storage (bucket PRIVADO — nunca público); aqui só o caminho e o
-- nome original. "origem" separa a aba "Documentos DP" da aba "Documentos
-- SST" no cadastro do colaborador — são anexos manuais; a lista de
-- "Documentos SST" ainda mistura isto com as fichas de EPI/fardamento (essas
-- vêm de sst_fichas_epi, não desta tabela). Ver lib/storage.ts e
-- lib/db/colaboradorDocumentos.ts.
CREATE TABLE IF NOT EXISTS colaborador_documentos (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  url TEXT NOT NULL,
  enviado_por TEXT NOT NULL,
  origem TEXT NOT NULL DEFAULT 'dp' CHECK (origem IN ('dp', 'sst', 'desl')),
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);
ALTER TABLE colaborador_documentos ADD COLUMN IF NOT EXISTS origem TEXT NOT NULL DEFAULT 'dp';
ALTER TABLE colaborador_documentos DROP CONSTRAINT IF EXISTS colaborador_documentos_origem_check;
ALTER TABLE colaborador_documentos ADD CONSTRAINT colaborador_documentos_origem_check CHECK (origem IN ('dp', 'sst', 'desl'));

-- Link de auto-cadastro: o colaborador preenche os PRÓPRIOS dados pessoais
-- (endereço, banco, cônjuge, dependentes...) sem precisar de login no portal.
-- O token vale sozinho como credencial (como um link de redefinir senha) —
-- por isso expira (72h) e deixa de funcionar ao finalizar (usado_em).
-- colaborador_id é opcional: quando o RH ainda nem cadastrou a pessoa, o
-- convite nasce sem colaborador — a própria pessoa preenche tudo do zero
-- (inclusive o nome) e o cadastro é CRIADO ao submeter (ver
-- app/api/convites/token/[token]/route.ts).
CREATE TABLE IF NOT EXISTS convites_cadastro (
  id SERIAL PRIMARY KEY,
  colaborador_id INTEGER REFERENCES colaboradores(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  expira_em TEXT NOT NULL,
  -- Marcado assim que a página é aberta com sucesso pela primeira vez. Um
  -- segundo GET (recarregar, abrir o link de novo) já não é permitido.
  aberto_em TEXT,
  usado_em TEXT
);

-- Banco já existente pode ter colaborador_id NOT NULL da versão anterior —
-- idempotente (repetir num banco já sem a restrição não dá erro).
ALTER TABLE convites_cadastro ALTER COLUMN colaborador_id DROP NOT NULL;

-- Idem para ON DELETE CASCADE: sem isso, excluir um colaborador (a opção "só
-- para registro criado por engano") falhava com violação de FK sempre que
-- ele já tinha recebido QUALQUER link de auto-cadastro — inclusive o próprio
-- link de pré-cadastro que o criou. Convite é histórico do link, não do
-- vínculo empregatício: pode sumir junto do colaborador.
ALTER TABLE convites_cadastro DROP CONSTRAINT IF EXISTS convites_cadastro_colaborador_id_fkey;
ALTER TABLE convites_cadastro ADD CONSTRAINT convites_cadastro_colaborador_id_fkey
  FOREIGN KEY (colaborador_id) REFERENCES colaboradores(id) ON DELETE CASCADE;

-- Link de auto-cadastro agora vale 72h e tem duas etapas: dados pessoais
-- (grava na hora, o RH já vê) e documentos (anexos opcionais). "usado_em" só
-- é marcado ao finalizar os documentos; "dados_enviados_em" marca a 1ª etapa.
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS dados_enviados_em TEXT;

-- Carta proposta: o RH informa os dados ao gerar o link (colaborador novo); a pessoa
-- baixa a carta na 1ª etapa, assina no Gov.br e devolve na 3ª. "carta_baixada_em"
-- marca o fim da 1ª etapa. Convites antigos (cargo nulo) não têm etapa de carta.
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS nome_candidato TEXT;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS cargo TEXT;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS setor TEXT;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS local_base TEXT;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS data_admissao TEXT;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS salario_mensal REAL;
ALTER TABLE convites_cadastro ADD COLUMN IF NOT EXISTS carta_baixada_em TEXT;

-- "tipo" = chave do item do checklist de documentos pessoais (lib/convite/documentos.ts)
-- quando o anexo veio pelo link de auto-cadastro; null nos anexos feitos pelo RH.
ALTER TABLE colaborador_documentos ADD COLUMN IF NOT EXISTS tipo TEXT;

-- Bloco "Estrangeiro" do auto-cadastro (os anexos RNE/chegada vão em colaborador_documentos).
CREATE TABLE IF NOT EXISTS colaborador_estrangeiro (
  colaborador_id INTEGER PRIMARY KEY REFERENCES colaboradores(id) ON DELETE CASCADE,
  data_naturalizacao TEXT,
  casado_com_brasileiro BOOLEAN,
  filho_com_brasileiro BOOLEAN,
  visto TEXT,
  atualizado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Check list do processo admissional (lib/checklistAdmissional.ts): estado marcado/preenchido em JSON.
CREATE TABLE IF NOT EXISTS colaborador_checklist (
  colaborador_id INTEGER PRIMARY KEY REFERENCES colaboradores(id) ON DELETE CASCADE,
  dados TEXT NOT NULL DEFAULT '{}',
  atualizado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

-- Endomarketing (Portal DHO): calendário de ações/datas comemorativas e
-- controle de estoque/entrega dos kits (onboarding, reconhecimento).

CREATE TABLE IF NOT EXISTS dho_eventos_calendario (
  id SERIAL PRIMARY KEY,
  data TEXT NOT NULL,
  titulo TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);
-- Vira uma "ação" completa: data (início) + fim (pode passar de um dia),
-- objetivo, público-alvo e descrição — além do título curto que já existia.
ALTER TABLE dho_eventos_calendario ADD COLUMN IF NOT EXISTS data_fim TEXT;
ALTER TABLE dho_eventos_calendario ADD COLUMN IF NOT EXISTS objetivo TEXT NOT NULL DEFAULT '';
ALTER TABLE dho_eventos_calendario ADD COLUMN IF NOT EXISTS publico_alvo TEXT NOT NULL DEFAULT '';
ALTER TABLE dho_eventos_calendario ADD COLUMN IF NOT EXISTS descricao TEXT NOT NULL DEFAULT '';

-- Datas comemorativas/feriados marcados no Calendário — bem mais simples que
-- uma ação (só data + nome + categoria, sem custo nem público-alvo), pra não
-- obrigar o preenchimento do formulário inteiro só pra marcar um feriado.
CREATE TABLE IF NOT EXISTS dho_datas_comemorativas (
  id SERIAL PRIMARY KEY,
  data TEXT NOT NULL,
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'nacional'
);

-- Itens de custo de uma ação — o "Utilizado" da tabela de orçamento mensal é
-- a soma disso, agrupado pelo mês da data de início da ação.
CREATE TABLE IF NOT EXISTS dho_evento_itens (
  id SERIAL PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES dho_eventos_calendario(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  valor_unitario DOUBLE PRECISION NOT NULL DEFAULT 0
);

-- "Aprovado" por mês é digitado à mão (lápis na tela); "Utilizado" nunca fica
-- salvo aqui — vem sempre calculado dos itens das ações (dho_evento_itens).
CREATE TABLE IF NOT EXISTS dho_orcamento_mensal (
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  aprovado DOUBLE PRECISION NOT NULL DEFAULT 0,
  PRIMARY KEY (ano, mes)
);

-- Orçamento à parte para melhorias comuns à empresa (sem ação de endomarketing):
-- data, título, quantidade e valor total. Não entra no "Utilizado" mensal.
CREATE TABLE IF NOT EXISTS dho_melhorias_empresa (
  id SERIAL PRIMARY KEY,
  data TEXT NOT NULL,
  titulo TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  valor_total DOUBLE PRECISION NOT NULL DEFAULT 0
);
ALTER TABLE dho_melhorias_empresa ADD COLUMN IF NOT EXISTS implementado BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS dho_kits (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE
);
INSERT INTO dho_kits (nome) VALUES ('Kit Onboarding'), ('Kit MSB Reconhece') ON CONFLICT (nome) DO NOTHING;

-- Estoque e custo ficam por MATERIAL, não pelo kit inteiro: o kit é uma
-- entrega que pode mandar um item só ou todos (ver dho_kit_entregas), então o
-- estoque de verdade é o de cada item.
CREATE TABLE IF NOT EXISTS dho_kit_materiais (
  id SERIAL PRIMARY KEY,
  kit_id INTEGER NOT NULL REFERENCES dho_kits(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  valor DOUBLE PRECISION NOT NULL DEFAULT 0,
  quantidade_estoque INTEGER NOT NULL DEFAULT 0,
  UNIQUE (kit_id, nome)
);
INSERT INTO dho_kit_materiais (kit_id, nome)
  SELECT k.id, m.nome FROM dho_kits k, unnest(ARRAY['Mochila', 'Caderno', 'Garrafa', 'Caneta', 'Mousepad', 'Fone']) AS m(nome)
  WHERE k.nome = 'Kit Onboarding'
  ON CONFLICT (kit_id, nome) DO NOTHING;
INSERT INTO dho_kit_materiais (kit_id, nome)
  SELECT k.id, m.nome FROM dho_kits k, unnest(ARRAY['Garrafa', 'Chaveiro', 'Caneta', 'Caderno']) AS m(nome)
  WHERE k.nome = 'Kit MSB Reconhece'
  ON CONFLICT (kit_id, nome) DO NOTHING;

-- Histórico de entregas: um kit direcionado a um colaborador, com um ou mais
-- materiais escolhidos (ou todos) numa única data.
CREATE TABLE IF NOT EXISTS dho_kit_entregas (
  id SERIAL PRIMARY KEY,
  kit_id INTEGER NOT NULL REFERENCES dho_kits(id) ON DELETE CASCADE,
  colaborador_id INTEGER NOT NULL REFERENCES colaboradores(id),
  materiais TEXT NOT NULL,
  responsavel TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);
`;

/**
 * Camada de compatibilidade com a API usada por todo o resto de `lib/db/*.ts`
 * (`execute`/`executeMultiple`/`batch` no estilo libSQL) — evita reescrever as
 * ~13 outras camadas de acesso ao banco só por causa da troca de driver.
 */
export interface ResultSetLike {
  rows: Record<string, unknown>[];
  rowsAffected: number;
  lastInsertRowid: number | undefined;
}

interface StatementLike {
  sql: string;
  args?: unknown[];
}

export interface ClientLike {
  execute(stmt: StatementLike | string): Promise<ResultSetLike>;
  executeMultiple(sql: string): Promise<void>;
  batch(stmts: (StatementLike | string)[], mode?: string): Promise<ResultSetLike[]>;
}

/** SQLite/libSQL usa `?` posicional; o driver `pg` exige `$1, $2, ...`. */
function paraPlaceholdersPg(sql: string): string {
  let indice = 0;
  return sql.replace(/\?/g, () => `$${++indice}`);
}

function normalizarStmt(stmt: StatementLike | string): { sql: string; args: unknown[] } {
  if (typeof stmt === "string") return { sql: stmt, args: [] };
  return { sql: stmt.sql, args: stmt.args ?? [] };
}

/** Toda tabela desse schema usa `id` como chave primária — INSERTs sem RETURNING não têm como devolver o id gerado. */
function precisaRetornarId(sql: string): boolean {
  return /^\s*insert\s+into/i.test(sql) && !/\breturning\b/i.test(sql);
}

interface Queryable {
  query(sql: string, args?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
}

async function executarUm(conexao: Queryable, stmt: StatementLike | string): Promise<ResultSetLike> {
  const { sql, args } = normalizarStmt(stmt);
  // RETURNING * e não RETURNING id: nem toda tabela tem id. As que têm chave
  // composta (beneficios_dias_uteis, beneficios_totais_mes) davam 42703
  // "column id does not exist" em todo INSERT — o ajuste de dias úteis
  // respondia 500 sem que nada na tela dissesse por quê.
  const comRetorno = precisaRetornarId(sql) ? `${sql} RETURNING *` : sql;
  const resultado = await conexao.query(paraPlaceholdersPg(comRetorno), args);
  return {
    rows: resultado.rows,
    rowsAffected: resultado.rowCount ?? 0,
    lastInsertRowid: comRetorno !== sql ? Number(resultado.rows[0]?.id) : undefined,
  };
}

class ClientPostgres implements ClientLike {
  constructor(private pool: Pool) {}

  async execute(stmt: StatementLike | string): Promise<ResultSetLike> {
    return executarUm(this.pool, stmt);
  }

  /** Statements crus separados por `;` (scripts de schema/migração) — protocolo simples do Postgres já executa todos numa chamada. */
  async executeMultiple(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  /**
   * Sem suporte nativo a batch atômico no `pg` — abre uma transação manual
   * (BEGIN/COMMIT/ROLLBACK). Os statements são disparados sem `await` entre
   * eles (`Promise.all`) para ficarem em pipeline na mesma conexão — em vez
   * de pagar uma ida-e-volta de rede por statement (relevante com dezenas ou
   * centenas deles contra um banco remoto), paga uma só para o lote inteiro.
   */
  async batch(stmts: (StatementLike | string)[]): Promise<ResultSetLike[]> {
    const conexao: PoolClient = await this.pool.connect();
    try {
      await conexao.query("BEGIN");
      const resultados = await Promise.all(stmts.map((stmt) => executarUm(conexao, stmt)));
      await conexao.query("COMMIT");
      return resultados;
    } catch (erro) {
      await conexao.query("ROLLBACK");
      throw erro;
    } finally {
      conexao.release();
    }
  }
}

async function colunaExiste(pool: Pool, tabela: string, coluna: string): Promise<boolean> {
  const resultado = await pool.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2",
    [tabela, coluna],
  );
  return (resultado.rowCount ?? 0) > 0;
}

async function migrar(pool: Pool): Promise<void> {
  for (const { tabela, coluna, definicao } of MIGRACOES) {
    if (!(await colunaExiste(pool, tabela, coluna))) {
      await pool.query(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
    }
  }
}

/** Connection string do Postgres (Supabase) — obrigatória em qualquer ambiente, inclusive dev local. */
function resolverConnectionString(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new Error(
      "Defina DATABASE_URL (connection string do Postgres/Supabase) no .env.local — veja .env.example.",
    );
  }
  return url;
}

/**
 * O singleton mora no `globalThis`, e não em um módulo. Em desenvolvimento o
 * hot-reload reavalia este arquivo a cada alteração salva, e um singleton de
 * módulo criaria um Pool novo em cada reavaliação sem fechar o anterior — as
 * conexões vazam até estourar o limite do pooler do Supabase (15 clientes),
 * e aí a aplicação inteira passa a responder 500 até reiniciar o servidor.
 */
interface CacheDb {
  client: ClientLike | null;
  inicializando: Promise<ClientLike> | null;
}

const globalDb = globalThis as typeof globalThis & { __portalDpDb?: CacheDb };
const cache: CacheDb = (globalDb.__portalDpDb ??= { client: null, inicializando: null });

/** Cliente Postgres singleton, com a mesma API (`execute`/`executeMultiple`/`batch`) usada por todo o resto de lib/db. */
export async function getDb(): Promise<ClientLike> {
  if (cache.client) return cache.client;
  if (!cache.inicializando) {
    cache.inicializando = (async () => {
      const pool = new Pool({
        connectionString: resolverConnectionString(),
        ssl: { rejectUnauthorized: false },
        // Teto por PROCESSO. O pooler do Supabase aceita 15 clientes no total e
        // vários processos disputam esse número: em serverless cada instância
        // tem seu pool, e no build o Next usa vários workers. Pedir pouco por
        // processo é o que mantém a soma abaixo do limite.
        max: 3,
        idleTimeoutMillis: 30_000,
      });
      try {
        await pool.query(SCHEMA);
        await migrar(pool);
        await pool.query(SCHEMA_EXTRA);
      } catch (erro) {
        // Sem isto, uma falha na inicialização deixaria a promessa rejeitada
        // em cache e toda chamada seguinte falharia com o mesmo erro antigo.
        cache.inicializando = null;
        await pool.end().catch(() => {});
        throw erro;
      }
      const novoClient = new ClientPostgres(pool);
      cache.client = novoClient;
      return novoClient;
    })();
  }
  return cache.inicializando;
}
