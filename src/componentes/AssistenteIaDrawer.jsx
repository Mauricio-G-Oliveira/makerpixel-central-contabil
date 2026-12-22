import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  EVENTO_ABRIR_IA,
  obterCotaIa,
  perguntarAssistenteIa
} from "../lib/iaAssistente.js";
import { CONFIG } from "../lib/config.js";

function detectarModuloRota(pathname) {
  const p = String(pathname || "").toLowerCase();
  if (p.includes("notasync")) return { id: "notasync", nome: "NotaSync (SEF/SC)" };
  if (p.includes("ibs")) return { id: "ibs-cbs", nome: "Reforma IBS/CBS" };
  if (p.includes("em-dia")) return { id: "em-dia", nome: "Em Dia" };
  if (p.includes("danfse")) return { id: "danfse", nome: "DANFSe" };
  if (p.includes("xml-excel")) return { id: "xml-excel", nome: "XML → Excel" };
  if (p.includes("admin")) return { id: "admin", nome: "Painel SaaS" };
  return { id: "geral", nome: "Geral do Sistema" };
}

function sugestoesPorModulo(moduloId) {
  if (moduloId === "notasync") {
    return [
      { label: "Erro 8002 SAT", pergunta: "Como resolver retorno cStat 8002 no SAT?", codigoErro: "8002" },
      { label: "Bloqueio 657 / 110", pergunta: "O que significa bloqueio 657 ou 110 na SEF/SC?", codigoErro: "657" },
      { label: "Nota cancelada", pergunta: "Como o NotaSync trata nota cancelada?" }
    ];
  }
  if (moduloId === "ibs-cbs") {
    return [
      { label: "Cesta Básica 200003", pergunta: "Qual o enquadramento do CST 200 e cClassTrib 200003?", cst: "200", cClassTrib: "200003" },
      { label: "Alíquotas 2026 (Art. 343)", pergunta: "Quais as alíquotas de 2026 na LC 214/2025 Art. 343?" },
      { label: "Insumos Agro 200038", pergunta: "Como funciona cClassTrib 200038 / CST 515?", cst: "200", cClassTrib: "200038" }
    ];
  }
  if (moduloId === "em-dia") {
    return [
      { label: "Obrigações do mês", pergunta: "Como cadastrar obrigação mensal no módulo Em Dia?" },
      { label: "Exige funcionário", pergunta: "Para que serve a marcação Exige funcionário?" }
    ];
  }
  return [
    { label: "Erro 8002 SAT", pergunta: "Como resolver erro 8002 no SAT?", codigoErro: "8002" },
    { label: "Cesta Básica 200003", pergunta: "O que é cClassTrib 200003?", cClassTrib: "200003" },
    { label: "Certificado A1", pergunta: "Como subir o certificado digital A1?" }
  ];
}

