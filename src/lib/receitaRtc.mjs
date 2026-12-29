/*
 * Regras de integração com a Calculadora RTC da Receita Federal (Regime Regular):
 * referência aberta em github.com/ReceitaFederal/calculadora-rtc-regime-regular
 * e alinhamento com Orprocon-Gestao-Financeira-React (src/lib/receitaRtc.mjs).
 *
 * Responsabilidades puras (sem DOM e sem rede):
 *  - extrair contexto da NF-e / NFC-e / NFS-e (data, UF, código IBGE do município, modelo);
 *  - montar OperacaoInput no esquema esperado pela Receita (incluindo alíquotas nominais >= 2027);
 *  - ler a resposta (ROC / observabilidade), incluindo gRed (pRedAliq / pAliqEfet) e memória de cálculo;
 *  - comparar destacado na nota × calculado pela Receita (tolerância R$ 0,01);
 *  - simular localmente a apuração (LC 214/2025) e a Base de Cálculo Unificada no modo demonstração.
 */

export const TOLERANCIA_RECEITA = 0.01;

const UF_POR_CODIGO = {
  11: "RO", 12: "AC", 13: "AM", 14: "RR", 15: "PA", 16: "AP", 17: "TO",
  21: "MA", 22: "PI", 23: "CE", 24: "RN", 25: "PB", 26: "PE", 27: "AL",
  28: "SE", 29: "BA", 31: "MG", 32: "ES", 33: "RJ", 35: "SP", 41: "PR",
  42: "SC", 43: "RS", 50: "MS", 51: "MT", 52: "GO", 53: "DF"
};

const soDig = (v) => String(v == null ? "" : v).replace(/\D/g, "");

const tag = (xml, nome) => {
  const m = new RegExp("<(?:[\\w-]+:)?" + nome + "\\b[^>]*>([^<]*)<", "i").exec(xml || "");
  return m ? m[1].trim() : "";
};

const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const s = typeof v === "number" ? String(v) : String(v).trim();
  const norm = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = parseFloat(norm);
  return Number.isNaN(n) ? null : n;
};

const arred = (n, casas = 2) => {
  const fator = 10 ** casas;
  return Math.round((Number(n) + Number.EPSILON) * fator) / fator;
};

/** Extrai metadados da nota (NF-e / NFC-e / NFS-e) necessários à Calculadora RTC. */
export function contextoNota(textoXml) {
  const xml = String(textoXml || "");
  const chaveAttr = /Id\s*=\s*"(?:NFe|CTe|NFSe)?(\d{44})"/i.exec(xml);
  const cUF = soDig(tag(xml, "cUF"));
  const municipio = soDig(tag(xml, "cMunFG") || tag(xml, "cMun") || tag(xml, "cLocPrestacao") || tag(xml, "cLocEmi"));
  return {
    chave: tag(xml, "chNFe") || (chaveAttr ? chaveAttr[1] : ""),
    dhEmi: tag(xml, "dhEmi") || tag(xml, "dEmi") || tag(xml, "dhProc"),
    modelo: soDig(tag(xml, "mod")),
    municipio,
    uf: UF_POR_CODIGO[Number(cUF)] || tag(xml, "UF").toUpperCase().slice(0, 2)
  };
}

/** Data/hora no formato ISO com fuso exigido pela Receita (dhFatoGerador). */
export function dataHoraReceita(v) {
  const s = String(v || "").trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(s)) {
    return s.length === 22 ? s.slice(0, 16) + ":00" + s.slice(16) : s;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s + "T12:00:00-03:00";
  return "";
}

/** Normaliza alíquotas nominais (>= 2027), devolvendo objeto válido ou null. */
function extrairAliquotasNominais(fonte) {
  if (!fonte || typeof fonte !== "object") return null;
  const cbs = num(fonte.cbs);
  const ibsEstadual = num(fonte.ibsEstadual ?? fonte.ibsUf);
  const ibsMunicipal = num(fonte.ibsMunicipal ?? fonte.ibsMun);
  if (cbs === null || ibsEstadual === null || ibsMunicipal === null) return null;
  return { cbs, ibsEstadual, ibsMunicipal };
}

