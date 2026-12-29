import { useState, useMemo, useEffect } from "react";
import BotaoAjuda from "../componentes/BotaoAjuda.jsx";
import {
  CSTS,
  brl,
  pct,
  calcular,
  conferir,
  itemManual,
  lerReferencia,
  lerXml,
  mesclarReferencias,
  referenciaDoNcm,
  auditarItemReforma,
  auditarLoteReforma,
  extrairItensDeDocumentosNotasync,
  gerarLoteReformaDemo,
  exportarDivergenciasCsv,
  CLASSIFICACOES_REFORMA,
  META_CLASSTRIB,
  buscarClassTrib
} from "../lib/ibsCbs.mjs";
import {
  compararComReceita,
  contextoNota,
  lerResultado,
  montarOperacao,
  simularOperacaoLocal,
  calcularBaseUnificada,
  textoVersao
} from "../lib/receitaRtc.mjs";
import {
  RECEITA_NO_SERVIDOR,
  calcularNaReceita,
  calcularBaseUnificadaNaReceita,
  versaoReceita
} from "../lib/receitaServidor.js";
import { carregarXlsx, carregarJsZip } from "../lib/leitores.js";
import { useAvisos } from "../componentes/Avisos.jsx";
import { Campo, Selo } from "../componentes/contabil/ui.jsx";
import ModalComparativoReforma from "../componentes/reforma/ModalComparativoReforma.jsx";
import PainelAuditoriaContinua from "../componentes/reforma/PainelAuditoriaContinua.jsx";
import IntegracaoSieg from "../componentes/reforma/IntegracaoSieg.jsx";
import apiClient from "../lib/apiClient.mjs";
import { CONFIG } from "../lib/config.js";
import { emSimulacaoLocal, useDadosExemplo } from "../lib/dadosDemo.js";

const CHAVE_REF = "ibscbs:referencia:v1";
const CHAVE_LOTES = "reforma:lotes_v1";
const CHAVE_NOTASYNC_DOCS = "notasync:documentos_v3";
const CHAVE_NOTASYNC_EMPRESAS = "notasync:empresas_v3";