export default function AssistenteIaDrawer({ rotaAtual = "/" }) {
  const [aberta, setAberta] = useState(false);
  const [pergunta, setPergunta] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [cota, setCota] = useState(null);
  const [historico, setHistorico] = useState([]);

  const modulo = useMemo(() => detectarModuloRota(rotaAtual), [rotaAtual]);
  const sugestoes = useMemo(() => sugestoesPorModulo(modulo.id), [modulo.id]);

  const atualizarCota = useCallback(() => {
    obterCotaIa(CONFIG)
      .then((res) => {
        if (res && typeof res.usadas === "number") setCota(res);
      })
      .catch(() => {});
  }, []);

  const enviarConsulta = useCallback(async (dados) => {
    const texto = String(dados?.pergunta || "").trim();
    if (texto.length < 2) {
      setErro("Digite uma pergunta para consultar a base oficial.");
      return;
    }

    setErro("");
    setCarregando(true);
    try {
      const resposta = await perguntarAssistenteIa(
        {
          pergunta: texto,
          modulo: dados.modulo || modulo.id,
          codigoErro: dados.codigoErro || "",
          cst: dados.cst || "",
          cClassTrib: dados.cClassTrib || ""
        },
        CONFIG
      );

      if (resposta?.cota) setCota(resposta.cota);
      setHistorico((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          pergunta: texto,
          contexto: [
            dados.codigoErro ? `cStat ${dados.codigoErro}` : "",
            dados.cst ? `CST ${dados.cst}` : "",
            dados.cClassTrib ? `cClassTrib ${dados.cClassTrib}` : ""
          ].filter(Boolean).join(" · "),
          resposta
        }
      ]);
      setPergunta("");
    } catch (e) {
      if (e?.status === 429 && cota) {
        setCota({ usadas: cota.limite, limite: cota.limite });
      }
      setErro(e?.message || "Não foi possível consultar a base de conhecimento.");
    } finally {
      setCarregando(false);
    }
  }, [modulo.id, cota]);

  useEffect(() => {
    if (aberta) atualizarCota();
  }, [aberta, atualizarCota]);

  useEffect(() => {
    const onAbrir = (ev) => {
      const detail = ev?.detail || {};
      setAberta(true);
      if (detail.pergunta) {
        const ctx = detail.contextoTela || {};
        enviarConsulta({
          pergunta: detail.pergunta,
          modulo: detail.modulo,
          codigoErro: detail.codigoErro || ctx.codigoErro || "",
          cst: detail.cst || ctx.cst || "",
          cClassTrib: detail.cClassTrib || ctx.cClassTrib || ""
        });
      }
    };
    window.addEventListener(EVENTO_ABRIR_IA, onAbrir);
    return () => window.removeEventListener(EVENTO_ABRIR_IA, onAbrir);
  }, [enviarConsulta]);

  const limiteAtingido = Boolean(cota && cota.limite > 0 && cota.usadas >= cota.limite);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft transition-colors"
        title="Consultar Assistente Fiscal e Ajuda na base oficial (custo zero)"
      >
        <span>🔎</span>
        <span className="hidden sm:inline">Assistente Fiscal</span>
      </button>

      {aberta && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Assistente Fiscal e Ajuda">
          <div className="fixed inset-0 bg-black/50" onClick={() => setAberta(false)} />
          <aside className="relative z-10 flex h-full w-full max-w-[440px] flex-col bg-surface border-l border-line shadow-pop">
            <div className="flex items-start justify-between gap-3 border-b border-line p-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[16px] font-bold text-ink">Assistente Fiscal &amp; Ajuda</h2>
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-brand">
                    Base Oficial · Custo Zero
                  </span>
                </div>
                <p className="text-xs text-muted mt-0.5">
                  Contexto: <strong className="text-ink-2">{modulo.nome}</strong>
                  {cota ? ` · Cota: ${cota.usadas}/${cota.limite} no mês` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAberta(false)}
                className="btn-fantasma h-8 w-8 p-0 text-sm"
                aria-label="Fechar assistente"
              >
                ✕
              </button>
            </div>

            <div className="border-b border-line bg-surface-2/40 px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted block mb-1.5">
                Dúvidas rápidas desta tela
              </span>
              <div className="flex flex-wrap gap-1.5">
                {sugestoes.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    disabled={carregando || limiteAtingido}
                    onClick={() => enviarConsulta({ ...s, modulo: modulo.id })}
                    className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-2 hover:border-brand/50 hover:text-brand disabled:opacity-50 transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {historico.length === 0 && (
                <div className="rounded-xl border border-line bg-surface-2/50 p-4 text-xs text-ink-2 space-y-2">
                  <p className="font-semibold text-ink">
                    Busca verificada na base oficial (zero alucinação e zero envio de CNPJ ou valores).
                  </p>
                  <p className="text-muted">
                    Pergunte sobre erros da SEF/SC (ex.: <strong>8002</strong>, <strong>657</strong>), enquadramentos da <strong>LC 214/2025</strong> (CST, cClassTrib) ou rotinas do sistema.
                  </p>
                </div>
              )}

              {historico.map((item) => (
                <div key={item.id} className="space-y-2">
                  <div className="ml-6 rounded-xl bg-brand-soft/60 border border-brand/20 px-3 py-2 text-xs text-ink">
                    <p className="font-medium">{item.pergunta}</p>
                    {item.contexto && (
                      <span className="text-[10.5px] text-brand font-mono mt-0.5 block">{item.contexto}</span>
                    )}
                  </div>

                  <div className="mr-4 rounded-xl border border-line bg-canvas p-3 text-xs text-ink-2 space-y-2.5">
                    <div className="whitespace-pre-line leading-relaxed text-ink">
                      {item.resposta.resposta}
                    </div>

                    {Array.isArray(item.resposta.fontes) && item.resposta.fontes.length > 0 && (
                      <div className="pt-2 border-t border-line/70 space-y-1.5">
                        <span className="text-[10.5px] uppercase tracking-wider text-muted font-semibold block">
                          Fontes citadas
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {item.resposta.fontes.map((f, idx) => (
                            <span
                              key={`${f.fonte}-${f.referencia}-${idx}`}
                              className="inline-flex items-center rounded-md border border-brand/30 bg-brand-soft/40 px-2 py-0.5 text-[11px] font-medium text-brand"
                            >
                              {f.fonte} · {f.referencia}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {!item.resposta.encontrou && (
                      <div className="pt-1">
                        <Link
                          to="/ajuda"
                          onClick={() => setAberta(false)}
                          className="text-[11.5px] font-semibold text-brand underline underline-offset-2"
                        >
                          Abrir Central de Ajuda (FAQ completo) →
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {carregando && (
                <p className="text-xs text-muted animate-pulse" role="status">
                  Consultando base oficial…
                </p>
              )}

              {erro && (
                <div className="rounded-lg border border-debit/40 bg-debit-soft/40 p-2.5 text-xs text-debit" role="alert">
                  {erro}
                </div>
              )}

              {limiteAtingido && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                  Cota mensal atingida ({cota.usadas}/{cota.limite}). Solicite upgrade de plano para ampliar.
                </div>
              )}
            </div>

            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                enviarConsulta({ pergunta, modulo: modulo.id });
              }}
              className="border-t border-line p-3 bg-surface flex gap-2"
            >
              <input
                type="text"
                value={pergunta}
                onChange={(e) => setPergunta(e.target.value)}
                placeholder="Ex.: Erro 8002, nota cancelada, cClassTrib 200003…"
                maxLength={600}
                disabled={carregando || limiteAtingido}
                className="flex-1 text-xs"
                aria-label="Pergunta ao assistente fiscal"
              />
              <button
                type="submit"
                disabled={carregando || limiteAtingido || pergunta.trim().length < 2}
                className="btn-primario px-3.5 text-xs font-semibold"
              >
                Consultar
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