/**
 * Monta OperacaoInput para UMA nota no formato da Calculadora RTC da Receita Federal.
 * Devolve { operacao, enviados: [nItem], fora: [{ nItem, motivo }], erro }.
 */
export function montarOperacao(itens, ctx, idOperacao) {
  const fora = [];
  const dh = dataHoraReceita(ctx && ctx.dhEmi);
  const municipio = Number(soDig(ctx && ctx.municipio));
  if (!dh) return { operacao: null, enviados: [], fora: [], erro: "Data de emissão da nota não encontrada." };
  const ano = Number(dh.slice(0, 4));
  const aliquotasCtx = extrairAliquotasNominais(ctx && ctx.aliquotasNominais);

  if (ano >= 2027 && !aliquotasCtx && !(itens || []).every((it) => extrairAliquotasNominais(it && it.aliquotasNominais))) {
    return {
      operacao: null,
      enviados: [],
      fora: [],
      erro: "A partir de 2027 a calculadora exige o envio de alíquotas nominais (CBS, IBS Estadual e IBS Municipal)."
    };
  }
  if (!municipio) {
    return { operacao: null, enviados: [], fora: [], erro: "Município do fato gerador (cMunFG) não encontrado na nota." };
  }

  const lista = [];
  for (const r of itens || []) {
    const nItem = Number(r.nItem || lista.length + 1);
    if (r.found === false) {
      fora.push({ nItem, motivo: "Item sem grupo IBS/CBS: não há o que conferir." });
      continue;
    }
    if (!r.cst || !r.cClassTrib) {
      fora.push({ nItem, motivo: "Sem CST ou cClassTrib: a calculadora precisa dos dois." });
      continue;
    }
    const base = num(r.bc) ?? num(r.vProd);
    if (base === null) {
      fora.push({ nItem, motivo: "Sem base de cálculo nem valor do produto." });
      continue;
    }

    const item = {
      numero: nItem,
      cst: soDig(r.cst).padStart(3, "0"),
      cClassTrib: soDig(r.cClassTrib).padStart(6, "0"),
      baseCalculo: arred(base)
    };
    const ncmDig = soDig(r.ncm);
    const nbsDig = soDig(r.nbs);
    if (ncmDig) item.ncm = ncmDig;
    else if (nbsDig) item.nbs = nbsDig;

    const q = num(r.qCom);
    item.quantidade = q === null ? 1 : q;
    item.unidade = String(r.unidade || "UN").trim() || "UN";

    if (ano >= 2027) {
      item.aliquotasNominais = extrairAliquotasNominais(r.aliquotasNominais) || aliquotasCtx;
    }

    lista.push(item);
  }

  if (!lista.length) {
    return { operacao: null, enviados: [], fora, erro: fora.length ? "Nenhum item da nota pode ser calculado." : "Nota sem itens." };
  }

  const operacao = {
    id: String(idOperacao || (ctx && ctx.chave) || "nota").slice(0, 60),
    versao: "1.0.0",
    dhFatoGerador: dh,
    municipio,
    itens: lista
  };
  if (ctx && ctx.uf) operacao.uf = String(ctx.uf).trim().toUpperCase().slice(0, 2);
  if (ctx && /^(55|65)$/.test(String(ctx.modelo || ""))) operacao.tpDoc = Number(ctx.modelo);

  return { operacao, enviados: lista.map((i) => i.numero), fora, erro: null };
}

/** Acesso case-insensitive a propriedades do JSON da Receita (IBSCBS, gIBSCBS, vCBS, ...). */
function pega(obj, nome) {
  if (!obj || typeof obj !== "object") return undefined;
  if (nome in obj) return obj[nome];
  const k = Object.keys(obj).find((x) => x.toLowerCase() === nome.toLowerCase());
  return k === undefined ? undefined : obj[k];
}

