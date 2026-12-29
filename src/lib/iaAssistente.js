/*
 * iaAssistente.js — Cliente e motor local (modo demo) do Assistente Fiscal RAG (Etapa 1 Custo Zero).
 * Contrato alinhado com /api/v1/ia/perguntar, /api/v1/ia/cota e /api/admin/ia/documentos.
 * Privacidade estrita: nunca envia CNPJ, razão social ou valores financeiros.
 */
import apiClient from "./apiClient.mjs";
import { CONFIG } from "./config.js";
import { usandoVitrineDemo } from "./dadosDemo.js";
import { FAQ, normalizarTexto } from "./ajuda/faq.js";
import { ERROS_SEF } from "./notasync.mjs";

export const EVENTO_ABRIR_IA = "makerpixel:abrir_ia";
const CHAVE_USO_DEMO = "mp:ia_uso_demo_v1";

const SINONIMOS_LOCAIS = [
  { usuario: "nota cancelada", base: "cancelamento" },
  { usuario: "certificado vencido", base: "validade certificado A1" },
  { usuario: "certificado expirado", base: "validade certificado A1" },
  { usuario: "vinculo sat", base: "8002" },
  { usuario: "contador nao vinculado", base: "8002" },
  { usuario: "pendente de vinculo", base: "8002" },
  { usuario: "sem vinculo", base: "8002" },
  { usuario: "consumo indevido", base: "110 656 657" },
  { usuario: "limite de consultas", base: "657 656 110" },
  { usuario: "fora do ar", base: "108 109" },
  { usuario: "cesta basica", base: "200003 Anexo I" },
  { usuario: "hortifruti", base: "200014 Anexo XV" },
  { usuario: "medicamentos", base: "200032 Art. 133" },
  { usuario: "insumos agropecuarios", base: "200038 Anexo IX" },
  { usuario: "diferimento", base: "CST 515" },
  { usuario: "aliquota zero", base: "200003 200014" },
  { usuario: "planilha xml", base: "XML para Excel" },
  { usuario: "tabela classtrib", base: "v1.80 182" },
  { usuario: "carro pcd", base: "200057 200058 200059" },
  { usuario: "taxi", base: "200015" }
];

