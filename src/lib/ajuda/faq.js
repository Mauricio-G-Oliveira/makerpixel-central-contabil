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
  ).join("; ");
}

/**
 * Retorna os dados de contato do suporte configurados no CONFIG.
 */
export function resumoContatoSuporte() {
  const sup = CONFIG.suporte || {};
  const tel = numeroLegivel(sup.whatsapp);
  const nome = sup.nome || "Suporte";
  return { nome, telefone: tel };
}

export const FAQ = [
  {
    id: "pp-o-que-preciso",
    categoria: "primeiros-passos",
    pergunta: "O que preciso para começar a usar o sistema?",
    resposta: "Para começar, você só precisa de duas coisas: o arquivo do certificado digital A1 (.pfx ou .p12) do contador ou do escritório com a respectiva senha, e a lista de CNPJs das empresas que serão monitoradas (em arquivo CSV ou digitados na tela).",
    palavras: ["comecar", "inicio", "requisitos", "certificado", "cnpj", "configuracao"],
    telaRelacionada: { rota: "/notasync", label: "Ir para o NotaSync" }
  },
  {
    id: "sat-vinculo-pendente",
    categoria: "notasync",
    pergunta: "O que é o vínculo no SAT e como resolver \"Pendente de vínculo\" (cStat 8002)?",
    resposta: "O código 8002 significa que o CNPJ da empresa ainda não está vinculado ao CPF ou CNPJ do seu escritório como contabilista no portal SAT da SEF/SC. Para resolver, acesse o portal SAT, faça o pedido ou aceite de vínculo de contabilista para aquela empresa e aguarde o próximo ciclo de busca do NotaSync.",
    palavras: ["8002", "cstat 8002", "sat", "vinculo", "pendente", "contabilista", "sef"],
    telaRelacionada: { rota: "/notasync", label: "Ver empresas no NotaSync" }
  },
  {
    id: "erro-656-limite",
    categoria: "erros-avisos",
    pergunta: "Apareceu rejeição 656, 657 ou 110 (limite de consultas na SEF). O que fazer?",
    resposta: "Esses códigos significam consumo indevido ou excesso de requisições repetidas para o mesmo CNPJ dentro de um curto intervalo. Você não precisa fazer nada manualmente: o NotaSync pausa as tentativas daquela empresa pelo tempo exigido pela Fazenda (1 hora no aviso 110 ou até 24 horas no bloqueio 657) e retoma a busca sozinho depois.",
    palavras: ["656", "657", "110", "consumo indevido", "bloqueio", "limite", "espera", "repetidas"],
    telaRelacionada: { rota: "/notasync", label: "Ver execuções no NotaSync" }
  },
  {
    id: "cert-vencimento",
    categoria: "certificado-seguranca",
    pergunta: "O que acontece quando o certificado digital A1 vence?",
    resposta: "O cartão do certificado no NotaSync exibe avisos visuais com 30, 15 e 7 dias de antecedência. Se o certificado vencer, a busca automática de notas é interrompida para todas as empresas da carteira até que você envie um novo arquivo .pfx/.p12 válido.",
    palavras: ["vencido", "expirado", "renovacao", "30 dias", "15 dias", "7 dias", "parou"],
    telaRelacionada: { rota: "/notasync", label: "Atualizar certificado" }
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