const reducao = (g) => {
  const r = pega(g, "gRed");
  return r ? { pRedAliq: num(pega(r, "pRedAliq")), pAliqEfet: num(pega(r, "pAliqEfet")) } : null;
};

/** Converte resposta ROC/observabilidade da Receita → { [nItem]: { ... } }. */
export function lerResultado(roc) {
  const saida = {};
  for (const obj of pega(roc, "objetos") || []) {
    const nObj = Number(pega(obj, "nObj"));
    const estadoItem = pega(obj, "estadoItem") || null;
    const erros = Array.isArray(pega(obj, "erros")) ? pega(obj, "erros") : [];
    const ibscbs = pega(pega(obj, "tribCalc"), "IBSCBS");
    const g = pega(ibscbs, "gIBSCBS");

    if (!g) {
      saida[nObj] = {
        cst: pega(ibscbs, "CST") || null,
        cClassTrib: pega(ibscbs, "cClassTrib") || null,
        semGrupo: true,
        estadoItem,
        erros,
        simulado: !!pega(obj, "calculoSimulado") || estadoItem === "CALCULO_SIMULADO"
      };
      continue;
    }

    const uf = pega(g, "gIBSUF");
    const mun = pega(g, "gIBSMun");
    const cbs = pega(g, "gCBS");
    saida[nObj] = {
      cst: pega(ibscbs, "CST") || null,
      cClassTrib: pega(ibscbs, "cClassTrib") || null,
      vBC: num(pega(g, "vBC")),
      pIbsUf: num(pega(uf, "pIBSUF") ?? pega(uf, "pIBS")),
      vIbsUf: num(pega(uf, "vIBSUF") ?? pega(uf, "vIBS")),
      redUf: reducao(uf),
      pIbsMun: num(pega(mun, "pIBSMun") ?? pega(mun, "pIBS")),
      vIbsMun: num(pega(mun, "vIBSMun") ?? pega(mun, "vIBS")),
      redMun: reducao(mun),
      vIbs: num(pega(g, "vIBS")),
      pCbs: num(pega(cbs, "pCBS")),
      vCbs: num(pega(cbs, "vCBS")),
      redCbs: reducao(cbs),
      memoria: [pega(cbs, "memoriaCalculo"), pega(uf, "memoriaCalculo"), pega(mun, "memoriaCalculo"), pega(g, "memoriaCalculo")].filter(Boolean),
      estadoItem,
      erros,
      simulado: !!pega(obj, "calculoSimulado") || estadoItem === "CALCULO_SIMULADO"
    };
  }
  return saida;
}

/** Compara destacado na nota × calculado pela Receita (tolerância R$ 0,01). */
export function compararComReceita(row, calc) {
  if (!calc) return { nivel: "sem", msgs: ["A Receita não devolveu cálculo para este item."] };
  if (calc.estadoItem === "INCONSISTENCIA_ENTRADA" && calc.erros && calc.erros.length) {
    return {
      nivel: "erro",
      msgs: calc.erros.map((e) => [e.code, e.detail || e.title].filter(Boolean).join(": "))
    };
  }
  if (calc.semGrupo) return { nivel: "ok", msgs: [] };

  const msgs = [];
  const moeda = (n) => (n === null || n === undefined ? "—" : "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const confere = (rotulo, nota, receita) => {
    if (receita === null || receita === undefined) return;
    const v = nota === null || nota === undefined ? 0 : nota;
    if (Math.abs(v - receita) > TOLERANCIA_RECEITA) {
      msgs.push(rotulo + ": na nota " + moeda(nota) + ", pela Receita " + moeda(receita) + ".");
    }
  };

  confere("CBS", num(row.vCbs), calc.vCbs);
  confere("IBS-UF", num(row.vIbsUf), calc.vIbsUf);
  confere("IBS-Município", num(row.vIbsMun), calc.vIbsMun);
  if (calc.vBC !== null && num(row.bc) !== null && Math.abs(num(row.bc) - calc.vBC) > TOLERANCIA_RECEITA) {
    msgs.push("Base de cálculo: na nota " + moeda(num(row.bc)) + ", pela Receita " + moeda(calc.vBC) + ".");
  }
  return { nivel: msgs.length ? "erro" : "ok", msgs };
}