const REGRAS_LC214_E_MANUAIS_LOCAIS = [
  {
    id: "lc-v180-tabela",
    categoria: "REFORMA_RTC",
    fonte: "Portal Nacional da NF-e · IT 2025.002 v1.80",
    referencia: "IT 2025.002 v1.80 · Tabela cClassTrib (182 códigos)",
    palavras: ["1.80", "v1.80", "182", "classtrib", "informe tecnico", "2025.002", "200057", "200058", "200059", "410038", "410039", "510002", "550030", "550031", "820010"],
    resposta:
      "A tabela oficial cClassTrib segue o Informe Técnico 2025.002 v1.80 (publicado em 23/12/2026, implantação até 04/01/2027), com 182 códigos vigentes (nenhum código removido e CSTs mantidos). Novos códigos: 200057, 200058, 200059 (automóveis PcD/TEA), 410038 e 410039 (ativo imobilizado pelo fabricante e extração mineral), 510002 (insumos agropecuários DUIMP), 550030 e 550031 (permanência temporária/aeronaves) e 820010 (contranota produtor rural)."
  },
  {
    id: "lc-200015-pcd",
    categoria: "REFORMA_RTC",
    fonte: "Portal Nacional da NF-e · IT 2025.002 v1.80",
    referencia: "LC 214/2025, Art. 149 · cClassTrib 200015, 200057, 200058 e 200059",
    palavras: ["200015", "200057", "200058", "200059", "taxi", "pcd", "autista", "tea", "nfce", "motoristas profissionais"],
    resposta:
      "Na v1.80 (LC 214/2025, Art. 149, alíquota zero 100%): • 200015 ficou restrito a motoristas profissionais (táxi) com indNFCe desligado (incompatível com NFC-e mod. 65, válido na NF-e mod. 55); • 200057 (PcD física/visual/auditiva), 200058 (PcD mental severa/profunda) e 200059 (TEA) cobrem automóveis para PcD em NF-e."
  },
  {
    id: "lc-art-343",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Art. 343",
    palavras: ["art 343", "2026", "transicao", "teste", "0.90", "0.10", "ibs", "cbs"],
    resposta:
      "Conforme referenciado no motor fiscal do sistema (LC 214/2025, Art. 343), no ano de 2026 aplicam-se as alíquotas de teste da transição (CBS 0,90% e IBS UF 0,10%, com IBS Municipal 0,00%). Os cálculos oficiais da operação devem sempre ser validados pela Calculadora RTC da Receita Federal."
  },
  {
    id: "lc-000001",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Regra Geral · cClassTrib 000001 (CST 000)",
    palavras: ["cst 000", "000", "000001", "integral"],
    resposta:
      "Enquadramento cClassTrib 000001 (CST 000): Situações tributadas integralmente pelo IBS e CBS sem redução de alíquota (LC 214/2025, Regra Geral). Use a Calculadora RTC para apuração oficial."
  },
  {
    id: "lc-200003",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Anexo I · cClassTrib 200003 (CST 200)",
    palavras: ["cst 200", "200", "200003", "cesta basica", "aliquota zero", "anexo i", "reducao 100"],
    resposta:
      "Enquadramento cClassTrib 200003 (CST 200): Cesta básica nacional de alimentos, sujeita à alíquota zero (redução de 100% de IBS e CBS conforme LC 214/2025, Anexo I)."
  },
  {
    id: "lc-200014",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Anexo XV · cClassTrib 200014 (CST 200)",
    palavras: ["cst 200", "200014", "horticolas", "frutas", "ovos", "hortifruti", "anexo xv"],
    resposta:
      "Enquadramento cClassTrib 200014 (CST 200): Produtos hortícolas, frutas e ovos, sujeitos à alíquota zero (redução de 100% conforme LC 214/2025, Anexo XV)."
  },
  {
    id: "lc-200032",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Art. 133 · cClassTrib 200032 (CST 200)",
    palavras: ["cst 200", "200032", "medicamentos", "art 133", "reducao 60", "inddir"],
    resposta:
      "Enquadramento cClassTrib 200032 (CST 200): Medicamentos destinados ao consumo humano, com redução de 60% conforme LC 214/2025, Art. 133 (na v1.80: indDIR desligado)."
  },
  {
    id: "lc-200038",
    categoria: "REFORMA_RTC",
    fonte: "LC 214/2025 & Calculadora RTC Receita Federal",
    referencia: "LC 214/2025, Anexo IX · cClassTrib 200038 e 515001 (CST 200 / 515)",
    palavras: ["cst 200", "cst 515", "515", "200038", "515001", "510002", "agro", "insumos agropecuarios", "diferimento", "anexo ix", "duimp"],
    resposta:
      "Enquadramento cClassTrib 200038 (CST 200) e 515001 (CST 515 com diferimento): Insumos agropecuários e aquícolas, sujeitos à redução de 60% conforme LC 214/2025, Anexo IX. Na v1.80, 515001 teve indDUIMP desligado (para DUIMP com diferimento usar 510002)."
  },
  {
    id: "man-danfse-excel",
    categoria: "AJUDA_SISTEMA",
    fonte: "Manual Operacional Central Contábil",
    referencia: "Manual · DANFSe WASM & XML para Excel",
    palavras: ["danfse", "nfse", "pdf", "xml", "excel", "xlsx", "planilha"],
    resposta:
      "• DANFSe: gera PDF de NFS-e padrão nacional direto no navegador.\n• XML para Excel: converte pacotes XML de NF-e, NFC-e e NFS-e em planilhas .xlsx organizadas por notas e itens."
  }
];

export function mascaraCnpjTexto(texto) {
  return String(texto || "").replace(
    /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g,
    "[CNPJ_OMITIDO]"
  );
}

/**
 * Monta payload no contrato exato de POST /api/v1/ia/perguntar:
 * { pergunta, modulo, contextoTela: { codigoErro, cst, cClassTrib } }.
 * Nunca inclui CNPJ, razão social ou valor financeiro.
 */
