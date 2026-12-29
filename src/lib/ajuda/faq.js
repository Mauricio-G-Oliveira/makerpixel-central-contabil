/*
 * faq.js — Conteúdo estruturado e utilitários de busca da Central de Ajuda (FAQ).
 * Edite o array FAQ para adicionar, ajustar ou reorganizar perguntas sem alterar a interface.
 */
import { PLANOS_PADRAO } from "../multiEscritorio.mjs";
import { CONFIG } from "../config.js";
import { numeroLegivel } from "../suporte.js";

export const CATEGORIAS_FAQ = [
  { id: "primeiros-passos", nome: "Primeiros passos" },
  { id: "certificado-seguranca", nome: "Certificado e segurança" },
  { id: "notasync", nome: "NotaSync (NFC-e)" },
  { id: "erros-avisos", nome: "Erros e avisos" },
  { id: "auditor-ibs-cbs", nome: "Auditor IBS/CBS" },
  { id: "em-dia", nome: "Em Dia" },
  { id: "conta-lgpd", nome: "Conta, usuários e LGPD" },
  { id: "planos-suporte", nome: "Planos e suporte" }
];

/**
 * Remove acentos e converte para minúsculas para busca tolerante.
 */
export function normalizarTexto(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Formata dinamicamente os limites dos planos cadastrados sem fixar preços.
 */
export function resumoLimitesPlanos() {
  return PLANOS_PADRAO.map(
    (p) => `${p.nome}: até ${p.limiteEmpresas} empresas, ${p.limiteUsuarios} usuários e ${p.limiteArmazenamentoGb} GB de armazenamento`
  ).join(" | ");
}

/**
 * Retorna os dados de contato do suporte configurados no CONFIG.
 */
export function resumoContatoSuporte() {
  const sup = (CONFIG && CONFIG.suporte) || {};
  const tel = numeroLegivel(sup.whatsapp) || "canal de atendimento no sistema";
  const nome = sup.nome || "equipe de suporte";
  return { nome, telefone: tel };
}

const contatoSuporte = resumoContatoSuporte();

export const FAQ = [
  // ==================== 1. PRIMEIROS PASSOS ====================
  {
    id: "pp-o-que-preciso",
    categoria: "primeiros-passos",
    pergunta: "O que preciso para começar a usar o sistema?",
    resposta: "Você precisa apenas de duas coisas: o arquivo do certificado digital A1 (.pfx ou .p12) do contador ou do escritório com a senha dele, e a lista de CNPJs das empresas clientes (em arquivo CSV ou digitados na hora). Depois de enviar o certificado e importar os CNPJs, o sistema já consegue iniciar as buscas.",
    palavras: ["comecar", "inicio", "requisitos", "certificado", "cnpj", "configuracao"],
    telaRelacionada: { rota: "/notasync", label: "Ir para o NotaSync" }
  },
  {
    id: "pp-subir-certificado",
    categoria: "primeiros-passos",
    pergunta: "Como subir o certificado digital A1 pela primeira vez?",
    resposta: "Abra o NotaSync no menu lateral e clique em \"Assistente Primeiros Passos\" (ou em \"Configurar via Assistente\" no cartão do certificado). Leia e aceite o Termo de Custódia, escolha o arquivo .pfx ou .p12 (limite de 50 KB) e digite a senha do certificado.",
    palavras: ["subir", "enviar", "upload", "pfx", "p12", "a1", "assistente", "termo"],
    telaRelacionada: { rota: "/notasync", label: "Enviar certificado no NotaSync" }
  },
  {
    id: "pp-importar-empresas",
    categoria: "primeiros-passos",
    pergunta: "Como importar as empresas e qual é o modelo do CSV?",
    resposta: "No NotaSync, acesse a aba \"Empresas Monitoradas\" e clique em \"+ Adicionar / Importar CSV\". Você pode subir um arquivo .csv ou colar uma lista com CNPJ e razão social separados por ponto e vírgula, por exemplo:\ncnpj;razao_social\n11.222.333/0001-81;Mercado Modelo Ltda\n\nO sistema confere o dígito verificador do CNPJ, evita duplicidades e respeita o limite do seu plano. Se preferir, também dá para cadastrar uma empresa por vez na aba de cadastro manual.",
    palavras: ["importar", "csv", "planilha", "empresas", "modelo", "clientes", "cnpj"],
    telaRelacionada: { rota: "/notasync", label: "Importar empresas no NotaSync" }
  },
  {
    id: "pp-tempo-notas",
    categoria: "primeiros-passos",
    pergunta: "Quanto tempo leva até as primeiras notas aparecerem?",
    resposta: "Logo após configurar o certificado e as empresas, a primeira sincronização consulta os lotes disponíveis na SEF/SC e traz as notas em poucos instantes. Em empresas sem vínculo ativo de contabilista no SAT, as notas só passam a chegar depois que o vínculo for feito no portal da Fazenda.",
    palavras: ["tempo", "demora", "aparecer", "primeira busca", "sincronizacao", "lote"],
    telaRelacionada: { rota: "/notasync", label: "Acompanhar buscas no NotaSync" }
  },

  // ==================== 2. CERTIFICADO E SEGURANÇA ====================
  {
    id: "cert-so-contador",
    categoria: "certificado-seguranca",
    pergunta: "Por que o sistema pede só o certificado do contador e não o de cada cliente?",
    resposta: "A SEF/SC possui um serviço próprio para escritórios de contabilidade: usando apenas o certificado do contador (e-CPF ou e-CNPJ), o sistema consegue baixar os documentos de todas as empresas que estiverem vinculadas a ele no cadastro do SAT. Assim você não precisa pedir nem guardar dezenas de certificados de clientes.",
    palavras: ["contador", "clientes", "unico", "contabilista", "procuracao", "sat"],
    telaRelacionada: { rota: "/notasync", label: "Ver certificado no NotaSync" }
  },
  {
    id: "cert-a1-vs-a3",
    categoria: "certificado-seguranca",
    pergunta: "Qual a diferença entre certificado A1 e A3? O A3 funciona aqui?",
    resposta: "O certificado A1 é um arquivo digital (.pfx ou .p12) instalado por arquivo, por isso funciona nas buscas automáticas em nuvem a qualquer hora do dia. Já o certificado A3 fica dentro de um token USB ou cartão com leitora presa ao computador local e exige digitação física de PIN, por isso o A3 não funciona para buscas em nuvem.",
    palavras: ["a1", "a3", "token", "cartao", "smartcard", "pfx", "nuvem"],
    telaRelacionada: null
  },
  {
    id: "cert-onde-fica",
    categoria: "certificado-seguranca",
    pergunta: "Onde o certificado fica guardado e como ele é protegido?",
    resposta: "O arquivo do certificado A1 é cifrado antes de ser gravado no Cofre Seguro do servidor (usando criptografia em envelope AES-256-GCM com chave exclusiva por certificado). Ele não fica salvo na memória do seu navegador e na tela o documento do titular aparece sempre mascarado.",
    palavras: ["cofre", "seguranca", "criptografia", "aes", "guardado", "protecao", "mascara"],
    telaRelacionada: { rota: "/notasync", label: "Abrir Cofre no NotaSync" }
  },
  {
    id: "cert-quem-ve-senha",
    categoria: "certificado-seguranca",
    pergunta: "Quem consegue ver a senha do meu certificado?",
    resposta: "Ninguém. Quando você digita a senha no envio, ela vai pela conexão segura (HTTPS) direto para o cofre cifrado no servidor e é apagada da memória da tela logo em seguida. Nem a equipe de suporte nem outros usuários do escritório conseguem visualizar a senha depois de salva.",
    palavras: ["senha", "privacidade", "sigilo", "suporte", "visualizar", "ver"],
    telaRelacionada: null
  },
  {
    id: "cert-vencimento",
    categoria: "certificado-seguranca",
    pergunta: "O que acontece quando o certificado A1 vence?",
    resposta: "O cartão do certificado no NotaSync mostra avisos visuais com 30, 15 e 7 dias antes da data de vencimento (e o Em Dia também pode gerar lembrete). Se o certificado chegar a vencer sem troca, a busca automática para em todas as empresas até você clicar em \"Trocar Certificado\" e enviar o novo arquivo válido.",
    palavras: ["vence", "vencimento", "vencido", "expirado", "30 dias", "15 dias", "7 dias", "parou"],
    telaRelacionada: { rota: "/notasync", label: "Trocar certificado no NotaSync" }
  },

  // ==================== 3. NOTASYNC (NFC-e) ====================
  {
    id: "sat-vinculo-pendente",
    categoria: "notasync",
    pergunta: "O que é o vínculo no SAT e como resolver \"Pendente de vínculo\" (cStat 8002)?",
    resposta: "O aviso \"Pendente de vínculo\" (cStat 8002) acontece quando a SEF/SC responde que o seu escritório ainda não consta como contabilista vinculado àquele CNPJ. Para resolver: acesse o portal SAT da SEF/SC, confirme ou solicite o vínculo de contabilista com a empresa e depois aguarde o próximo ciclo do NotaSync.",
    palavras: ["8002", "cstat 8002", "sat", "vinculo", "pendente", "contabilista", "sem vinculo"],
    telaRelacionada: { rota: "/notasync", label: "Ver pendências no NotaSync" }
  },
  {
    id: "notasync-horario-busca",
    categoria: "notasync",
    pergunta: "Em quais horários a busca automática do NotaSync roda?",
    resposta: "O robô executa ciclos automáticos ao longo do dia (nos horários agendados a cada 2 horas no servidor) respeitando as janelas da SEF/SC. Quando uma empresa não tem notas novas (retorno 117), a próxima consulta automática dela é programada para 12 horas depois, evitando excesso de requisições.",
    palavras: ["horario", "hora", "automatica", "ciclo", "quando", "frequencia", "agendamento"],
    telaRelacionada: { rota: "/notasync", label: "Ver execuções no NotaSync" }
  },
  {
    id: "notasync-buscar-agora",
    categoria: "notasync",
    pergunta: "Posso clicar em \"Buscar agora\" toda hora?",
    resposta: "Use o botão \"Buscar agora\" apenas quando precisar muito conferir uma nota recém-emitida fora da janela normal. A SEF/SC bloqueia temporariamente consultas repetidas em intervalos curtos; por isso o próprio sistema trava novas buscas manuais até passar o tempo mínimo de espera.",
    palavras: ["buscar agora", "manual", "demora", "intervalo", "aguardar", "travado"],
    telaRelacionada: { rota: "/notasync", label: "Abrir Empresas no NotaSync" }
  },
  {
    id: "notasync-cancelamentos",
    categoria: "notasync",
    pergunta: "Como o NotaSync trata notas canceladas?",
    resposta: "Quando um cliente cancela uma NFC-e na Fazenda (eventos 110111 ou 110112), o NotaSync lê o evento, encontra a nota pela chave de acesso de 44 dígitos e atualiza a situação dela para CANCELADA, evitando registros duplicados ou soma indevida no faturamento monitorado.",
    palavras: ["cancelada", "cancelamento", "evento", "110111", "110112", "duplicada"],
    telaRelacionada: { rota: "/notasync", label: "Ver notas no NotaSync" }
  },
  {
    id: "notasync-zip-importacao",
    categoria: "notasync",
    pergunta: "Como baixar o ZIP do mês e importar no sistema contábil?",
    resposta: "No topo do NotaSync, clique em \"Baixar ZIP do Mês\" para pegar os XMLs da carteira inteira, ou filtre uma empresa específica e clique em \"ZIP desta Empresa\". Depois de baixar o arquivo .zip, basta extrair ou importar diretamente no importador fiscal do seu sistema contábil — ou enviar para as abas XML → Excel e Auditor IBS/CBS aqui dentro.",
    palavras: ["zip", "baixar", "download", "xml", "importar", "sistema contabil", "dominio"],
    telaRelacionada: { rota: "/notasync", label: "Baixar ZIP no NotaSync" }
  },
  {
    id: "notasync-retencao-13-meses",
    categoria: "notasync",
    pergunta: "Por quanto tempo os arquivos XML ficam guardados?",
    resposta: "Os XMLs sincronizados ficam guardados no armazenamento seguro do sistema pelo período de 13 meses para consulta, auditoria e novo download em ZIP. Já na SEF/SC, a janela para buscar notas retroativas pela primeira vez é apenas o mês atual e os 2 meses anteriores.",
    palavras: ["tempo", "guardado", "retencao", "13 meses", "antigo", "retroativo", "meses"],
    telaRelacionada: { rota: "/notasync", label: "Consultar notas no NotaSync" }
  },
  {
    id: "notasync-matriz-filial",
    categoria: "notasync",
    pergunta: "Matriz e filial usam o mesmo cadastro ou têm inscrição estadual diferente?",
    resposta: "Cada estabelecimento (matriz e cada filial) tem seu próprio CNPJ (raiz igual, final diferente) e sua própria Inscrição Estadual. Por isso, importe o CNPJ da matriz e os CNPJs das filiais separadamente na lista de empresas e verifique o vínculo de cada um no SAT.",
    palavras: ["matriz", "filial", "ie", "inscricao estadual", "estabelecimento", "cnpj"],
    telaRelacionada: { rota: "/notasync", label: "Gerenciar empresas no NotaSync" }
  },

  // ==================== 4. ERROS E AVISOS ====================
  {
    id: "erro-656-limite",
    categoria: "erros-avisos",
    pergunta: "O que é rejeição 656, 657 ou 110 (limite de consultas na SEF)?",
    resposta: "Esses avisos indicam que houve muitas consultas em sequência para o mesmo CNPJ (consumo indevido / excesso de requisições). Você não precisa mexer em nada: o NotaSync espera sozinho o tempo pedido pela SEF/SC (1 hora no aviso 110 ou até 24 horas no bloqueio 657) antes de tentar buscar novamente.",
    palavras: ["656", "657", "110", "consumo indevido", "limite", "bloqueio", "espera", "requisições"],
    telaRelacionada: { rota: "/notasync", label: "Ver execuções no NotaSync" }
  },
  {
    id: "erro-sef-fora-do-ar",
    categoria: "erros-avisos",
    pergunta: "Apareceu que a SEF/SC está fora do ar (código 108 ou 109). O que fazer?",
    resposta: "Os retornos 108 e 109 mostram que o serviço da Secretaria da Fazenda de SC está em manutenção ou instável no momento. Não há perda de notas: o robô aguarda a normalização e retoma a busca do ponto exato onde parou (último NSU confirmado).",
    palavras: ["108", "109", "fora do ar", "instabilidade", "manutencao", "sef", "nsu"],
    telaRelacionada: { rota: "/notasync", label: "Conferir status no NotaSync" }
  },
  {
    id: "erro-empresa-sem-notas",
    categoria: "erros-avisos",
    pergunta: "Por que uma empresa aparece sem notas no período (cStat 117)?",
    resposta: "O retorno 117 não é erro: significa que o sistema consultou a SEF/SC corretamente e não havia nenhuma nota nova emitida para aquele CNPJ naquele intervalo. Se você sabe que houve emissão, confirme se o CNPJ está correto, se é NFC-e modelo 65 e se a emissão não ocorreu fora da janela permitida.",
    palavras: ["117", "sem notas", "vazio", "nao veio nota", "nenhuma nota", "periodo"],
    telaRelacionada: { rota: "/notasync", label: "Verificar empresas no NotaSync" }
  },
  {
    id: "erro-certificado-invalido",
    categoria: "erros-avisos",
    pergunta: "Deu erro de certificado inválido ou senha errada (códigos 280, 281 ou 284). Como resolver?",
    resposta: "Confira se o arquivo selecionado tem extensão .pfx ou .p12, pertence ao padrão ICP-Brasil, não está vencido (281) nem revogado (284) e se a senha digitada não tem espaços extras ou maiúsculas trocadas. Para corrigir, clique em \"Trocar Certificado\" no cartão do NotaSync e envie novamente.",
    palavras: ["280", "281", "284", "certificado invalido", "senha errada", "incorreta", "revogado"],
    telaRelacionada: { rota: "/notasync", label: "Trocar certificado no NotaSync" }
  },

  // ==================== 5. AUDITOR IBS/CBS ====================
  {
    id: "ibs-o-que-confere",
    categoria: "auditor-ibs-cbs",
    pergunta: "O que o Auditor IBS/CBS confere em cada nota fiscal?",
    resposta: "Para cada item da nota, o auditor verifica: 1) se o XML trouxe as tags do grupo IBS/CBS exigidas pela NT 2025.002; 2) se o CST e o cClassTrib (tabela vigente IT 2025.002 v1.80 com 182 códigos) estão compatíveis entre si, com o modelo do documento (NF-e mod. 55 / NFC-e mod. 65) e com o NCM conforme a LC 214/2025; 3) se houve redução legal de alíquota prevista para aquele item; e 4) se a conta de CBS, IBS Estadual e IBS Municipal fecha dentro da tolerância de R$ 0,01.",
    palavras: ["confere", "audita", "grupo", "cst", "cclasstrib", "ncm", "modelo", "1.80", "182", "aliquota", "reducao", "conta"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Abrir Auditor IBS/CBS" }
  },
  {
    id: "ibs-status-auditoria",
    categoria: "auditor-ibs-cbs",
    pergunta: "O que significam os resultados da auditoria (OK, Divergência, Enquadramento e Sem Grupo)?",
    resposta: "• OK (Conforme): valores destacados e enquadramento batem com a regra dentro de R$ 0,01.\n• Divergência de Valor: o imposto calculado no XML difere em mais de R$ 0,01 do valor de referência.\n• Enquadramento Inválido: o CST ou cClassTrib usado na nota não combina com o NCM, o CST ou o modelo do documento (ex.: 200015 em NFC-e).\n• Sem Grupo IBS/CBS: o ERP emitiu a nota sem as tags da Reforma Tributária.\n• Erro de Cálculo (Não calculado): faltam dados válidos de base de cálculo ou a calculadora não pôde retornar o item.",
    palavras: ["confere", "diverge", "nao calculado", "ok", "divergencia", "enquadramento", "sem grupo", "semaforo", "200015"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Ver conferência no Auditor" }
  },
  {
    id: "ibs-calculadora-receita",
    categoria: "auditor-ibs-cbs",
    pergunta: "Como funciona a calculadora da Receita Federal e a versão das regras?",
    resposta: "Na auditoria em nuvem, o sistema envia os dados da operação (NCM, CST, cClassTrib, modelo do documento, base de cálculo, município e UF) para a Calculadora RTC da Receita Federal e utiliza a tabela cClassTrib v1.80 (IT 2025.002, 182 códigos, publicada em 23/12/2026). Cada conferência salva a versão aplicada (versaoDb), permitindo reconferir o mês inteiro caso a Receita atualize alguma alíquota.",
    palavras: ["calculadora", "receita federal", "rtc", "piloto", "versao", "1.80", "182", "regras", "versaodb", "reconferir"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Abrir Auditor IBS/CBS" }
  },
  {
    id: "ibs-ncm-errado",
    categoria: "auditor-ibs-cbs",
    pergunta: "E se o NCM estiver errado no cadastro de produtos do cliente?",
    resposta: "O auditor analisa a nota pelo NCM que veio gravado dentro do XML. Se o cadastro do produto do cliente estiver com um NCM errado, a conferência pode apontar um enquadramento diferente do real. Por isso, diante de alertas frequentes em um produto, vale revisar o NCM no cadastro do cliente ou subir uma tabela própria de referência na aba de conferência.",
    palavras: ["ncm errado", "cadastro", "produto", "tabela propria", "anexo", "cesta basica"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Consultar NCM no Auditor" }
  },
  {
    id: "ibs-quem-corrige",
    categoria: "auditor-ibs-cbs",
    pergunta: "Se uma nota der divergência, quem corrige a nota?",
    resposta: "O Auditor IBS/CBS apenas aponta onde está o erro e gera um comparativo lado a lado com parecer técnico pronto para você copiar e mandar ao cliente. A correção da parametrização fiscal e eventual emissão de carta de correção ou nota substituta devem ser feitas pelo emissor diretamente no ERP ou emissor de notas da empresa.",
    palavras: ["corrige", "corrigir", "emissor", "erp", "parecer", "cliente", "carta de correcao"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Gerar parecer no Auditor" }
  },
  {
    id: "ibs-regra-2027",
    categoria: "auditor-ibs-cbs",
    pergunta: "O cálculo já serve para notas com data a partir de 2027?",
    resposta: "Em 2026 vigoram as alíquotas de teste do período de transição da LC 214/2025 (CBS 0,90% e IBS UF 0,10%). A partir de 2027, a Receita Federal exige o envio de alíquotas nominais na operação; até que essas alíquotas definitivas sejam implementadas, o sistema recusa cálculos datados de 2027 em diante com aviso claro.",
    palavras: ["2027", "2026", "aliquotas nominais", "transicao", "teste", "futuro"],
    telaRelacionada: { rota: "/ibs-cbs", label: "Ver Auditor IBS/CBS" }
  },

  // ==================== 6. EM DIA ====================
  {
    id: "emdia-cadastrar-obrigacao",
    categoria: "em-dia",
    pergunta: "Como cadastrar uma obrigação mensal no módulo Em Dia?",
    resposta: "Entre em \"Em Dia\" e abra a aba \"Modelos de Tarefa\". Clique para criar um novo modelo informando o nome da obrigação (ex.: DAS, PGDAS-D, DCTFWeb), o setor responsável (Fiscal, Contábil, DP ou Geral), o dia de vencimento e para quais empresas ela vale. Depois clique em \"Gerar Mês\" no topo — você pode clicar quantas vezes quiser que o sistema nunca duplica tarefas já criadas.",
    palavras: ["cadastrar", "obrigacao", "modelo", "tarefa", "gerar mes", "mensal", "em dia"],
    telaRelacionada: { rota: "/em-dia", label: "Abrir modelos no Em Dia" }
  },
  {
    id: "emdia-regimes",
    categoria: "em-dia",
    pergunta: "Como funcionam os filtros por regime tributário nas obrigações?",
    resposta: "Ao configurar um modelo de tarefa, você marca se aquela obrigação se aplica a Simples Nacional, Lucro Presumido, Lucro Real e/ou MEI. Quando você gera o mês, o sistema cria a tarefa automaticamente apenas para as empresas cujo regime bate com o modelo.",
    palavras: ["regime", "simples", "presumido", "real", "mei", "aplica", "filtro"],
    telaRelacionada: { rota: "/em-dia", label: "Configurar regimes no Em Dia" }
  },
  {
    id: "emdia-exige-funcionario",
    categoria: "em-dia",
    pergunta: "Para que serve a marcação \"Exige funcionário\"?",
    resposta: "Quando você ativa \"Exige funcionário\" em obrigações trabalhistas ou previdenciárias (como FGTS Digital ou DCTFWeb com folha), o Em Dia só cria a tarefa para empresas que tenham empregados registrados, poupando a equipe de fechar guias para empresas sem movimento de folha.",
    palavras: ["exige funcionario", "empregados", "folha", "dp", "dctfweb", "fgts"],
    telaRelacionada: { rota: "/em-dia", label: "Editar modelos no Em Dia" }
  },
  {
    id: "emdia-status",
    categoria: "em-dia",
    pergunta: "Como funcionam os status e os prazos (no prazo, atrasada, aguardando cliente)?",
    resposta: "Cada tarefa pode ser marcada como \"A Fazer\", \"Em Andamento\", \"Aguardando Cliente\", \"Concluída\" ou \"Não se Aplica\". Na aba \"Minhas Tarefas\", o sistema organiza os itens automaticamente em \"Tarefas Atrasadas\" (prazo vencido e não concluída), \"Para Hoje\" e \"Esta Semana\" para ninguém perder o vencimento.",
    palavras: ["status", "no prazo", "atrasada", "aguardando cliente", "concluida", "a fazer", "prazos"],
    telaRelacionada: { rota: "/em-dia", label: "Ver Minhas Tarefas" }
  },

  // ==================== 7. CONTA, USUÁRIOS E LGPD ====================
  {
    id: "conta-criar-usuario",
    categoria: "conta-lgpd",
    pergunta: "Como criar um usuário para minha equipe e liberar só alguns módulos?",
    resposta: "No menu Administração, abra \"Usuários\" e clique em \"+ Novo Usuário\". Informe nome, e-mail e escolha o perfil \"Usuário comum\". Em seguida, marque apenas as caixas dos módulos que aquela pessoa deve acessar (NotaSync, Reforma, DANFSe, XML → Excel ou Em Dia). O sistema gera uma senha provisória para o primeiro login.",
    palavras: ["usuario", "equipe", "criar", "modulos", "permissao", "acesso", "restrito"],
    telaRelacionada: { rota: "/usuarios", label: "Ir para Usuários" }
  },
  {
    id: "conta-esqueci-senha",
    categoria: "conta-lgpd",
    pergunta: "Esqueci minha senha ou preciso redefinir a senha de alguém da equipe. Como faço?",
    resposta: "Se você já está logado e quer trocar a própria senha, clique no ícone de cadeado no canto inferior esquerdo do menu lateral. Se esqueceu a senha ou precisa ajudar alguém da equipe, um administrador do escritório deve abrir a tela \"Usuários\" e clicar em gerar uma nova senha provisória (que será trocada no próximo acesso). Caso o administrador tenha perdido o acesso, chame o suporte.",
    palavras: ["esqueci", "senha", "redefinir", "provisoria", "trocar", "login", "cadeado"],
    telaRelacionada: { rota: "/usuarios", label: "Redefinir senha em Usuários" }
  },
  {
    id: "lgpd-exportar-dados",
    categoria: "conta-lgpd",
    pergunta: "Como exportar todos os dados do meu escritório (LGPD)?",
    resposta: "Na tela \"Usuários\" (seção de Privacidade e LGPD), clique no botão para exportar os dados do escritório. O sistema gera um arquivo ZIP (ou JSON no modo demonstração) contendo os registros cadastrais, empresas, usuários e logs do seu escritório conforme a LGPD.",
    palavras: ["exportar", "lgpd", "portabilidade", "dados", "zip", "privacidade", "backup"],
    telaRelacionada: { rota: "/usuarios", label: "Exportar dados em Usuários" }
  },
  {
    id: "lgpd-excluir-conta",
    categoria: "conta-lgpd",
    pergunta: "Como excluir a conta do escritório definitivamente?",
    resposta: "Na tela \"Usuários\", dentro da área de Privacidade e LGPD, existe a opção para exclusão definitiva do escritório. Por segurança, o sistema exige marcar a declaração de ciência e digitar o CNPJ do escritório para confirmar — essa ação apaga os dados de forma irreversível.",
    palavras: ["excluir", "apagar", "esquecimento", "encerrar", "conta", "lgpd", "deletar"],
    telaRelacionada: { rota: "/usuarios", label: "Opções de LGPD em Usuários" }
  },
  {
    id: "lgpd-cancelamento",
    categoria: "conta-lgpd",
    pergunta: "O que acontece com os meus dados se eu cancelar a assinatura?",
    resposta: "Quando a conta é suspensa ou encerrada, os usuários perdem acesso ao painel e o robô interrompe novas coletas. Recomendamos baixar antes o ZIP dos XMLs no NotaSync e usar o botão de exportação de dados da LGPD na tela de Usuários para guardar toda a base em seu computador. Se solicitar o expurgo definitivo pela LGPD, todos os registros são removidos.",
    palavras: ["cancelar", "assinatura", "suspender", "encerramento", "dados", "acesso"],
    telaRelacionada: { rota: "/usuarios", label: "Exportar dados antes de cancelar" }
  },

  // ==================== 8. PLANOS E SUPORTE ====================
  {
    id: "planos-limites",
    categoria: "planos-suporte",
    pergunta: "Quais são os limites de empresas, usuários e armazenamento por plano?",
    resposta: `Os planos atuais da plataforma possuem os seguintes limites cadastrados: ${resumoLimitesPlanos()}.\n\nVocê pode acompanhar o consumo em tempo real nos cartões da tela Início ou ajustar planos no Painel MakerPixel. Se atingir algum limite, basta falar com nossa equipe para ampliar sua faixa.`,
    palavras: ["plano", "planos", "limite", "empresas", "usuarios", "armazenamento", "essencial", "upgrade"],
    telaRelacionada: { rota: "/", label: "Ver consumo no Início" }
  },
  {
    id: "suporte-atendimento",
    categoria: "planos-suporte",
    pergunta: "Como falar com o suporte e qual o horário de atendimento?",
    resposta: `Você pode chamar ${contatoSuporte.nome} pelo botão \"Suporte\" no canto inferior direito de qualquer tela ou direto no WhatsApp ${contatoSuporte.telefone}. A mensagem já sai preenchida com a tela em que você está e seu usuário para agilizar a resposta. O atendimento ocorre em horário comercial (segunda a sexta-feira, das 08h30 às 18h00, horário de Brasília).`,
    palavras: ["suporte", "whatsapp", "ajuda", "contato", "horario", "atendimento", "falar", "duvida"],
    telaRelacionada: null
  }
];

/**
 * Filtra perguntas por categoria e termo de busca (sem acento e sem maiúsculas).
 */
export function buscarFaq({ itens = FAQ, categoria = "", termo = "" } = {}) {
  const cat = String(categoria || "").trim();
  const q = normalizarTexto(termo);

  return itens.filter((item) => {
    if (cat && item.categoria !== cat) return false;
    if (!q) return true;

    const alvo = normalizarTexto(
      [
        item.pergunta,
        item.resposta,
        ...(Array.isArray(item.palavras) ? item.palavras : [])
      ].join(" ")
    );
    return alvo.includes(q);
  });
}

/**
 * Mapeia códigos conhecidos de retorno da SEF/SC ou erros comuns para o ID da pergunta na FAQ.
 */
export function mapaAjudaErroSef(cStat) {
  const cod = Number(cStat);
  if (cod === 8002 || cod === 8001) return "sat-vinculo-pendente";
  if (cod === 656 || cod === 657 || cod === 110) return "erro-656-limite";
  if (cod === 280 || cod === 281 || cod === 284) return "erro-certificado-invalido";
  if (cod === 108 || cod === 109) return "erro-sef-fora-do-ar";
  if (cod === 117) return "erro-empresa-sem-notas";
  return null;
}

/**
 * Resolve o item da FAQ correspondente a um hash (#id ou /ajuda#id).
 */
export function resolverItemPorHash(hash, itens = FAQ) {
  const bruto = String(hash || "").trim();
  if (!bruto) return null;
  const idxHash = bruto.lastIndexOf("#");
  const id = (idxHash >= 0 ? bruto.slice(idxHash + 1) : bruto).trim();
  if (!id) return null;
  return itens.find((item) => item.id === id) || null;
}