/** Mensagem legível de um erro da Receita (corpo JSON ou texto). */
export function mensagemErro(corpo) {
  if (!corpo) return "A Receita recusou a operação.";
  let d = corpo;
  if (typeof corpo === "string") {
    try { d = JSON.parse(corpo); } catch (e) { return corpo.slice(0, 300); }
  }
  const partes = [];
  const junta = (o) => {
    if (!o || typeof o !== "object") return;
    for (const k of ["userMessage", "mensagem", "message", "detail", "titulo", "title"]) {
      const v = pega(o, k);
      if (typeof v === "string" && v && !partes.includes(v)) partes.push(v);
    }
  };
  junta(d);
  for (const k of ["objects", "objetos", "erros", "errors", "violacoes"]) {
    const l = pega(d, k);
    if (Array.isArray(l)) l.forEach(junta);
  }
  return partes.length ? partes.join(" · ").slice(0, 500) : "A Receita recusou a operação.";
}

/** Formata versão da Calculadora RTC para exibição na interface. */
export function textoVersao(v) {
  if (!v) return "";
  const status = pega(v, "statusServico") || pega(v, "status");
  if (status === "OFFLINE") return "Calculadora RTC da Receita Federal indisponível no momento";
  if (status === "LOCAL_NAO_OFICIAL") return "Simulação local pelas regras da LC 214/2025 (sem conexão com a Receita)";
  const db = pega(v, "versaoDb") || pega(v, "versaoRegras");
  const data = pega(v, "dataVersaoDb") || pega(v, "dataAtualizacao");
  const app = String(pega(v, "versaoApp") || pega(v, "versaoMotor") || "").replace(/-.*$/, "");
  const dataBr = /^\d{4}-\d{2}-\d{2}/.test(data || "") ? data.slice(8, 10) + "/" + data.slice(5, 7) + "/" + data.slice(0, 4) : "";
  return "Regras da Receita: " + (db || "?") + (dataBr ? " de " + dataBr : "") + (app ? " (calculadora " + app + ")" : "");
}

import { TABELA_CLASSTRIB, META_CLASSTRIB } from "./cClassTribTabela.mjs";

const CLASSTRIB_V180_MAP = Object.fromEntries(TABELA_CLASSTRIB.map((c) => [c.cClassTrib, c]));

/** Regras de redução por CST/cClassTrib + tabela oficial IT 2025.002 v1.80 para simulação local offline. */
const REDUCAO_POR_CLASSTRIB = Object.assign(
  Object.fromEntries(
    TABELA_CLASSTRIB.filter((c) => Number(c.pRedCBS || c.pRedIBS || 0) > 0).map((c) => [
      c.cClassTrib,
      { ibs: Number(c.pRedIBS || 0), cbs: Number(c.pRedCBS || 0) }
    ])
  ),
  { "200001": { ibs: 60, cbs: 60 } } // Redução padrão de 60% em exemplos legado
);

const CSTS_SEM_TRIBUTACAO = new Set(["400", "410", "510", "550", "620", "800", "810", "811", "820", "830"]);

/**
 * Simula localmente uma OperacaoInput com as mesmas regras da LC 214/2025 e schema ROC da Receita.
 * Usado apenas no modo demonstração ou quando explicitamente solicitado como simulação local.
 */