export function montarPayloadPerguntaIa({
  pergunta = "",
  modulo = "",
  codigoErro = "",
  cst = "",
  cClassTrib = ""
} = {}) {
  const errLimpo = String(codigoErro || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 20);
  const cstLimpo = String(cst || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 10);
  const ccLimpo = String(cClassTrib || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 10);
  const temCtx = Boolean(errLimpo || cstLimpo || ccLimpo);

  return {
    pergunta: mascaraCnpjTexto(String(pergunta || "").trim()).slice(0, 600),
    modulo: String(modulo || "").trim().slice(0, 40),
    contextoTela: temCtx
      ? {
          codigoErro: errLimpo || null,
          cst: cstLimpo || null,
          cClassTrib: ccLimpo || null
        }
      : null
  };
}

export function abrirAssistenteIa(detalhe = {}) {
  if (typeof window === "undefined") return;
  const payload = montarPayloadPerguntaIa(detalhe);
  window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_IA, { detail: { ...detalhe, ...payload } }));
}

function extrairCodigos(texto) {
  const m = String(texto || "").match(/\b\d{3,6}\b/g);
  return m ? Array.from(new Set(m)) : [];
}

function construirBaseLocal() {
  const itens = [];

  for (const [codigo, def] of Object.entries(ERROS_SEF)) {
    itens.push({
      id: `sef-${codigo}`,
      categoria: "SEF_SC_NOTASYNC",
      fonte: "Boletim Técnico SEF/SC 2026/003 (notasync.mjs)",
      referencia: `cStat ${codigo}`,
      conteudo: normalizarTexto(`cStat ${codigo} erro ${codigo} ${def.motivo} ${def.acao}`),
      resposta: `Diagnóstico SEF/SC (cStat ${codigo}): ${def.motivo}\nAção recomendada: ${def.acao}`
    });
  }

  for (const item of FAQ) {
    itens.push({
      id: `faq-${item.id}`,
      categoria: "AJUDA_SISTEMA",
      fonte: "Central de Ajuda Central Contábil (faq.js)",
      referencia: `FAQ ${item.id}`,
      conteudo: normalizarTexto([item.pergunta, item.resposta, ...(item.palavras || [])].join(" ")),
      resposta: item.resposta
    });
  }

  for (const regra of REGRAS_LC214_E_MANUAIS_LOCAIS) {
    itens.push({
      id: regra.id,
      categoria: regra.categoria,
      fonte: regra.fonte,
      referencia: regra.referencia,
      conteudo: normalizarTexto([regra.referencia, regra.resposta, ...regra.palavras].join(" ")),
      resposta: regra.resposta
    });
  }

  return itens;
}

const BASE_LOCAL = construirBaseLocal();

function mesAtualBr() {
  return new Date().toISOString().slice(0, 7);
}

export function lerUsoDemoLocal(limite = 100) {
  const mes = mesAtualBr();
  if (typeof localStorage === "undefined") return { usadas: 0, limite };
  try {
    const raw = JSON.parse(localStorage.getItem(CHAVE_USO_DEMO) || "{}");
    const usadas = raw.anoMes === mes ? Number(raw.usadas || 0) : 0;
    return { usadas, limite };
  } catch (e) {
    return { usadas: 0, limite };
  }
}

function consumirUsoDemoLocal(limite = 100) {
  const atual = lerUsoDemoLocal(limite);
  if (atual.usadas >= limite) {
    const err = new Error(`Cota mensal de perguntas atingida (${limite}/${limite}).`);
    err.status = 429;
    throw err;
  }
  const usadas = atual.usadas + 1;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(CHAVE_USO_DEMO, JSON.stringify({ anoMes: mesAtualBr(), usadas }));
    } catch (e) {}
  }
  return { usadas, limite };
}