export default function IbsCbs() {
  const { aviso } = useAvisos();
  const [dadosExemplo, , podeAlternarDemo] = useDadosExemplo();
  const [aba, setAba] = useState("continua"); // continua | receita | conferencia | consulta | calc | ref | lotes | sieg
  const [empresaContinuaAtiva, setEmpresaContinuaAtiva] = useState(null);

  // Versão da Calculadora RTC da Receita Federal
  const [versaoRtc, setVersaoRtc] = useState(() =>
    CONFIG.modoDemo
      ? "Simulação local LC 214/2025 (Modo Demonstração)"
      : "Consultando Calculadora RTC..."
  );
  const [versaoObj, setVersaoObj] = useState(null);
  const [loteAtualId, setLoteAtualId] = useState(null);

  // Origem dos dados na conferência: "notasync" ou "upload"
  const [origem, setOrigem] = useState("notasync");
  const [empresaSelecionada, setEmpresaSelecionada] = useState("");
  const [competenciaSelecionada, setCompetenciaSelecionada] = useState("");

  // Estado dos itens auditados (começa zerado; só carrega sementes se Dados de Exemplo estiver ligado)
  const [itensAuditados, setItensAuditados] = useState(() =>
    dadosExemplo ? gerarLoteReformaDemo().map((it) => ({ ...auditarItemReforma(it, null), _demo: true })) : []
  );
  const [contextosXml, setContextosXml] = useState({});
  const [receitaResultados, setReceitaResultados] = useState({});
  const [conferindoReceita, setConferindoReceita] = useState(false);

  const [arquivosProcessados, setArquivosProcessados] = useState([]);
  const [arrastando, setArrastando] = useState(false);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (dadosExemplo) {
      setItensAuditados((prev) =>
        prev.length > 0 ? prev : gerarLoteReformaDemo().map((it) => ({ ...auditarItemReforma(it, null), _demo: true }))
      );
    } else {
      setItensAuditados((prev) => prev.filter((it) => !it._demo));
      setReceitaResultados({});
    }
  }, [dadosExemplo]);

  // Filtros da tabela
  const [filtroSituacao, setFiltroSituacao] = useState("");
  const [busca, setBusca] = useState("");
  const [itemSelecionado, setItemSelecionado] = useState(null);
  const [modalAberta, setModalAberta] = useState(false);

  // Tabela de referência do escritório (NCM -> CST, cClassTrib, redução)
  const [referencia, setReferencia] = useState(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_REF);
      if (salvo) return JSON.parse(salvo);
    } catch (e) {}
    return null;
  });

  // Histórico de lotes
  const [lotesSalvos, setLotesSalvos] = useState(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_LOTES);
      if (salvo) return JSON.parse(salvo);
    } catch (e) {}
    return [];
  });

  // Salvar lotes no localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_LOTES, JSON.stringify(lotesSalvos));
    } catch (e) {}
  }, [lotesSalvos]);

  // Carregar versão da Calculadora RTC e lotes salvos da API
  useEffect(() => {
    if (CONFIG.modoDemo) return;
    let cancelado = false;
    versaoReceita()
      .then((v) => {
        if (cancelado || !v) return;
        setVersaoObj(v);
        setVersaoRtc(textoVersao(v) || "Calculadora RTC conectada");
      })
      .catch(() => {
        if (!cancelado) setVersaoRtc("Calculadora RTC da Receita indisponível no momento");
      });

    apiClient
      .get("/api/v1/reforma/conferir/lotes")
      .then((lista) => {
        if (!cancelado && Array.isArray(lista) && lista.length > 0) {
          setLotesSalvos(
            lista.map((l) => ({
              id: l.id,
              data: l.criadoEm,
              origem: l.origem || "NotaSync",
              totalItens: l.totalItens || 0,
              totalOk: l.totalOk || 0,
              totalDivergencias: l.totalDivergencias || 0,
              totalInvalidos: l.totalErros || 0,
              totalSemGrupo: l.totalSemDestaque || 0,
              diferencaTotal: 0,
              itens: [],
            }))
          );
        }
      })
      .catch(() => {});

    return () => {
      cancelado = true;
    };
  }, []);

  // Empresas disponíveis do NotaSync (zerado por padrão; exemplos apenas se Dados de Exemplo ligado)
  const empresasNotasync = useMemo(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_NOTASYNC_EMPRESAS);
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    if (!dadosExemplo) return [];
    return [
      { id: "emp-1", cnpj: "11222333000181", razaoSocial: "Mercado Modelo Ltda" },
      { id: "emp-2", cnpj: "22333444000192", razaoSocial: "Móveis & Decorações Sul Ltda" },
      { id: "emp-3", cnpj: "33444555000103", razaoSocial: "Farmácia Modelo Ltda" }
    ];
  }, [dadosExemplo]);

  // Gestão de Tabela de Referência
  function guardarRef(r) {
    setReferencia(r);
    try {
      if (r) localStorage.setItem(CHAVE_REF, JSON.stringify(r));
      else localStorage.removeItem(CHAVE_REF);
    } catch (e) {}
  }

  const carregarTabelaLc214 = async () => {
    const mod = await import("../lib/ibsLc214.json");
    return mod.default || mod;
  };

  async function aplicarLc214(completar = false) {
    try {
      setCarregando(true);
      const t = await carregarTabelaLc214();
      const r = lerReferencia([t.cabecalho].concat(t.linhas));
      if (completar && referencia) {
        const j = mesclarReferencias(r.itens, referencia.itens);
        guardarRef({
          itens: j.itens,
          total: j.total,
          arquivo: referencia.arquivo.replace(/ \+ LC 214.*$/, "") + " + LC 214/2025",
          em: new Date().toISOString(),
          lc214: true
        });
        aviso(`Tabela completada com a LC 214: ${j.daBase} NCM(s) novos adicionados.`);
      } else {
        guardarRef({
          itens: r.itens,
          total: r.total,
          arquivo: "LC 214/2025 (Anexos oficiais do Comitê Gestor)",
          em: new Date().toISOString(),
          lc214: true
        });
        aviso(`Tabela da LC 214 em uso: ${r.total} NCM(s) carregados.`);
      }
    } catch (err) {
      aviso("Erro ao carregar tabela da LC 214: " + (err.message || err));
    } finally {
      setCarregando(false);
    }
  }

  async function importarReferenciaXlsx(f) {
    try {
      const XLSX = await carregarXlsx();
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });
      const r = lerReferencia(linhas);
      if (!r.total) {
        aviso("Nenhum NCM válido encontrado na planilha.");
        return;
      }
      guardarRef({ itens: r.itens, total: r.total, arquivo: f.name, em: new Date().toISOString() });
      aviso(`Tabela de referência carregada: ${r.total} NCM(s).`);
    } catch (err) {
      aviso("Não foi possível ler a planilha: " + (err.message || err));
    }
  }

  // Auditoria a partir de documentos do NotaSync
  async function auditarNotasDoNotaSync() {
    setCarregando(true);
    if (!emSimulacaoLocal()) {
      try {
        const resp = await apiClient.post("/api/v1/reforma/conferir/notasync", {
          empresaId: empresaSelecionada || null,
          competencia: competenciaSelecionada || "",
        });
        if (resp && resp.id) {
          setLoteAtualId(resp.id);
          const itensPage = await apiClient.get(
            `/api/v1/reforma/conferir/lotes/${resp.id}/itens?size=200`
          );
          const lista = Array.isArray(itensPage)
            ? itensPage
            : itensPage?.content || [];
          if (lista.length > 0) {
            setItensAuditados(lista);
            aviso(`${lista.length} item(ns) auditados via Calculadora RTC.`);
            setCarregando(false);
            return;
          }
        }
      } catch (err) {
        aviso(`Aviso da API (${err.message}). Executando conferência local...`, "aviso");
      }
    }
    try {
      let docs = [];
      try {
        const salvo = localStorage.getItem(CHAVE_NOTASYNC_DOCS);
        if (salvo) docs = JSON.parse(salvo);
      } catch (e) {}

      // Filtra por empresa ou competência se selecionados
      if (empresaSelecionada) {
        const empCnpjLimpo = empresaSelecionada.replace(/\D/g, "");
        docs = docs.filter(
          (d) =>
            (d.cnpjEmitente || "").replace(/\D/g, "").includes(empCnpjLimpo) ||
            d.empresaId === empresaSelecionada
        );
      }
      if (competenciaSelecionada) {
        docs = docs.filter((d) => (d.dataEmissao || "").startsWith(competenciaSelecionada));
      }

      if (!docs.length) {
        if (dadosExemplo) {
          aviso("Nenhuma nota encontrada no NotaSync para os filtros selecionados. Carregando demonstração.");
          const demo = gerarLoteReformaDemo();
          const aud = demo.map((it) => ({ ...auditarItemReforma(it, referencia?.itens), _demo: true }));
          setItensAuditados(aud);
        } else {
          setItensAuditados([]);
          aviso("Nenhuma nota encontrada no NotaSync. Importe empresas/XMLs ou ative Dados demo no topo.");
        }
        return;
      }

      const itensExtraidos = extrairItensDeDocumentosNotasync(docs);
      const aud = itensExtraidos.map((it) => auditarItemReforma(it, referencia?.itens));
      setItensAuditados(aud);
      aviso(`${aud.length} item(ns) auditados a partir das notas sincronizadas do NotaSync.`);
    } catch (err) {
      aviso("Erro ao auditar notas do NotaSync: " + (err.message || err));
    } finally {
      setCarregando(false);
    }
  }

  // Upload e processamento de arquivos XML ou ZIP
  async function processarArquivos(lista) {
    const arquivos = Array.from(lista || []);
    if (!arquivos.length) return;

    setCarregando(true);
    const novosItens = [];
    const novosContextos = {};
    const logs = [];

    try {
      for (const f of arquivos) {
        const nome = f.name.toLowerCase();
        if (nome.endsWith(".zip")) {
          try {
            const JSZip = await carregarJsZip();
            const zip = await JSZip.loadAsync(await f.arrayBuffer());
            let countXml = 0;
            for (const [caminho, zipEntry] of Object.entries(zip.files)) {
              if (!zipEntry.dir && caminho.toLowerCase().endsWith(".xml")) {
                const texto = await zipEntry.async("string");
                const res = lerXml(texto, zipEntry.name);
                if (res.itens && res.itens.length > 0) {
                  countXml++;
                  novosContextos[zipEntry.name] = contextoNota(texto);
                  novosItens.push(...res.itens);
                }
              }
            }
            logs.push({ nome: f.name, ok: countXml > 0, texto: `${countXml} XMLs processados do arquivo ZIP` });
          } catch (zipErr) {
            logs.push({ nome: f.name, ok: false, texto: "Erro ao descompactar ZIP: " + zipErr.message });
          }
        } else if (nome.endsWith(".xml")) {
          try {
            const texto = await f.text();
            const res = lerXml(texto, f.name);
            if (res.itens && res.itens.length > 0) {
              novosContextos[f.name] = contextoNota(texto);
              novosItens.push(...res.itens);
              logs.push({ nome: f.name, ok: true, texto: `${res.itens.length} item(ns) lidos` });
            } else {
              logs.push({ nome: f.name, ok: false, texto: res.erro || "Sem itens válidos" });
            }
          } catch (xmlErr) {
            logs.push({ nome: f.name, ok: false, texto: "Erro ao ler XML: " + xmlErr.message });
          }
        }
      }

      if (novosItens.length > 0) {
        const auditados = novosItens.map((it) => auditarItemReforma(it, referencia?.itens));
        setItensAuditados(auditados);
        setContextosXml((prev) => ({ ...prev, ...novosContextos }));
        setReceitaResultados({});
        setArquivosProcessados(logs);
        aviso(`Auditoria concluída: ${auditados.length} item(ns) processados.`);
      } else {
        setArquivosProcessados(logs);
        aviso("Nenhum item válido pôde ser extraído dos arquivos enviados.");
      }
    } catch (err) {
      aviso("Erro no processamento dos arquivos: " + (err.message || err));
    } finally {
      setCarregando(false);
    }
  }

  // Carregar demonstração
  function carregarDemo() {
    const demo = gerarLoteReformaDemo();
    const aud = demo.map((it) => auditarItemReforma(it, referencia?.itens));
    const ctxDemo = {};
    demo.forEach((it) => {
      ctxDemo[it.doc] = {
        chave: it.chaveNfe || "",
        dhEmi: it.dataEmissao || "2026-02-15",
        modelo: it.doc.startsWith("NFC") ? "65" : "55",
        municipio: "4218707",
        uf: "SC"
      };
    });
    setItensAuditados(aud);
    setContextosXml(ctxDemo);
    setReceitaResultados({});
    setArquivosProcessados([{ nome: "Lote Demonstração (Cenários 2026)", ok: true, texto: "6 itens com múltiplos cenários" }]);
    aviso("Lote de demonstração da Reforma Tributária carregado.");
  }

  // Conferência direta com as regras da Calculadora RTC da Receita Federal
  async function conferirLoteComReceita() {
    if (!itensAuditados.length) return;
    setConferindoReceita(true);
    try {
      const porDoc = new Map();
      itensAuditados.forEach((r) => {
        if (!porDoc.has(r.doc)) porDoc.set(r.doc, []);
        porDoc.get(r.doc).push(r);
      });

      const novosRes = {};
      let docsConferidos = 0;
      let falhas = 0;

      for (const [doc, lista] of porDoc) {
        const ctx = contextosXml[doc] || {
          dhEmi: lista[0]?.dataEmissao || "2026-06-01",
          municipio: "4218707",
          uf: "SC",
          modelo: "55",
          chave: lista[0]?.chaveNfe || doc
        };

        const itensNormalizados = lista.map((r) => ({
          ...r,
          cst: r.cst ?? (r.cstInformado !== "—" ? r.cstInformado : ""),
          cClassTrib: r.cClassTrib ?? (r.cClassTribInformado !== "—" ? r.cClassTribInformado : ""),
          vCbs: r.vCbs ?? r.cbsDestacada,
          vIbsUf: r.vIbsUf ?? r.ibsUfDestacado,
          vIbsMun: r.vIbsMun ?? r.ibsMunDestacado,
          found: r.classificacao !== "SEM_GRUPO_IBSCBS" && r.found !== false
        }));

        const m = montarOperacao(itensNormalizados, ctx, ctx.chave || doc);
        const marcarSem = (msg) => {
          itensNormalizados.forEach((r) => {
            novosRes[r.doc + "#" + r.nItem] = { nivel: "sem", msgs: [msg] };
          });
        };
        if (m.erro || !m.operacao) {
          marcarSem(m.erro || "Nota sem campos mínimos para envio à Calculadora RTC.");
          continue;
        }

        try {
          const roc = RECEITA_NO_SERVIDOR
            ? await calcularNaReceita(m.operacao)
            : simularOperacaoLocal(m.operacao, referencia?.itens);
          const mapa = lerResultado(roc);
          docsConferidos++;
          itensNormalizados.forEach((r) => {
            const n = Number(r.nItem);
            const fora = m.fora.find((f) => f.nItem === n);
            novosRes[r.doc + "#" + r.nItem] = fora
              ? { nivel: "sem", msgs: [fora.motivo] }
              : Object.assign(compararComReceita(r, mapa[n]), { calc: mapa[n] });
          });
        } catch (err) {
          falhas++;
          marcarSem(err.message || "Falha ao calcular nota na Calculadora RTC.");
        }
      }

      setReceitaResultados(novosRes);
      aviso(
        RECEITA_NO_SERVIDOR
          ? `${docsConferidos} documento(s) conferido(s) na Calculadora RTC` + (falhas ? ` (${falhas} falha(s))` : ".")
          : `${docsConferidos} documento(s) simulado(s) localmente pelas regras da LC 214/2025 (modo demonstração).`
      );
    } finally {
      setConferindoReceita(false);
    }
  }

  // Salvar lote no histórico
  function salvarLoteNoHistorico() {
    if (!itensAuditados.length) return;
    const novoLote = {
      id: "lote-" + Date.now(),
      data: new Date().toISOString(),
      origem: origem === "notasync" ? "NotaSync" : "Upload XML/ZIP",
      totalItens: metricas.totalItens,
      totalOk: metricas.totalOk,
      totalDivergencias: metricas.totalDivergencias,
      totalInvalidos: metricas.totalInvalidos,
      totalSemGrupo: metricas.totalSemGrupo,
      diferencaTotal: metricas.valorTotalDiferencas,
      itens: itensAuditados
    };
    setLotesSalvos([novoLote, ...lotesSalvos]);
    aviso("Lote salvo no histórico de auditorias.");
  }

  // Exportar relatório em CSV/Excel
  async function baixarPlanilhaDivergencias() {
    if (!itensAuditados.length) {
      aviso("Não há itens no lote para exportar.");
      return;
    }
    if (!emSimulacaoLocal() && loteAtualId) {
      try {
        await apiClient.downloadStream(
          `/api/v1/reforma/conferir/lotes/${loteAtualId}/exportar-csv`,
          `divergencias_reforma_${loteAtualId}.csv`
        );
        aviso("Planilha de divergências baixada via API.");
        return;
      } catch (err) {
        aviso(`Aviso da API (${err.message}). Gerando no navegador...`, "aviso");
      }
    }
    const csvContent = exportarDivergenciasCsv(itensAuditados, "lote_reforma");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `divergencias_reforma_ibs_cbs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    aviso("Planilha de divergências gerada com sucesso!");
  }

  // Métricas do Lote
  const metricas = useMemo(() => {
    return auditarLoteReforma(itensAuditados, referencia?.itens).totais;
  }, [itensAuditados, referencia]);

  // Itens filtrados para a tabela
  const itensVisiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itensAuditados.filter((it) => {
      if (filtroSituacao && it.classificacao !== filtroSituacao) return false;
      if (q) {
        const bateuDesc = (it.desc || "").toLowerCase().includes(q);
        const bateuNcm = (it.ncm || "").includes(q);
        const bateuCod = (it.cProd || "").toLowerCase().includes(q);
        const bateuNota = String(it.nfNumber || "").includes(q);
        const bateuDoc = (it.doc || "").toLowerCase().includes(q);
        const bateuEmp = (it.empresaNome || "").toLowerCase().includes(q);
        if (!bateuDesc && !bateuNcm && !bateuCod && !bateuNota && !bateuDoc && !bateuEmp) return false;
      }
      return true;
    });
  }, [itensAuditados, filtroSituacao, busca]);

  const abrirEmpresaContinua = async (emp) => {
    setEmpresaContinuaAtiva(emp);
    setEmpresaSelecionada(emp.empresaId || emp.cnpj);

    if (!emSimulacaoLocal() && emp.loteId) {
      try {
        setCarregando(true);
        const res = await apiClient.get(`/api/v1/reforma/conferir/lotes/${emp.loteId}/itens`);
        const lista = res?.content || (Array.isArray(res) ? res : []);
        if (lista.length > 0) {
          setItensAuditados(lista.map((it) => ({
            id: it.id,
            doc: it.numeroNota ? `NF-e ${it.numeroNota}` : it.chaveNfe?.slice(25, 34) || "Doc",
            nfNumber: it.numeroNota,
            chaveNfe: it.chaveNfe,
            empresaNome: emp.razaoSocial,
            nItem: it.nItem,
            cProd: it.codigoProduto,
            desc: it.descricao,
            ncm: it.ncm,
            cfop: it.cfop,
            vProd: it.valorItem,
            bc: it.baseCalculo,
            cstInformado: it.cstInformado,
            cClassTribInformado: it.cClassTrib,
            cbsDestacada: it.cbsDestacado,
            ibsUfDestacado: it.ibsUfDestacado,
            ibsMunDestacado: it.ibsMunDestacado,
            totDestacado: (it.cbsDestacado || 0) + (it.ibsUfDestacado || 0) + (it.ibsMunDestacado || 0),
            cstOficial: it.cstCalculado,
            cClassTribOficial: it.cClassTrib,
            reducaoOficial: 0,
            cbsCalculada: it.cbsCalculado,
            ibsUfCalculado: it.ibsUfCalculado,
            ibsMunCalculado: it.ibsMunCalculado,
            totOficial: (it.cbsCalculado || 0) + (it.ibsUfCalculado || 0) + (it.ibsMunCalculado || 0),
            difTotal: it.diferencaTotal,
            classificacao: it.classificacao,
            motivoDivergencia: it.motivoDivergencia,
            acaoRecomendada: it.classificacao === "OK" ? "Nenhuma ação necessária" : "Ajustar cadastro tributário no ERP",
            memoriaCalculo: it.memoriaCalculo,
            fundamentacaoLegal: it.fundamentacaoLegal,
            enquadramentoValido: it.classificacao !== "ENQUADRAMENTO_INVALIDO"
          })));
          setLoteAtualId(emp.loteId);
          setAba("conferencia");
          aviso(`Itens da empresa ${emp.razaoSocial} abertos para conferência detalhada.`);
          return;
        }
      } catch (e) {
      } finally {
        setCarregando(false);
      }
    }

    // Modo demonstração ou fallback
    const demo = gerarLoteReformaDemo();
    setItensAuditados(demo.map((it) => ({
      ...auditarItemReforma(it, referencia),
      empresaNome: emp.razaoSocial
    })));
    setAba("conferencia");
    aviso(`Itens auditados de ${emp.razaoSocial} abertos para conferência.`);
  };

  return (
    <div className="space-y-4">
      {/* Aviso Legal Fixo de 2026 */}
      <div className="rounded-xl border border-brand/40 bg-brand-soft/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-credit animate-pulse" />
            <strong className="text-ink">Reforma Tributária (LC 214/2025): Auditoria IBS/CBS & Motor RTC</strong>
            <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-semibold text-brand border border-line">
              {versaoRtc}
            </span>
            <BotaoAjuda categoria="auditor-ibs-cbs" titulo="Ajuda sobre o Auditor IBS/CBS" />
          </div>
          <p className="text-muted leading-relaxed text-[12.5px]">
            Em 2026 as alíquotas de IBS/CBS são de teste (fase de transição da LC 214/2025); esta conferência serve para auditar cadastros de produtos e parametrizações tributárias antes do início da cobrança definitiva.
          </p>
        </div>
      </div>

      {/* Navegação entre Abas */}
      <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5" role="tablist">
        {[
          ["continua", "Auditoria Contínua (Diária)"],
          ["conferencia", "Conferência Manual (Lote / Upload)"],
          ["receita", "Calculadora da Receita (RTC)"],
          ["consulta", "Consulta Reforma (cClassTrib & NCM)"],
          ["calc", "Calculadora Avulsa"],
          ["ref", "Tabela CST (SVRS)"],
          ["lotes", `Lotes Salvos (${lotesSalvos.length})`],
          ["sieg", "Integração SIEG"]
        ].map(([id, nome]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={"rounded-md px-3 py-1.5 text-[13px] " + (aba === id ? "bg-brand-soft text-brand font-semibold" : "text-ink-2 hover:text-ink")}
          >
            {nome}
          </button>
        ))}
      </div>

      {/* ABA 0: AUDITORIA CONTÍNUA (DIÁRIA) */}
      {aba === "continua" && (
        <PainelAuditoriaContinua
          aoAbrirEmpresa={abrirEmpresaContinua}
          aoAbrirSieg={() => setAba("sieg")}
        />
      )}

      {/* ABA 1: CONFERÊNCIA EM LOTE */}
      {aba === "conferencia" && (
        <div className="space-y-4">
          {/* Alerta de Empresa Ativa vinda da Auditoria Contínua */}
          {empresaContinuaAtiva && (
            <div className="bg-brand-soft border border-brand/20 p-3 rounded-lg flex items-center justify-between gap-3 text-[13px]">
              <div>
                <span className="text-muted block text-[11px] uppercase font-bold">Detalhamento da Empresa</span>
                <strong className="text-brand font-semibold text-[14.5px]">{empresaContinuaAtiva.razaoSocial}</strong>
                <span className="text-muted font-mono ml-2 text-[12px]">({empresaContinuaAtiva.cnpj})</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmpresaContinuaAtiva(null);
                  setAba("continua");
                }}
                className="botao-secundario text-[12px] px-3 py-1.5 bg-surface shadow-sm hover:text-brand"
              >
                ← Voltar à Auditoria Contínua
              </button>
            </div>
          )}

          {/* Seletor de Origem e Ações Rápidas */}
          <section className="cartao p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div>
                <strong className="block text-[14.5px]">Origem dos Documentos para Auditoria</strong>
                <span className="text-[12.5px] text-muted">Audite notas sincronizadas do NotaSync ou envie arquivos XML/ZIP do computador.</span>
              </div>
              <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
                <button
                  type="button"
                  onClick={() => setOrigem("notasync")}
                  className={"px-3 py-1 text-[12.5px] rounded-md font-medium " + (origem === "notasync" ? "bg-surface shadow text-brand font-semibold" : "text-muted hover:text-ink")}
                >
                  Notas do NotaSync
                </button>
                <button
                  type="button"
                  onClick={() => setOrigem("upload")}
                  className={"px-3 py-1 text-[12.5px] rounded-md font-medium " + (origem === "upload" ? "bg-surface shadow text-brand font-semibold" : "text-muted hover:text-ink")}
                >
                  Enviar XMLs ou ZIP
                </button>
              </div>
            </div>

            {/* Painel de Origem: NotaSync */}
            {origem === "notasync" ? (
              <div className="flex flex-wrap items-end gap-3 pt-1">
                <Campo rotulo="Empresa Monitorada (NotaSync)" id="filtro-emp" className="flex-1 min-w-[220px]">
                  <select
                    id="filtro-emp"
                    value={empresaSelecionada}
                    onChange={(e) => setEmpresaSelecionada(e.target.value)}
                    className="w-full"
                  >
                    <option value="">Todas as empresas com notas sincronizadas</option>
                    {empresasNotasync.map((emp) => (
                      <option key={emp.id} value={emp.cnpj || emp.id}>
                        {emp.razaoSocial} ({emp.cnpj})
                      </option>
                    ))}
                  </select>
                </Campo>

                <Campo rotulo="Competência" id="filtro-comp" className="w-[160px]">
                  <input
                    id="filtro-comp"
                    type="month"
                    value={competenciaSelecionada}
                    onChange={(e) => setCompetenciaSelecionada(e.target.value)}
                  />
                </Campo>

                <button
                  type="button"
                  className="btn-primario btn-sm h-[38px] px-4 font-semibold text-[13px]"
                  onClick={auditarNotasDoNotaSync}
                  disabled={carregando}
                >
                  {carregando ? "Auditando..." : "Auditar Notas Sincronizadas"}
                </button>
                {podeAlternarDemo && (
                  <button
                    type="button"
                    className="btn-fantasma btn-sm h-[38px] text-[13px]"
                    onClick={carregarDemo}
                  >
                    Carregar Demonstração (Cenários 2026)
                  </button>
                )}
              </div>
            ) : (
              /* Painel de Origem: Upload XML / ZIP */
              <div
                onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                onDragLeave={() => setArrastando(false)}
                onDrop={(e) => { e.preventDefault(); setArrastando(false); processarArquivos(e.dataTransfer.files); }}
              >
                <label className={"block cursor-pointer rounded-xl border-2 border-dashed px-6 py-6 text-center transition-colors " + (arrastando ? "border-brand bg-brand-soft" : "border-line-strong bg-surface-2 hover:border-brand-fill")}>
                  <input
                    type="file"
                    hidden
                    multiple
                    accept=".xml,.zip"
                    onChange={(e) => { processarArquivos(e.target.files); e.target.value = ""; }}
                  />
                  <strong className="block text-[14.5px] text-ink">Arraste arquivos .xml de NF-e/NFC-e ou um arquivo .zip aqui</strong>
                  <span className="text-[12.5px] text-muted block mt-0.5">
                    Os arquivos são processados com isolamento seguro no navegador e auditados pelo motor RTC da LC 214/2025.
                  </span>
                </label>
              </div>
            )}

            {/* Configuração da Tabela de Referência da Equipe Fiscal */}
            <div className="rounded-lg bg-surface-2 p-3 border border-line flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
              <div>
                <strong className="text-ink">Tabela de Enquadramento Legal da LC 214/2025:</strong>{" "}
                <span className="text-muted">
                  {referencia
                    ? `${referencia.total} NCM(s) carregados de "${referencia.arquivo}".`
                    : "Usando regras gerais da LC 214/2025 (CBS 0,90% e IBS UF 0,10%). Ative a tabela de referência de mercadorias para enquadramentos de alíquota zero e redução."}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!referencia && (
                  <button type="button" className="btn-primario btn-sm text-[12px]" onClick={() => aplicarLc214(false)}>
                    Ativar Tabela Completa da LC 214
                  </button>
                )}
                {referencia && !referencia.lc214 && (
                  <button type="button" className="btn-contorno btn-sm text-[12px]" onClick={() => aplicarLc214(true)}>
                    Completar com a LC 214
                  </button>
                )}
                <label className="btn-contorno btn-sm text-[12px] cursor-pointer">
                  <input
                    type="file"
                    hidden
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => { if (e.target.files[0]) importarReferenciaXlsx(e.target.files[0]); e.target.value = ""; }}
                  />
                  {referencia ? "Trocar Planilha Fiscal" : "Importar Planilha do Escritório"}
                </label>
                {referencia && (
                  <button type="button" className="btn-fantasma btn-sm text-[12px] text-debit" onClick={() => guardarRef(null)}>
                    Tirar
                  </button>
                )}
              </div>
            </div>

            {arquivosProcessados.length > 0 && (
              <ul className="text-[12px] space-y-0.5">
                {arquivosProcessados.map((a, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="truncate">{a.nome}</span>
                    <span className={a.ok ? "text-credit font-medium" : "text-debit font-medium"}>· {a.texto}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Cards de Métricas e Indicadores do Lote */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="cartao p-3.5 space-y-1">
              <span className="text-[11.5px] uppercase tracking-wide text-muted font-medium">Total de Itens</span>
              <div className="text-[20px] font-bold tabular-nums text-ink">{metricas.totalItens}</div>
              <span className="text-[11px] text-muted">auditados no lote</span>
            </div>
            <div className="cartao p-3.5 space-y-1 bg-ok-soft/20 border-ok/30">
              <span className="text-[11.5px] uppercase tracking-wide text-credit font-semibold">Conformes (OK)</span>
              <div className="text-[20px] font-bold tabular-nums text-credit">{metricas.totalOk}</div>
              <span className="text-[11px] text-muted">dentro da tolerância</span>
            </div>
            <div className="cartao p-3.5 space-y-1 bg-warn-soft/30 border-warn/40">
              <span className="text-[11.5px] uppercase tracking-wide text-warn font-semibold">Divergências</span>
              <div className="text-[20px] font-bold tabular-nums text-warn">{metricas.totalDivergencias}</div>
              <span className="text-[11px] text-muted">diferença de valor</span>
            </div>
            <div className="cartao p-3.5 space-y-1 bg-surface-2 border-line">
              <span className="text-[11.5px] uppercase tracking-wide text-ink-2 font-semibold">Enquadramento</span>
              <div className="text-[20px] font-bold tabular-nums text-ink-2">{metricas.totalInvalidos}</div>
              <span className="text-[11px] text-muted">CST ou cClassTrib</span>
            </div>
            <div className="cartao p-3.5 space-y-1 bg-brand-soft/20 border-brand/30">
              <span className="text-[11.5px] uppercase tracking-wide text-brand font-semibold">Sem Grupo</span>
              <div className="text-[20px] font-bold tabular-nums text-brand">{metricas.totalSemGrupo}</div>
              <span className="text-[11px] text-muted">sem tags IBSCBS</span>
            </div>
            <div className="cartao p-3.5 space-y-1 bg-surface">
              <span className="text-[11.5px] uppercase tracking-wide text-muted font-medium">Diferença Total</span>
              <div className="text-[19px] font-bold tabular-nums text-ink">R$ {brl(metricas.valorTotalDiferencas)}</div>
              <span className="text-[11px] text-muted">a regularizar</span>
            </div>
          </div>

          {/* Barra de Filtros e Ações do Lote */}
          <div className="cartao p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ["", "Todos", metricas.totalItens],
                ["DIVERGENCIA_VALOR", "Divergência de Valor", metricas.totalDivergencias],
                ["ENQUADRAMENTO_INVALIDO", "Enquadramento Inválido", metricas.totalInvalidos],
                ["SEM_GRUPO_IBSCBS", "Sem Grupo IBS/CBS", metricas.totalSemGrupo],
                ["OK", "OK (Conforme)", metricas.totalOk]
              ].map(([k, label, total]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFiltroSituacao(k)}
                  className={"rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors " + (filtroSituacao === k ? "bg-brand text-white font-semibold" : "bg-surface-2 text-ink-2 hover:bg-line")}
                >
                  {label} {total > 0 && <span className="opacity-80">({total})</span>}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                placeholder="Buscar por produto, NCM, nota..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="text-[12.5px] h-[34px] w-[220px]"
              />
              <button
                type="button"
                className="btn-contorno btn-sm text-[12.5px]"
                onClick={conferirLoteComReceita}
                disabled={!itensAuditados.length || conferindoReceita}
                title="Aplica as regras da Calculadora RTC da Receita Federal (Regime Regular) aos itens deste lote"
              >
                {conferindoReceita ? "Conferindo na RTC..." : "Conferir na Receita (RTC)"}
              </button>
              <button
                type="button"
                className="btn-primario btn-sm text-[12.5px]"
                onClick={baixarPlanilhaDivergencias}
                disabled={!itensAuditados.length}
                title="Gera relatório detalhado em CSV/Excel para envio ao cliente com as ações necessárias no cadastro de mercadorias"
              >
                Exportar Divergências (Excel)
              </button>
              <button
                type="button"
                className="btn-contorno btn-sm text-[12.5px]"
                onClick={salvarLoteNoHistorico}
                disabled={!itensAuditados.length}
              >
                Salvar Lote
              </button>
              <button
                type="button"
                className="btn-fantasma btn-sm text-[12.5px] text-muted hover:text-debit"
                onClick={() => { setItensAuditados([]); setArquivosProcessados([]); setReceitaResultados({}); }}
              >
                Limpar
              </button>
            </div>
          </div>

          {/* Tabela de Itens Auditados */}
          {!itensVisiveis.length ? (
            <div className="cartao p-8 text-center text-muted text-[13.5px]">
              Nenhum item encontrado com os filtros selecionados.
            </div>
          ) : (
            <div className="cartao overflow-hidden">
              <div className="overflow-x-auto relative">
                <table className="w-full text-[12.5px]">
                  <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-semibold">#</th>
                      <th className="px-3 py-2.5 text-left font-semibold">Documento / Nota</th>
                      <th className="px-3 py-2.5 text-left font-semibold min-w-[200px]">Produto / Descrição</th>
                      <th className="px-2 py-2.5 text-left font-semibold">NCM</th>
                      <th className="px-2 py-2.5 text-left font-semibold">CST / cClass</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Valor (BC)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">CBS (Dest × Calc)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">IBS (Dest × Calc)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Dif. (R$)</th>
                      <th className="px-3 py-2.5 text-left font-semibold">Diagnóstico</th>
                      <th className="px-3 py-2.5 text-left font-semibold">Receita RTC</th>
                      <th className="px-3 py-2.5 text-center font-semibold">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {itensVisiveis.map((it, idx) => {
                      const clas = CLASSIFICACOES_REFORMA[it.classificacao] || {
                        id: it.classificacao,
                        label: it.classificacao,
                        selo: "pendente"
                      };
                      const rec = receitaResultados[it.doc + "#" + it.nItem];
                      const seloRec = rec
                        ? rec.nivel === "ok"
                          ? ["ok", "Confere"]
                          : rec.nivel === "erro"
                            ? ["erro", "Diverge"]
                            : ["pendente", "Não calculado"]
                        : null;
                      return (
                        <tr
                          key={idx}
                          className="hover:bg-surface-2/70 cursor-pointer transition-colors"
                          onClick={() => { setItemSelecionado(it); setModalAberta(true); }}
                        >
                          <td className="px-3 py-2 text-muted">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <span className="font-semibold block text-ink">{it.doc}</span>
                            {it.empresaNome && <span className="text-[11px] text-muted block truncate max-w-[150px]">{it.empresaNome}</span>}
                          </td>
                          <td className="px-3 py-2">
                            <span className="text-ink font-medium block leading-snug">{it.desc}</span>
                            {it.cProd && <span className="text-[11px] text-muted">Cód: {it.cProd}</span>}
                          </td>
                          <td className="px-2 py-2 tabular-nums font-mono text-[11.5px]">{it.ncm || "—"}</td>
                          <td className="px-2 py-2 tabular-nums font-mono text-[11.5px]">
                            {it.cstInformado}
                            {it.cClassTribInformado && <span className="block text-muted">{it.cClassTribInformado}</span>}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">R$ {brl(it.bc)}</td>
                          <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                            <span className="text-ink">R$ {brl(it.cbsDestacada)}</span>
                            <span className="block text-[11px] text-muted">Ofic: R$ {brl(it.cbsCalculada)}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                            <span className="text-ink">R$ {brl(it.ibsDestacadoTotal)}</span>
                            <span className="block text-[11px] text-muted">Ofic: R$ {brl(it.ibsUfCalculado + it.ibsMunCalculado)}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold">
                            <span className={it.difTotal > 0.01 ? "text-warn" : "text-credit"}>
                              R$ {brl(it.difTotal)}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <Selo tipo={clas.selo}>{clas.label}</Selo>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap" title={rec?.msgs?.join(" | ") || ""}>
                            {seloRec ? <Selo tipo={seloRec[0]}>{seloRec[1]}</Selo> : <span className="text-muted">—</span>}
                          </td>
                          <td className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-contorno btn-sm text-[11.5px] px-2.5 py-1"
                              onClick={() => { setItemSelecionado(it); setModalAberta(true); }}
                            >
                              Ver Comparativo
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 bg-surface-2/40 border-t border-line flex flex-wrap items-center justify-between text-[12px] text-muted">
                <span>Clique na linha para abrir a conferência detalhada com a fundamentação legal e memória de cálculo.</span>
                <span>Tolerância da Reforma: R$ 0,01.</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 1B: CALCULADORA RTC DA RECEITA FEDERAL */}
      {aba === "receita" && <CalculadoraReceita versaoObj={versaoObj} refTabela={referencia?.itens} />}

      {/* ABA 2: CONSULTA REFORMA (cClassTrib, CST, NCM e Alíquotas da LC 214) */}
      {aba === "consulta" && <ConsultaReforma />}

      {/* ABA 3: CALCULADORA MANUAL */}
      {aba === "calc" && <CalculadoraManual />}

      {/* ABA 4: TABELA CST (SVRS) */}
      {aba === "ref" && <TabelaCstSvrs />}

      {/* ABA 5: HISTÓRICO DE LOTES */}
      {aba === "lotes" && (
        <HistoricoLotes
          lotes={lotesSalvos}
          onCarregarLote={(l) => { setItensAuditados(l.itens); setAba("conferencia"); aviso("Lote reaberto na conferência."); }}
          onExcluirLote={(id) => { setLotesSalvos(lotesSalvos.filter((l) => l.id !== id)); aviso("Lote excluído do histórico."); }}
        />
      )}

      {/* ABA 6: INTEGRAÇÃO SIEG */}
      {aba === "sieg" && (
        <IntegracaoSieg aoAtualizar={() => {}} />
      )}

      {/* Modal Lado a Lado: Destacado vs Calculado */}
      <ModalComparativoReforma
        aberta={modalAberta}
        aoFechar={() => setModalAberta(false)}
        item={itemSelecionado}
      />
    </div>
  );
}

// ------------------------------------------------------------ Subcomponente Consulta Reforma
function ConsultaReforma() {
  const [modoConsulta, setModoConsulta] = useState("classtrib"); // classtrib | ncm
  const [busca, setBusca] = useState("");
  const [modeloFiltro, setModeloFiltro] = useState("");
  const [categoria, setCategoria] = useState("todos");
  const [linhas, setLinhas] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    import("../lib/ibsLc214.json").then((mod) => {
      const data = mod.default || mod;
      setLinhas(data.linhas || []);
      setCarregando(false);
    }).catch(() => setCarregando(false));
  }, []);

  const classTribsFiltrados = useMemo(
    () => buscarClassTrib(busca, { modelo: modeloFiltro }),
    [busca, modeloFiltro]
  );

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return linhas.filter((l) => {
      const [ncm, desc, cst, cClass, red, obs] = l;
      if (categoria === "cesta" && !String(obs).toLowerCase().includes("cesta básica")) return false;
      if (categoria === "saude" && !String(obs).toLowerCase().includes("saúde") && !String(obs).toLowerCase().includes("medicamento")) return false;
      if (categoria === "agro" && !String(obs).toLowerCase().includes("agropecuários") && !String(obs).toLowerCase().includes("anexo ix")) return false;
      if (categoria === "horti" && !String(obs).toLowerCase().includes("hortícolas") && !String(obs).toLowerCase().includes("anexo xv")) return false;

      if (q) {
        const bateuNcm = String(ncm).includes(q);
        const bateuDesc = String(desc).toLowerCase().includes(q);
        const bateuCst = String(cst).includes(q);
        const bateuClass = String(cClass).includes(q);
        const bateuObs = String(obs).toLowerCase().includes(q);
        if (!bateuNcm && !bateuDesc && !bateuCst && !bateuClass && !bateuObs) return false;
      }
      return true;
    });
  }, [linhas, busca, categoria]);

  const indicadoresAtivos = (c) => {
    const docs = [];
    if (c.indNFe) docs.push("NF-e");
    if (c.indNFCe) docs.push("NFC-e");
    if (c.indCTe) docs.push("CT-e");
    if (c.indNFSe) docs.push("NFS-e");
    if (c.indNFCom) docs.push("NFCom");
    if (c.indDIR) docs.push("DIR");
    if (c.indDUIMP) docs.push("DUIMP");
    return docs;
  };

  return (
    <section className="cartao space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">Consulta de Enquadramentos da Reforma (LC 214/2025)</h2>
          <p className="text-[12.5px] text-muted">
            Tabela oficial cClassTrib (IT {META_CLASSTRIB.informeTecnico} v{META_CLASSTRIB.versao} · {META_CLASSTRIB.totalCodigos} códigos) e enquadramentos por NCM.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setModoConsulta("classtrib")}
            className={"rounded-md px-3 py-1.5 text-[12.5px] " + (modoConsulta === "classtrib" ? "bg-brand-soft text-brand font-semibold" : "text-ink-2")}
          >
            Tabela cClassTrib v{META_CLASSTRIB.versao} ({META_CLASSTRIB.totalCodigos})
          </button>
          <button
            type="button"
            onClick={() => setModoConsulta("ncm")}
            className={"rounded-md px-3 py-1.5 text-[12.5px] " + (modoConsulta === "ncm" ? "bg-brand-soft text-brand font-semibold" : "text-ink-2")}
          >
            Por NCM ({linhas.length})
          </button>
        </div>
      </div>

      {modoConsulta === "classtrib" ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              placeholder="Buscar código (ex: 200057, 410038, 200015), CST, artigo ou descrição..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="flex-1 min-w-[280px] text-[13px]"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ["", `Todos (${META_CLASSTRIB.totalCodigos})`],
                ["55", "NF-e (55)"],
                ["65", "NFC-e (65)"],
                ["57", "CT-e"],
                ["NFSE", "NFS-e"],
                ["62", "NFCom"],
                ["DIR", "DIR"],
                ["DUIMP", "DUIMP"]
              ].map(([modVal, label]) => (
                <button
                  key={modVal || "all"}
                  type="button"
                  onClick={() => setModeloFiltro(modVal)}
                  className={"px-3 py-1 text-[12px] rounded-full font-medium transition-colors " + (modeloFiltro === modVal ? "bg-brand text-white font-semibold" : "bg-surface-2 text-ink-2 hover:bg-line")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[12px] text-muted flex flex-wrap items-center justify-between gap-2">
            <span>{classTribsFiltrados.length} código(s) encontrado(s) na IT {META_CLASSTRIB.informeTecnico} v{META_CLASSTRIB.versao}</span>
            <span>Publicação Portal NF-e: 23/12/2026 · Implantação até 04/01/2027</span>
          </div>

          {!classTribsFiltrados.length ? (
            <p className="text-center py-8 text-muted text-[13px]">Nenhum cClassTrib encontrado para os filtros informados.</p>
          ) : (
            <div className="overflow-x-auto relative rounded-lg border border-line">
              <table className="w-full text-[12.5px]">
                <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">cClassTrib</th>
                    <th className="px-2 py-2 text-left font-semibold">CST</th>
                    <th className="px-2 py-2 text-right font-semibold">Redução</th>
                    <th className="px-3 py-2 text-left font-semibold min-w-[260px]">Descrição</th>
                    <th className="px-3 py-2 text-left font-semibold">LC 214/25</th>
                    <th className="px-3 py-2 text-left font-semibold">Documentos Habilitados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {classTribsFiltrados.slice(0, 80).map((c) => (
                    <tr key={c.cClassTrib} className="hover:bg-surface-2/60">
                      <td className="px-3 py-2 font-mono font-semibold text-brand tabular-nums">{c.cClassTrib}</td>
                      <td className="px-2 py-2 font-mono tabular-nums">{c.cst}</td>
                      <td className="px-2 py-2 text-right tabular-nums font-semibold">
                        <span className={Number(c.pRedCBS || c.pRedIBS) > 0 ? "text-credit" : "text-ink"}>
                          {c.pRedIBS !== c.pRedCBS ? `${c.pRedIBS}/${c.pRedCBS}%` : `${c.pRedCBS}%`}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-ink leading-snug">
                        <span className="font-medium block">{c.nome}</span>
                        {c.descricao && c.descricao !== c.nome && (
                          <span className="text-[11.5px] text-muted block mt-0.5 line-clamp-2">{c.descricao}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[11.5px] text-muted whitespace-nowrap">
                        {c.lc214 || (c.anexo ? `Anexo ${c.anexo}` : "—")}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {indicadoresAtivos(c).length ? (
                            indicadoresAtivos(c).map((d) => (
                              <span key={d} className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-surface-2 border border-line text-ink-2">
                                {d}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-muted">Outros DF-e</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {classTribsFiltrados.length > 80 && (
                <div className="p-2.5 text-center text-[12px] text-muted bg-surface-2/50 border-t border-line">
                  Exibindo 80 de {classTribsFiltrados.length} códigos. Digite código, CST ou palavra-chave para refinar.
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              placeholder="Pesquisar por NCM (ex: 1006, 8471, 3004), cClassTrib ou nome..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="flex-1 min-w-[280px] text-[13px]"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ["todos", "Todos"],
                ["cesta", "Cesta Básica (Anexo I)"],
                ["saude", "Saúde & Medicamentos"],
                ["agro", "Insumos Agro (Anexo IX)"],
                ["horti", "Hortícolas & Ovos (Anexo XV)"]
              ].map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={"px-3 py-1 text-[12px] rounded-full font-medium transition-colors " + (categoria === cat ? "bg-brand text-white font-semibold" : "bg-surface-2 text-ink-2 hover:bg-line")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {carregando ? (
            <p className="text-center py-8 text-muted text-[13px]">Carregando tabelas da LC 214/2025...</p>
          ) : !filtradas.length ? (
            <p className="text-center py-8 text-muted text-[13px]">Nenhum enquadramento encontrado para a pesquisa.</p>
          ) : (
            <div className="overflow-x-auto relative rounded-lg border border-line">
              <table className="w-full text-[12.5px]">
                <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">NCM</th>
                    <th className="px-3 py-2 text-left font-semibold">cClassTrib</th>
                    <th className="px-2 py-2 text-left font-semibold">CST</th>
                    <th className="px-2 py-2 text-right font-semibold">Redução</th>
                    <th className="px-3 py-2 text-left font-semibold min-w-[280px]">Descrição da Mercadoria</th>
                    <th className="px-3 py-2 text-left font-semibold">Fundamentação na LC 214/2025</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtradas.slice(0, 50).map((l, i) => (
                    <tr key={i} className="hover:bg-surface-2/60">
                      <td className="px-3 py-2 font-mono font-semibold text-brand tabular-nums">{l[0]}</td>
                      <td className="px-3 py-2 font-mono tabular-nums font-medium">{l[3]}</td>
                      <td className="px-2 py-2 font-mono tabular-nums">{l[2]}</td>
                      <td className="px-2 py-2 text-right tabular-nums font-semibold">
                        <span className={Number(l[4]) > 0 ? "text-credit" : "text-ink"}>{l[4]}%</span>
                      </td>
                      <td className="px-3 py-2 text-ink leading-snug">{l[1]}</td>
                      <td className="px-3 py-2 text-[11.5px] text-muted">{l[5]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtradas.length > 50 && (
                <div className="p-2.5 text-center text-[12px] text-muted bg-surface-2/50 border-t border-line">
                  Exibindo 50 de {filtradas.length} resultados. Refine o termo de busca para localizar produtos específicos.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------ Subcomponente Calculadora Manual
function CalculadoraManual() {
  const [c, setC] = useState({
    bc: "1000",
    pIbsUf: "0.10",
    pIbsMun: "0.00",
    pCbs: "0.90",
    vIbs: "1.00",
    vCbs: "9.00"
  });

  const r = calcular(c);
  const campo = (k, rot) => (
    <Campo rotulo={rot} id={"c-" + k}>
      <input
        id={"c-" + k}
        value={c[k]}
        onChange={(e) => setC({ ...c, [k]: e.target.value })}
        inputMode="decimal"
        className="text-right tabular-nums"
      />
    </Campo>
  );

  return (
    <section className="cartao p-5 space-y-4 max-w-[860px]">
      <div>
        <h2 className="text-[16px] font-semibold text-ink">Calculadora Avulsa (Transição LC 214/2025)</h2>
        <p className="text-[12.5px] text-muted">
          Base de cálculo × alíquotas oficiais de teste (CBS 0,90% e IBS UF 0,10%), permitindo testar itens isolados e comparar com a nota.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {campo("bc", "Base de Cálculo (R$)")}
        {campo("pIbsUf", "Alíquota IBS-UF (%)")}
        {campo("pIbsMun", "Alíquota IBS-Mun (%)")}
        {campo("pCbs", "Alíquota CBS (%)")}
        {campo("vIbs", "Valor IBS Informado na Nota (R$)")}
        {campo("vCbs", "Valor CBS Informado na Nota (R$)")}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
        {[
          ["IBS-UF (0,10%)", r.ibsUf],
          ["IBS-Mun (0,00%)", r.ibsMun],
          ["IBS Total", r.ibs],
          ["CBS (0,90%)", r.cbs],
          ["IBS + CBS", r.total]
        ].map(([n, v], i) => (
          <div
            key={n}
            className={"rounded-lg border px-3 py-2 " + (i === 4 ? "border-brand-fill bg-brand-soft" : "border-line bg-surface-2")}
          >
            <div className="text-[11.5px] text-muted">{n}</div>
            <div className="text-[15px] font-semibold tabular-nums text-ink">R$ {brl(v)}</div>
          </div>
        ))}
      </div>

      <div className="space-y-2 pt-1">
        {r.msgs.map((m, i) => (
          <p
            key={i}
            className={"rounded-lg px-3 py-2 text-[12.5px] " + (m.nivel === "ok" ? "bg-ok-soft text-credit" : "bg-debit-soft text-debit")}
          >
            {m.nivel === "ok" ? "✓ " : "✕ "}
            {m.texto}
          </p>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ Subcomponente Tabela CST SVRS
function TabelaCstSvrs() {
  return (
    <section className="cartao overflow-hidden">
      <div className="p-4 border-b border-line">
        <h2 className="text-[16px] font-semibold text-ink">CST do IBS e CBS (SVRS / Receita Federal)</h2>
        <p className="text-[12.5px] text-muted">
          Tabela de Códigos de Situação Tributária da Reforma Tributária (SVRS / Receita Federal). Cada CST se desdobra em Códigos de Classificação Tributária (cClassTrib de 6 dígitos) que definem o enquadramento na LC 214/2025.
        </p>
      </div>
      <div className="overflow-x-auto relative">
        <table className="w-full text-[13px]">
          <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">CST</th>
              <th className="px-2 py-2 text-left font-semibold">Descrição</th>
              <th className="px-2 py-2 text-left font-semibold">Indicador de Tributação</th>
              <th className="px-4 py-2 text-left font-semibold">Exemplos Práticos de cClassTrib</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {CSTS.map(([c, d, ind, ex]) => (
              <tr key={c} className="hover:bg-surface-2/60">
                <td className="px-4 py-2 font-mono font-semibold text-brand tabular-nums">{c}</td>
                <td className="px-2 py-2 text-ink font-medium">{d}</td>
                <td className="px-2 py-2 text-ink-2 text-[12.5px]">{ind}</td>
                <td className="px-4 py-2 text-[12px] text-muted leading-relaxed">{ex}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ Subcomponente Histórico de Lotes
function HistoricoLotes({ lotes, onCarregarLote, onExcluirLote }) {
  if (!lotes.length) {
    return (
      <div className="cartao p-8 text-center text-muted text-[13.5px]">
        Nenhum lote salvo no histórico. Após realizar uma conferência de notas, clique em &quot;Salvar Lote&quot; para registrar o fechamento.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Histórico de Conferências Auditadas</h2>
        <span className="text-[12.5px] text-muted">{lotes.length} lote(s) registrado(s)</span>
      </div>

      <div className="space-y-2.5">
        {lotes.map((l) => (
          <div key={l.id} className="cartao p-4 flex flex-wrap items-center justify-between gap-3 hover:border-brand/50 transition-colors">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <strong className="text-[14px] text-ink">{l.origem}</strong>
                <span className="text-[11.5px] text-muted">
                  · {new Date(l.data).toLocaleDateString("pt-BR")} às {new Date(l.data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted">
                <span>{l.totalItens} item(ns)</span>
                <span className="text-credit font-medium">{l.totalOk} OK</span>
                {l.totalDivergencias > 0 && <span className="text-warn font-medium">{l.totalDivergencias} divergência(s)</span>}
                {l.totalInvalidos > 0 && <span className="text-ink-2 font-medium">{l.totalInvalidos} enquadramento(s)</span>}
                {l.diferencaTotal > 0 && <span className="text-debit font-medium">Dif: R$ {brl(l.diferencaTotal)}</span>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-contorno btn-sm text-[12.5px]"
                onClick={() => onCarregarLote(l)}
              >
                Reabrir Lote
              </button>
              <button
                type="button"
                className="btn-primario btn-sm text-[12.5px]"
                onClick={() => {
                  const csvData = exportarDivergenciasCsv(l.itens, l.id);
                  const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `divergencias_${l.id}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 2000);
                }}
              >
                Baixar CSV
              </button>
              <button
                type="button"
                className="btn-fantasma btn-sm text-[12px] text-muted hover:text-debit"
                onClick={() => onExcluirLote(l.id)}
              >
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Subcomponente Calculadora RTC da Receita Federal
function CalculadoraReceita({ versaoObj, refTabela }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [modo, setModo] = useState("regime"); // regime | base
  const [f, setF] = useState({
    data: hoje,
    modelo: "55",
    municipio: "4218707",
    uf: "SC",
    ncm: "84713012",
    nbs: "",
    cst: "000",
    cClassTrib: "000001",
    base: "1000,00",
    quantidade: "1",
    aliqCbs: "8,80",
    aliqIbsUf: "0,05",
    aliqIbsMun: "0,05"
  });
  const [res, setRes] = useState(null);
  const [erro, setErro] = useState("");
  const [simulacaoLocal, setSimulacaoLocal] = useState(false);
  const [calculando, setCalculando] = useState(false);

  // Estado da Base de Cálculo Unificada (NF-e / NFC-e)
  const [bu, setBu] = useState({
    anoFatoGerador: "2027",
    vProd: "1000,00",
    vFrete: "50,00",
    vSeg: "20,00",
    vOutro: "10,00",
    vDesc: "50,00",
    vIS: "30,00",
    vPIS: "9,25",
    vCOFINS: "46,25",
    vICMS: "180,00",
    vFCP: "10,00"
  });
  const [resBu, setResBu] = useState(null);

  const ano = Number((f.data || "2026").slice(0, 4)) || 2026;
  const parseDec = (v) => {
    const t = String(v || "").trim().replace(/\s|R\$/g, "");
    if (!t) return null;
    const n = parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    return Number.isNaN(n) ? null : n;
  };

  const campo = (obj, setObj, k, rot, ph, dica, extra) => (
    <Campo rotulo={rot} id={"cr-" + k}>
      <input
        id={"cr-" + k}
        value={obj[k]}
        placeholder={ph}
        onChange={(e) => setObj({ ...obj, [k]: e.target.value })}
        {...(extra || {})}
      />
      {dica && <span className="block mt-1 text-[11.5px] text-muted">{dica}</span>}
    </Campo>
  );

  async function calcularItemReceita(ev) {
    ev.preventDefault();
    setErro("");
    setRes(null);
    setSimulacaoLocal(false);

    if (!/^\d{3}$/.test(f.cst.trim())) {
      setErro("CST tem 3 dígitos. Ex.: 000 (integral), 200 (redução), 400 (isenção).");
      return;
    }
    if (!/^\d{6}$/.test(f.cClassTrib.trim())) {
      setErro("cClassTrib tem 6 dígitos. Ex.: 000001, 200003, 200028.");
      return;
    }
    const baseNum = parseDec(f.base);
    if (!(baseNum > 0)) {
      setErro("Informe a base de cálculo maior que zero. Ex.: 1000,00.");
      return;
    }

    let aliquotasNominais = null;
    if (ano >= 2027) {
      const cbs = parseDec(f.aliqCbs);
      const ibsUf = parseDec(f.aliqIbsUf);
      const ibsMun = parseDec(f.aliqIbsMun);
      if (cbs === null || ibsUf === null || ibsMun === null) {
        setErro("A partir de 2027 a Receita exige as alíquotas nominais de CBS, IBS Estadual e IBS Municipal.");
        return;
      }
      aliquotasNominais = { cbs, ibsEstadual: ibsUf, ibsMunicipal: ibsMun };
    }

    const m = montarOperacao(
      [
        {
          nItem: 1,
          found: true,
          cst: f.cst.trim(),
          cClassTrib: f.cClassTrib.trim(),
          ncm: f.ncm,
          nbs: f.nbs,
          bc: baseNum,
          qCom: parseDec(f.quantidade) || 1,
          aliquotasNominais
        }
      ],
      {
        dhEmi: f.data,
        municipio: f.municipio,
        uf: f.uf.toUpperCase(),
        modelo: f.modelo,
        aliquotasNominais
      },
      "calculadora-avulsa"
    );

    if (m.erro || !m.operacao) {
      setErro(m.erro || (m.fora[0] && m.fora[0].motivo) || "Confira os campos informados.");
      return;
    }

    setCalculando(true);
    try {
      let roc;
      if (RECEITA_NO_SERVIDOR) {
        roc = await calcularNaReceita(m.operacao);
      } else {
        let ref = refTabela;
        if (!ref) {
          try {
            const mod = await import("../lib/ibsLc214.json");
            const tab = mod.default || mod;
            ref = lerReferencia([tab.cabecalho].concat(tab.linhas)).itens;
          } catch (e) {
            ref = null;
          }
        }
        roc = simularOperacaoLocal(m.operacao, ref);
        setSimulacaoLocal(true);
      }
      const itemRes = lerResultado(roc)[1] || null;
      if (itemRes && itemRes.estadoItem === "INCONSISTENCIA_ENTRADA" && itemRes.erros?.length) {
        setErro(itemRes.erros.map((e) => [e.code, e.detail || e.title].filter(Boolean).join(": ")).join(" · "));
      } else {
        setRes(itemRes);
      }
    } catch (e) {
      setErro(e.message || "Falha ao calcular operação.");
    } finally {
      setCalculando(false);
    }
  }

  async function calcularBaseUnificadaSubmit(ev) {
    ev.preventDefault();
    const payload = {
      anoFatoGerador: Number(bu.anoFatoGerador) || 2026,
      tipoDocumento: 55,
      natureza: "bem",
      vProd: parseDec(bu.vProd) || 0,
      vFrete: parseDec(bu.vFrete) || 0,
      vSeg: parseDec(bu.vSeg) || 0,
      vOutro: parseDec(bu.vOutro) || 0,
      vDesc: parseDec(bu.vDesc) || 0,
      vIS: parseDec(bu.vIS) || 0,
      vPIS: parseDec(bu.vPIS) || 0,
      vCOFINS: parseDec(bu.vCOFINS) || 0,
      vICMS: parseDec(bu.vICMS) || 0,
      vFCP: parseDec(bu.vFCP) || 0
    };
    if (RECEITA_NO_SERVIDOR) {
      try {
        setResBu(await calcularBaseUnificadaNaReceita(payload));
        return;
      } catch (e) {
        /* fallback local */
      }
    }
    setResBu(calcularBaseUnificada(payload));
  }

  const efet = (red, p) => pct(red ? red.pAliqEfet : p);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5">
        <button
          type="button"
          onClick={() => setModo("regime")}
          className={"rounded-md px-3 py-1.5 text-[13px] " + (modo === "regime" ? "bg-brand-soft text-brand font-semibold" : "text-ink-2")}
        >
          Regime Regular (IBS / CBS / gRed)
        </button>
        <button
          type="button"
          onClick={() => setModo("base")}
          className={"rounded-md px-3 py-1.5 text-[13px] " + (modo === "base" ? "bg-brand-soft text-brand font-semibold" : "text-ink-2")}
        >
          Base de Cálculo Unificada (RG / IS / Simples Nacional)
        </button>
      </div>

      {modo === "regime" ? (
        <section className="cartao p-5 space-y-4 max-w-[920px]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Calculadora RTC — Regime Regular (Regras Receita Federal)</h2>
              <p className="text-[12.5px] text-muted mt-0.5">
                {RECEITA_NO_SERVIDOR
                  ? `Conectada à Calculadora RTC (serviço em piloto${versaoObj ? " · " + textoVersao(versaoObj) : ""}).`
                  : "Modo demonstração: executa simulação local com as regras abertas da LC 214/2025 e esquema ROC da Receita Federal."}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ["Integral (000/000001)", "55", "84713012", "", "000", "000001"],
                ["Cesta Básica (200/200003)", "55", "10063021", "", "200", "200003"],
                ["Educação NBS (200/200028)", "", "", "122011200", "200", "200028"],
                ["Medicamento (200/200032)", "55", "30049069", "", "200", "200032"]
              ].map(([rot, modDoc, ncm, nbs, cst, ct]) => (
                <button
                  key={rot}
                  type="button"
                  className="btn-fantasma btn-sm text-[11.5px] border border-line"
                  onClick={() => setF({ ...f, modelo: modDoc, ncm, nbs, cst, cClassTrib: ct })}
                >
                  {rot}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={calcularItemReceita} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {campo(f, setF, "data", "Data do fato gerador", "", ano >= 2027 ? "2027+: exige alíquotas nominais." : "2026: usa alíquotas de referência.", { type: "date" })}
              <Campo rotulo="Modelo do documento" id="cr-modelo">
                <select
                  id="cr-modelo"
                  value={f.modelo}
                  onChange={(e) => setF({ ...f, modelo: e.target.value })}
                >
                  <option value="55">NF-e (mod. 55)</option>
                  <option value="65">NFC-e (mod. 65)</option>
                  <option value="">NFS-e / Outro</option>
                </select>
                <span className="block mt-1 text-[11.5px] text-muted">Valida indicadores v1.80 por modelo.</span>
              </Campo>
              {campo(f, setF, "municipio", "Município (código IBGE)", "4218707", "7 dígitos (Tubarão = 4218707).", { inputMode: "numeric", maxLength: 7 })}
              {campo(f, setF, "uf", "UF", "SC", "Sigla do estado.", { maxLength: 2 })}
              {campo(f, setF, "ncm", "NCM (bens)", "84713012", "8 dígitos sem pontos.", { inputMode: "numeric", maxLength: 10 })}
              {campo(f, setF, "nbs", "NBS (serviços, opcional)", "", "Use NCM para bens ou NBS para serviços.", { inputMode: "numeric", maxLength: 10 })}
              {campo(f, setF, "cst", "CST (3 dígitos)", "000", "Ex.: 000, 200, 400, 410.", { inputMode: "numeric", maxLength: 3 })}
              {campo(f, setF, "cClassTrib", "cClassTrib (6 dígitos)", "000001", "Ex.: 000001, 200003, 200028.", { inputMode: "numeric", maxLength: 6 })}
              {campo(f, setF, "base", "Base de cálculo (R$)", "1000,00", "Valor da BC.", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(f, setF, "quantidade", "Quantidade", "1", "Padrão 1.", { inputMode: "decimal" })}
              {ano >= 2027 && (
                <>
                  {campo(f, setF, "aliqCbs", "Alíquota nominal CBS (%)", "8,80", "Obrigatória a partir de 2027.", { inputMode: "decimal", className: "text-right tabular-nums" })}
                  {campo(f, setF, "aliqIbsUf", "Alíquota nominal IBS-UF (%)", "0,05", "Alíquota estadual simulada.", { inputMode: "decimal", className: "text-right tabular-nums" })}
                  {campo(f, setF, "aliqIbsMun", "Alíquota nominal IBS-Mun (%)", "0,05", "Alíquota municipal simulada.", { inputMode: "decimal", className: "text-right tabular-nums" })}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
              <span>Referência aberta: Portaria Cotec nº 342/2026 (`ReceitaFederal/calculadora-rtc-regime-regular`).</span>
              <button type="submit" className="btn-primario btn-sm" disabled={calculando}>
                {calculando ? "Calculando..." : RECEITA_NO_SERVIDOR ? "Calcular na Receita (RTC)" : "Simular Regra da Receita"}
              </button>
            </div>
          </form>

          {erro && <p className="rounded-lg px-3 py-2 text-[13px] bg-debit-soft text-debit">✕ {erro}</p>}

          {res && res.semGrupo && (
            <p className="rounded-lg px-3 py-2 text-[13px] bg-surface-2">
              Sem tributação IBS/CBS para este CST/cClassTrib (CST {res.cst || "—"} · cClassTrib {res.cClassTrib || "—"}).
            </p>
          )}

          {res && !res.semGrupo && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  ["IBS-UF", res.vIbsUf, efet(res.redUf, res.pIbsUf)],
                  ["IBS-Município", res.vIbsMun, efet(res.redMun, res.pIbsMun)],
                  ["IBS total", res.vIbs, ""],
                  ["CBS", res.vCbs, efet(res.redCbs, res.pCbs)],
                  ["IBS + CBS", (res.vIbs || 0) + (res.vCbs || 0), ""]
                ].map(([n, v, p], i) => (
                  <div key={n} className={"rounded-lg border px-3 py-2 " + (i === 4 ? "border-brand-fill bg-brand-soft" : "border-line bg-surface-2")}>
                    <div className="text-[12px] text-muted">{n}{p ? " · " + p : ""}</div>
                    <div className="text-[16px] font-semibold tabular-nums text-ink">R$ {brl(v)}</div>
                  </div>
                ))}
              </div>
              <p className="text-[12.5px] text-ink-2">
                Base de cálculo: <b>R$ {brl(res.vBC)}</b> · CST <b>{res.cst || f.cst}</b> · cClassTrib <b>{res.cClassTrib || f.cClassTrib}</b>
                {res.redCbs?.pRedAliq ? ` · gRed: redução ${pct(res.redCbs.pRedAliq)}` : ""}
                {simulacaoLocal ? " · simulação local offline (modo demonstração)" : res.simulado ? " · cálculo simulado" : ""}
              </p>
              {res.memoria && res.memoria.length > 0 && (
                <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink-2 space-y-0.5">
                  <strong className="block text-[12px] text-muted mb-1">Memória de cálculo</strong>
                  {res.memoria.map((t, i) => <div key={i}>{t}</div>)}
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <section className="cartao p-5 space-y-4 max-w-[920px]">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">Base de Cálculo Unificada (Regime Geral, IS e Simples Nacional)</h2>
            <p className="text-[12.5px] text-muted mt-0.5">
              Aplica a vigência de tributos por ano (`PIS/COFINS` deduzem apenas em 2026 e são ignorados a partir de 2027), gerando as bases `baseRG`, `baseIS` e `baseSN`.
            </p>
          </div>

          <form onSubmit={calcularBaseUnificadaSubmit} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {campo(bu, setBu, "anoFatoGerador", "Ano do fato gerador", "2027", "2026 ou 2027+.", { inputMode: "numeric", maxLength: 4 })}
              {campo(bu, setBu, "vProd", "Produtos / Serviços (vProd)", "1000,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vFrete", "Frete (vFrete)", "50,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vSeg", "Seguro (vSeg)", "20,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vOutro", "Outras despesas (vOutro)", "10,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vDesc", "Descontos (vDesc)", "50,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vIS", "Imposto Seletivo (vIS)", "30,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vPIS", "PIS (vPIS)", "9,25", "Válido somente em 2026.", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vCOFINS", "COFINS (vCOFINS)", "46,25", "Válido somente em 2026.", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vICMS", "ICMS (vICMS)", "180,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
              {campo(bu, setBu, "vFCP", "FCP (vFCP)", "10,00", "", { inputMode: "decimal", className: "text-right tabular-nums" })}
            </div>
            <div className="flex justify-end">
              <button type="submit" className="btn-primario btn-sm">Calcular Bases Unificadas</button>
            </div>
          </form>

          {resBu && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  ["Base Regime Geral (baseRG)", resBu.baseRG],
                  ["Base Imposto Seletivo (baseIS)", resBu.baseIS],
                  ["Base Simples Nacional (baseSN)", resBu.baseSN]
                ].map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-line bg-surface-2 px-3.5 py-2.5">
                    <div className="text-[12px] text-muted">{label}</div>
                    <div className="text-[17px] font-semibold tabular-nums text-ink">R$ {brl(val)}</div>
                  </div>
                ))}
              </div>
              {resBu.avisos && resBu.avisos.length > 0 && (
                <div className="rounded-lg border border-warn/40 bg-warn-soft/30 px-3 py-2 text-[12px] text-warn space-y-0.5">
                  {resBu.avisos.map((av, idx) => <div key={idx}>! {av}</div>)}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