export function simularOperacaoLocal(operacao, refLc214 = null) {
  const ano = Number(String(operacao?.dhFatoGerador || "2026").slice(0, 4)) || 2026;
  const modeloDoc = operacao?.tpDoc ? String(operacao.tpDoc).trim() : String(operacao?.modeloDocumento || "").trim();
  const objetos = [];

  for (const it of operacao?.itens || []) {
    const cst = soDig(it.cst).padStart(3, "0");
    const cClassTrib = soDig(it.cClassTrib).padStart(6, "0");

    if (cst && cClassTrib && cClassTrib.slice(0, 3) !== cst) {
      objetos.push({
        nObj: it.numero,
        estadoItem: "INCONSISTENCIA_ENTRADA",
        erros: [{
          code: "REG-CST",
          title: "cClassTrib incompatível com o CST",
          pointer: "#/itens/" + it.numero + "/cClassTrib",
          detail: "cClassTrib " + cClassTrib + " não pertence ao CST " + cst + " (os 3 primeiros dígitos devem ser o CST)."
        }]
      });
      continue;
    }

    const regV180 = CLASSTRIB_V180_MAP[cClassTrib];
    if (regV180 && (modeloDoc === "65" || modeloDoc === "55")) {
      const permitido = modeloDoc === "65" ? regV180.indNFCe : regV180.indNFe;
      if (!permitido) {
        const rot = modeloDoc === "65" ? "NFC-e (mod. 65)" : "NF-e (mod. 55)";
        objetos.push({
          nObj: it.numero,
          estadoItem: "INCONSISTENCIA_ENTRADA",
          erros: [{
            code: "REG-MOD",
            title: "cClassTrib incompatível com o modelo do documento",
            pointer: "#/itens/" + it.numero + "/cClassTrib",
            detail: `cClassTrib ${cClassTrib} incompatível com o modelo ${rot} pela tabela v${META_CLASSTRIB.versao} (IT ${META_CLASSTRIB.informeTecnico}).`
          }]
        });
        continue;
      }
    }

    if (refLc214 && it.ncm) {
      const n = soDig(it.ncm);
      let refItem = null;
      for (let k = n.length; k >= 2; k--) {
        if (refLc214[n.slice(0, k)]) { refItem = refLc214[n.slice(0, k)]; break; }
      }
      if (refItem && refItem.cClassTrib && refItem.cClassTrib !== cClassTrib) {
        objetos.push({
          nObj: it.numero,
          estadoItem: "INCONSISTENCIA_ENTRADA",
          erros: [{
            code: "REG-011",
            title: "NCM vinculada a outra classificação na LC 214/2025",
            pointer: "#/itens/" + it.numero + "/ncm",
            detail: "NCM " + it.ncm + " tem enquadramento previsto em cClassTrib " + refItem.cClassTrib + " (" + (refItem.desc || "LC 214") + "), diferente de " + cClassTrib + "."
          }]
        });
        continue;
      }
    }

    if (CSTS_SEM_TRIBUTACAO.has(cst)) {
      objetos.push({
        nObj: it.numero,
        estadoItem: "CALCULO_SIMULADO",
        calculoSimulado: true,
        tribCalc: { IBSCBS: { CST: cst, cClassTrib } }
      });
      continue;
    }

    const aliqNom = ano >= 2027 && it.aliquotasNominais
      ? it.aliquotasNominais
      : { cbs: 0.90, ibsEstadual: 0.10, ibsMunicipal: 0.00 };

    let redCbs = 0;
    let redIbs = 0;
    if (cst === "200" || cst === "011" || cst === "515") {
      if (refLc214 && it.ncm) {
        const n = soDig(it.ncm);
        for (let k = n.length; k >= 2; k--) {
          if (refLc214[n.slice(0, k)]) {
            const v = Number(refLc214[n.slice(0, k)].reducao || 0);
            redCbs = v;
            redIbs = v;
            break;
          }
        }
      }
      if (!redCbs && !redIbs) {
        const entryRed = REDUCAO_POR_CLASSTRIB[cClassTrib];
        if (entryRed) {
          redCbs = entryRed.cbs;
          redIbs = entryRed.ibs;
        } else {
          redCbs = 60;
          redIbs = 60;
        }
      }
    }
    const red = Math.max(redCbs, redIbs);

    const bc = arred(it.baseCalculo || 0);
    const fatorCbs = 1 - redCbs / 100;
    const fatorIbs = 1 - redIbs / 100;
    const efCbs = arred(aliqNom.cbs * fatorCbs, 4);
    const efUf = arred(aliqNom.ibsEstadual * fatorIbs, 4);
    const efMun = arred(aliqNom.ibsMunicipal * fatorIbs, 4);

    const vCbs = arred(bc * efCbs / 100);
    const vUf = arred(bc * efUf / 100);
    const vMun = arred(bc * efMun / 100);
    const vIbs = arred(vUf + vMun);

    const bloco = (campoP, pNom, pEf, campoV, vVal, nome, redTrib) => {
      const g = { [campoP]: pNom.toFixed(2), [campoV]: vVal.toFixed(2) };
      if (redTrib > 0) g.gRed = { pRedAliq: redTrib.toFixed(2), pAliqEfet: pEf.toFixed(4) };
      g.memoriaCalculo = `${nome}: R$ ${bc.toFixed(2)} × ${pEf.toFixed(4)}%` + (redTrib > 0 ? ` (nominal ${pNom.toFixed(2)}% com redução de ${redTrib}%)` : "") + ` = R$ ${vVal.toFixed(2)}`;
      return g;
    };

    objetos.push({
      nObj: it.numero,
      estadoItem: "CALCULO_SIMULADO",
      calculoSimulado: true,
      tribCalc: {
        IBSCBS: {
          CST: cst,
          cClassTrib,
          gIBSCBS: {
            vBC: bc.toFixed(2),
            gIBSUF: bloco("pIBSUF", aliqNom.ibsEstadual, efUf, "vIBSUF", vUf, "IBS-UF", redIbs),
            gIBSMun: bloco("pIBSMun", aliqNom.ibsMunicipal, efMun, "vIBSMun", vMun, "IBS-Mun", redIbs),
            vIBS: vIbs.toFixed(2),
            gCBS: bloco("pCBS", aliqNom.cbs, efCbs, "vCBS", vCbs, "CBS", redCbs)
          }
        }
      }
    });
  }

  return { objetos, simulacaoLocal: true };
}