export function consultarBaseLocal(dadosBrutos, { limite = 100 } = {}) {
  const payload = montarPayloadPerguntaIa(dadosBrutos);
  const cota = consumirUsoDemoLocal(limite);

  const ctx = payload.contextoTela;
  const textoBusca = [
    payload.pergunta,
    ctx?.codigoErro ? `cStat ${ctx.codigoErro}` : "",
    ctx?.cst ? `CST ${ctx.cst}` : "",
    ctx?.cClassTrib ? `cClassTrib ${ctx.cClassTrib}` : ""
  ].filter(Boolean).join(" ");

  const norm = normalizarTexto(textoBusca);
  const codigos = new Set(extrairCodigos(textoBusca));
  const tokens = new Set(norm.split(/\s+/).filter((t) => t.length >= 3));

  for (const sin of SINONIMOS_LOCAIS) {
    if (norm.includes(sin.usuario)) {
      for (const tok of normalizarTexto(sin.base).split(/\s+/)) {
        if (tok.length >= 3) tokens.add(tok);
        if (/^\d{3,6}$/.test(tok)) codigos.add(tok);
      }
    }
  }

  const encontrados = BASE_LOCAL.map((item) => {
    const refNorm = normalizarTexto(item.referencia);
    let temCodigoExato = false;
    let bonus = 0;

    for (const c of codigos) {
      if (refNorm.includes(c)) {
        temCodigoExato = true;
        bonus += 2.0;
      } else if (item.conteudo.includes(c)) {
        temCodigoExato = true;
        bonus += 1.2;
      }
    }

    let acertos = 0;
    for (const tok of tokens) {
      if (item.conteudo.includes(tok) || refNorm.includes(tok)) acertos++;
    }
    const scoreTextual = tokens.size > 0 ? acertos / tokens.size : 0;
    return { item, temCodigoExato, score: bonus + scoreTextual };
  })
    .filter((r) => r.score >= 0.34)
    .sort((a, b) => {
      if (a.temCodigoExato !== b.temCodigoExato) return a.temCodigoExato ? -1 : 1;
      return b.score - a.score;
    })
    .slice(0, 6);

  if (encontrados.length === 0) {
    return {
      encontrou: false,
      resposta:
        "Não encontrei orientação verificada na base oficial cadastrada para essa dúvida. " +
        "Para evitar informações incorretas, acione o Suporte MakerPixel. " +
        "Em dúvidas de cálculo de IBS/CBS, utilize exclusivamente a Calculadora RTC oficial do sistema.",
      fontes: [],
      cota
    };
  }

  const principal = encontrados[0].item;
  const extras = encontrados.slice(1, 3);
  const texto = [
    `${principal.resposta}\n[${principal.fonte} · ${principal.referencia}]`,
    extras.length
      ? "Outras orientações relacionadas:\n" +
        extras.map((e) => `• ${e.item.resposta} [${e.item.fonte} · ${e.item.referencia}]`).join("\n")
      : ""
  ].filter(Boolean).join("\n\n");

  return {
    encontrou: true,
    resposta: texto,
    fontes: encontrados.map((r) => ({ fonte: r.item.fonte, referencia: r.item.referencia })),
    cota
  };
}

export function usandoApiIa(config = CONFIG) {
  return !config.modoDemo && !usandoVitrineDemo();
}

export async function obterCotaIa(config = CONFIG) {
  if (!usandoApiIa(config)) return lerUsoDemoLocal(100);
  return apiClient.get("/api/v1/ia/cota");
}

export async function perguntarAssistenteIa(dados, config = CONFIG) {
  const payload = montarPayloadPerguntaIa(dados);
  if (!usandoApiIa(config)) {
    return consultarBaseLocal(dados);
  }
  try {
    return await apiClient.post("/api/v1/ia/perguntar", payload);
  } catch (err) {
    if (err?.status === 429) {
      const msgReal = err?.data?.message || err?.data?.mensagem || "Cota mensal de perguntas do plano atingida.";
      const novoErro = new Error(msgReal);
      novoErro.status = 429;
      throw novoErro;
    }
    throw err;
  }
}

export async function listarDocumentosIa() {
  return apiClient.get("/api/admin/ia/documentos");
}

export async function criarDocumentoIa(doc) {
  return apiClient.post("/api/admin/ia/documentos", doc);
}

export async function desativarDocumentoIa(id) {
  return apiClient.patch(`/api/admin/ia/documentos/${id}/desativar`, {});
}
