import { useCallback, useEffect, useState } from "react";
import Janela from "./Janela.jsx";
import { CONFIG } from "../lib/config.js";
import { useAvisos } from "./Avisos.jsx";
import {
  criarDocumentoIa,
  desativarDocumentoIa,
  listarDocumentosIa
} from "../lib/iaAssistente.js";

const CATEGORIAS_DOC = [
  { id: "REFORMA_RTC", nome: "Reforma Tributária (LC 214/2025)" },
  { id: "SEF_SC_NOTASYNC", nome: "Catálogo SEF/SC & NotaSync" },
  { id: "AJUDA_SISTEMA", nome: "FAQ / Manual do Sistema" },
  { id: "ESCRITORIO_INTERNO", nome: "Norma Interna" }
];

export default function BaseConhecimentoModal({ aberta, aoFechar }) {
  const { aviso } = useAvisos();
  const [docs, setDocs] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState({
    titulo: "",
    categoria: "REFORMA_RTC",
    fonte: "",
    referencia: "",
    conteudo: "",
    respostaPronta: ""
  });

  const carregar = useCallback(async () => {
    if (!aberta || CONFIG.modoDemo) return;
    setCarregando(true);
    try {
      const lista = await listarDocumentosIa();
      setDocs(Array.isArray(lista) ? lista : []);
    } catch (e) {
      aviso(e?.message || "Erro ao carregar base oficial RAG.", "erro");
    } finally {
      setCarregando(false);
    }
  }, [aberta, aviso]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const salvar = async (ev) => {
    ev.preventDefault();
    if (!form.fonte.trim() || !form.referencia.trim()) {
      aviso("Regra da base: todo conteúdo precisa de Fonte e Referência.", "erro");
      return;
    }
    if (CONFIG.modoDemo) {
      aviso("Cadastro disponível apenas com a API em produção conectada.", "aviso");
      return;
    }
    setSalvando(true);
    try {
      await criarDocumentoIa({
        titulo: form.titulo,
        categoria: form.categoria,
        fonte: form.fonte,
        referencia: form.referencia,
        conteudo: form.conteudo,
        respostaPronta: form.respostaPronta || null
      });
      aviso("Documento adicionado e indexado na base oficial!");
      setForm({
        titulo: "",
        categoria: "REFORMA_RTC",
        fonte: "",
        referencia: "",
        conteudo: "",
        respostaPronta: ""
      });
      carregar();
    } catch (e) {
      aviso(e?.message || "Erro ao cadastrar documento.", "erro");
    } finally {
      setSalvando(false);
    }
  };

  const desativar = async (id, titulo) => {
    if (!window.confirm(`Desativar "${titulo}" da base oficial?`)) return;
    try {
      await desativarDocumentoIa(id);
      aviso("Documento desativado.");
      carregar();
    } catch (e) {
      aviso(e?.message || "Erro ao desativar documento.", "erro");
    }
  };

  return (
    <Janela
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Base de Conhecimento Oficial (RAG Custo Zero)"
      largura="max-w-[820px]"
      rodape={
        <button type="button" className="btn-primario btn-sm" onClick={aoFechar}>
          Fechar
        </button>
      }
    >
      <div className="space-y-5 text-xs">
        <p className="text-muted">
          Cadastre artigos conferidos da LC 214/2025, retornos SEF/SC e orientações oficiais sem precisar de novo deploy. Todo item exige <strong>Fonte</strong> e <strong>Referência</strong>.
        </p>

        <form onSubmit={salvar} className="rounded-xl border border-line bg-surface-2/40 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="rotulo" htmlFor="rag-titulo">Título *</label>
              <input id="rag-titulo" required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ex.: LC 214/2025 — Transição 2027–2033" />
            </div>
            <div>
              <label className="rotulo" htmlFor="rag-cat">Categoria *</label>
              <select id="rag-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                {CATEGORIAS_DOC.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="rag-fonte">Fonte oficial *</label>
              <input id="rag-fonte" required value={form.fonte} onChange={(e) => setForm({ ...form, fonte: e.target.value })} placeholder="Ex.: Lei Complementar 214/2025" />
            </div>
            <div>
              <label className="rotulo" htmlFor="rag-ref">Referência exata *</label>
              <input id="rag-ref" required value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} placeholder="Ex.: Art. 343 · Tabela CST" />
            </div>
          </div>

          <div>
            <label className="rotulo" htmlFor="rag-resp">Resposta pronta (opcional na tabela, recomendada para Fase 1)</label>
            <textarea id="rag-resp" rows={3} value={form.respostaPronta} onChange={(e) => setForm({ ...form, respostaPronta: e.target.value })} placeholder="Resposta direta exibida ao contador." />
          </div>

          <div>
            <label className="rotulo" htmlFor="rag-cont">Conteúdo indexável (FTS português) *</label>
            <textarea id="rag-cont" rows={3} required value={form.conteudo} onChange={(e) => setForm({ ...form, conteudo: e.target.value })} placeholder="Trecho completo, códigos cStat/CST/cClassTrib e palavras-chave." />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={salvando || CONFIG.modoDemo} className="btn-primario btn-sm">
              {salvando ? "Salvando..." : "Salvar na Base Oficial"}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <h3 className="font-bold text-ink">Documentos na base global ({docs.length})</h3>
          {carregando ? (
            <p className="text-muted">Carregando documentos…</p>
          ) : docs.length === 0 ? (
            <p className="text-muted">Nenhum documento listado neste ambiente.</p>
          ) : (
            <div className="max-h-[240px] overflow-y-auto space-y-2 pr-1">
              {docs.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-canvas p-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <strong className="truncate text-ink">{d.titulo}</strong>
                      {!d.ativo && (
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">Desativado</span>
                      )}
                    </div>
                    <span className="text-muted block">
                      {d.fonte} · {d.referenciaPrincipal || "—"} ({d.totalTrechos} trecho{d.totalTrechos === 1 ? "" : "s"})
                    </span>
                  </div>
                  {d.ativo && (
                    <button type="button" onClick={() => desativar(d.id, d.titulo)} className="btn-fantasma btn-sm text-debit shrink-0">
                      Desativar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Janela>
  );
}