/**
 * Base de cálculo unificada (NF-e / NFC-e) conforme especificação da Receita Federal
 * (POST /calculadora/base-calculo/base-calculo-unificada).
 */
export function calcularBaseUnificada({
  anoFatoGerador = 2026,
  vProd = 0,
  vFrete = 0,
  vSeg = 0,
  vOutro = 0,
  vDesc = 0,
  vIS = 0,
  vPIS = 0,
  vCOFINS = 0,
  vICMS = 0,
  vFCP = 0
} = {}) {
  const ano = Number(anoFatoGerador) || 2026;
  const nVal = (x) => num(x) || 0;
  const prodBruto = nVal(vProd) + nVal(vFrete) + nVal(vSeg) + nVal(vOutro) - nVal(vDesc);
  const icms = nVal(vICMS);
  const fcp = nVal(vFCP);
  const is = nVal(vIS);
  const pis = nVal(vPIS);
  const cofins = nVal(vCOFINS);

  const avisos = [];
  let deducaoPisCofins = 0;
  if (ano === 2026) {
    deducaoPisCofins = pis + cofins;
  } else if (ano >= 2027) {
    if (pis > 0) avisos.push(`Campo vPIS não compõe as bases para o ano ${ano} (vigência 2026–2026) e foi ignorado no cálculo`);
    if (cofins > 0) avisos.push(`Campo vCOFINS não compõe as bases para o ano ${ano} (vigência 2026–2026) e foi ignorado no cálculo`);
  }

  const baseRG = Math.max(0, arred(prodBruto + is - icms - fcp - deducaoPisCofins));
  const baseIS = Math.max(0, arred(prodBruto - icms - fcp - deducaoPisCofins));
  const baseSN = Math.max(0, arred(prodBruto + is));

  return { anoFatoGerador: ano, baseRG, baseIS, baseSN, avisos };
}
