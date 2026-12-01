import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Icone from "../componentes/Icone.jsx";
import { CATEGORIAS_FAQ, FAQ, buscarFaq, resolverItemPorHash } from "../lib/ajuda/faq.js";
import { perguntar } from "../lib/ajuda/assistente.js";
import { definirChecklistForcado, isChecklistForcado } from "../lib/ajuda/primeirosPassos.js";
import { CONFIG } from "../lib/config.js";
import { Suporte } from "../lib/suporte.js";
import { useAuth } from "../lib/auth.jsx";
import { useAvisos } from "../componentes/Avisos.jsx";

export default function Ajuda() {
  const { usuario } = useAuth();
  const { aviso } = useAvisos();
  const ehAdmin = Boolean(usuario && (usuario.perfil === "admin" || usuario.perfil === "ADMIN_PRODUTO"));
  const [checklistForcado, setChecklistForcado] = useState(() => isChecklistForcado());
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const categoriaUrl = searchParams.get("categoria") || "";

  const itemInicialHash = resolverItemPorHash(location.hash);
  const [termo, setTermo] = useState("");
  const [categoria, setCategoria] = useState(itemInicialHash ? "" : categoriaUrl);
  const [abertas, setAbertas] = useState(() => new Set(itemInicialHash ? [itemInicialHash.id] : []));
  const itemRefs = useRef({});

  // Sincroniza filtro quando muda ?categoria= na URL
  useEffect(() => {
    if (!location.hash) setCategoria(categoriaUrl);
  }, [categoriaUrl, location.hash]);

  // Quando há hash (#id) na URL, garante exibição do item, abre o acordeão e rola até ele
  useEffect(() => {
    const existe = resolverItemPorHash(location.hash);
    if (!existe) return;

    setCategoria("");
    setTermo("");
    setAbertas((prev) => {
      const novo = new Set(prev);
      novo.add(existe.id);
      return novo;
    });

    setTimeout(() => {
      const el = itemRefs.current[existe.id];
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }, [location.hash]);

  const temBusca = termo.trim().length > 0;
  const resultados = useMemo(() => {
    if (temBusca) {
      return perguntar(termo, categoria ? [categoria] : null, 7);
    }
    return buscarFaq({ itens: FAQ, categoria, termo: "" });
  }, [temBusca, categoria, termo]);

  const selecionarCategoria = (catId) => {
    setCategoria(catId);
    if (catId) {
      setSearchParams({ categoria: catId });
    } else {
      setSearchParams({});
    }
  };

  const alternarItem = (id) => {
    setAbertas((prev) => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  };

  const reexibirPrimeirosPassos = () => {
    definirChecklistForcado(true);
    setChecklistForcado(true);
    aviso("Checklist \"Primeiros passos\" ativado para aparecer de novo na tela Início.");
  };

  const cfgSuporte = (CONFIG && CONFIG.suporte) || {};
  const whatsappLimpo = String(cfgSuporte.whatsapp || "").replace(/\D/g, "");
  const linkSuporte = whatsappLimpo
    ? Suporte.linkWhatsApp(
        whatsappLimpo,
        Suporte.mensagem({
          tipo: "duvida",
          atendente: cfgSuporte.nome || "",
          usuario: usuario?.email || usuario?.nome || "",
          tela: "Central de Ajuda (FAQ)"
        })
      )
    : null;

  const nomeCategoria = (catId) => {
    const cat = CATEGORIAS_FAQ.find((c) => c.id === catId);
    return cat ? cat.nome : catId;
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Cabeçalho e Busca */}
      <div className="cartao p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Icone nome="ajuda" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-ink">Central de Ajuda (FAQ)</h2>
              <p className="text-sm text-muted">
                Respostas diretas e sem complicação sobre o uso da Central Contábil no dia a dia.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-muted bg-surface-2 px-2.5 py-1 rounded-full self-start sm:self-center">
            {resultados.length} {resultados.length === 1 ? "pergunta" : "perguntas"}
          </span>
        </div>

        {/* Barra de Busca ("Pergunte do seu jeito") */}
        <div className="relative">
          <label htmlFor="faq-busca" className="sr-only">
            Pergunte do seu jeito na Central de Ajuda
          </label>
          <input
            id="faq-busca"
            type="search"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Pergunte do seu jeito. Ex.: por que minha empresa está pendente de vínculo?"
            className="w-full h-11 px-4 rounded-xl border border-line-strong bg-surface text-ink text-sm focus:outline-none focus:border-brand"
          />
          {termo && (
            <button
              type="button"
              onClick={() => setTermo("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-ink px-2 py-1"
            >
              Limpar
            </button>
          )}
        </div>

        {/* Filtros por Categoria */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
          <button
            type="button"
            onClick={() => selecionarCategoria("")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              !categoria
                ? "bg-brand-soft border-brand text-brand"
                : "bg-surface border-line text-ink-2 hover:bg-surface-2"
            }`}
          >
            Todas ({FAQ.length})
          </button>
          {CATEGORIAS_FAQ.map((cat) => {
            const ativo = categoria === cat.id;
            const qtd = FAQ.filter((i) => i.categoria === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selecionarCategoria(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  ativo
                    ? "bg-brand-soft border-brand text-brand"
                    : "bg-surface border-line text-ink-2 hover:bg-surface-2"
                }`}
              >
                {cat.nome} ({qtd})
              </button>
            );
          })}
        </div>
      </div>

      {/* Resultados da Busca Livre ou Lista por Categoria */}
      {resultados.length === 0 ? (
        <div className="cartao p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            Nenhuma pergunta encontrada para essa busca.
          </p>
          <p className="text-xs text-muted">
            Tente usar palavras mais simples, outro jeito de perguntar ou limpe o filtro de categoria.
          </p>
          <button
            type="button"
            onClick={() => {
              setTermo("");
              selecionarCategoria("");
            }}
            className="btn-contorno btn-sm"
          >
            Mostrar todas as perguntas
          </button>
        </div>
      ) : temBusca ? (
        <div className="space-y-5">
          {/* Resposta mais provável (aberta no topo) */}
          {(() => {
            const melhor = resultados[0];
            return (
              <section
                id={melhor.id}
                ref={(el) => {
                  itemRefs.current[melhor.id] = el;
                }}
                aria-label="Resposta mais provável"
                className="cartao p-5 border-brand/50 bg-brand-soft/15 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand">
                    Resposta mais provável
                  </span>
                  <span className="inline-block text-[11px] font-semibold text-brand bg-brand-soft px-2.5 py-0.5 rounded-full">
                    {nomeCategoria(melhor.categoria)}
                  </span>
                </div>
                <h3 className="text-base font-bold text-ink leading-snug">
                  {melhor.pergunta}
                </h3>
                <p className="text-[14px] leading-relaxed text-ink-2 whitespace-pre-line">
                  {melhor.resposta}
                </p>
                {melhor.telaRelacionada && (
                  <div className="pt-1">
                    <Link
                      to={melhor.telaRelacionada.rota}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                    >
                      <span>{melhor.telaRelacionada.label || "Ir para a tela"}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                )}
              </section>
            );
          })()}

          {/* Outras parecidas em acordeão */}
          {resultados.length > 1 && (
            <section className="space-y-2.5" aria-label="Outras parecidas">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted px-1">
                Outras parecidas ({resultados.length - 1})
              </h3>
              {resultados.slice(1).map((item) => {
                const aberta = abertas.has(item.id);
                return (
                  <div
                    key={item.id}
                    id={item.id}
                    ref={(el) => {
                      itemRefs.current[item.id] = el;
                    }}
                    className="cartao overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      aria-expanded={aberta}
                      aria-controls={`faq-resp-${item.id}`}
                      onClick={() => alternarItem(item.id)}
                      className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-surface-2/50 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <span className="inline-block text-[11px] font-semibold text-brand bg-brand-soft px-2 py-0.5 rounded-full">
                          {nomeCategoria(item.categoria)}
                        </span>
                        <h4 className="text-[15px] font-semibold text-ink leading-snug">
                          {item.pergunta}
                        </h4>
                      </div>
                      <Icone
                        nome="seta"
                        className={`w-5 h-5 text-muted shrink-0 mt-1 transition-transform ${
                          aberta ? "rotate-180 text-brand" : ""
                        }`}
                      />
                    </button>

                    {aberta && (
                      <div
                        id={`faq-resp-${item.id}`}
                        className="px-5 pb-4 pt-1 border-t border-line/60 bg-surface-2/30 space-y-3"
                      >
                        <p className="text-[14px] leading-relaxed text-ink-2 whitespace-pre-line">
                          {item.resposta}
                        </p>
                        {item.telaRelacionada && (
                          <div className="pt-1">
                            <Link
                              to={item.telaRelacionada.rota}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                            >
                              <span>{item.telaRelacionada.label || "Ir para a tela"}</span>
                              <span aria-hidden="true">→</span>
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {resultados.map((item) => {
            const aberta = abertas.has(item.id);
            const selecionadaPorHash = location.hash === `#${item.id}`;
            return (
              <div
                key={item.id}
                id={item.id}
                ref={(el) => {
                  itemRefs.current[item.id] = el;
                }}
                className={`cartao overflow-hidden transition-colors ${
                  selecionadaPorHash ? "border-brand ring-1 ring-brand/40" : ""
                }`}
              >
                <button
                  type="button"
                  aria-expanded={aberta}
                  aria-controls={`faq-resp-${item.id}`}
                  onClick={() => alternarItem(item.id)}
                  className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-surface-2/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block text-[11px] font-semibold text-brand bg-brand-soft px-2 py-0.5 rounded-full">
                      {nomeCategoria(item.categoria)}
                    </span>
                    <h3 className="text-[15px] font-semibold text-ink leading-snug">
                      {item.pergunta}
                    </h3>
                  </div>
                  <Icone
                    nome="seta"
                    className={`w-5 h-5 text-muted shrink-0 mt-1 transition-transform ${
                      aberta ? "rotate-180 text-brand" : ""
                    }`}
                  />
                </button>

                {aberta && (
                  <div
                    id={`faq-resp-${item.id}`}
                    className="px-5 pb-4 pt-1 border-t border-line/60 bg-surface-2/30 space-y-3"
                  >
                    <p className="text-[14px] leading-relaxed text-ink-2 whitespace-pre-line">
                      {item.resposta}
                    </p>
                    {item.telaRelacionada && (
                      <div className="pt-1">
                        <Link
                          to={item.telaRelacionada.rota}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                        >
                          <span>{item.telaRelacionada.label || "Ir para a tela"}</span>
                          <span aria-hidden="true">→</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Opção para reexibir o checklist Primeiros passos no Início (apenas admin) */}
      {ehAdmin && (
        <div className="cartao p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <strong className="text-xs font-semibold text-ink block">
              Checklist "Primeiros passos" da tela Início
            </strong>
            <p className="text-xs text-muted">
              Quando todas as etapas são concluídas, o cartão some do Início. Se quiser revisar, você pode reexibir aqui.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={reexibirPrimeirosPassos}
              className="btn-contorno btn-sm text-xs"
            >
              {checklistForcado ? "Checklist visível no Início" : "Mostrar de novo"}
            </button>
            {checklistForcado && (
              <Link to="/" className="text-xs font-semibold text-brand hover:underline whitespace-nowrap">
                Ir para o Início →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Rodapé Fixo de Suporte */}
      <div className="cartao p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-2/40">
        <div className="space-y-0.5">
          <strong className="text-sm text-ink block">Não achou o que precisava?</strong>
          <p className="text-xs text-muted">
            Fale direto com a nossa equipe pelo WhatsApp para tirar sua dúvida.
          </p>
        </div>
        {linkSuporte ? (
          <a
            href={linkSuporte}
            target="_blank"
            rel="noopener noreferrer"
            className="btn h-10 px-4 bg-[#1F8A4C] hover:bg-[#18733F] text-white text-xs font-semibold shrink-0"
          >
            Não achou? Fale com o suporte
          </a>
        ) : (
          <span className="text-xs text-muted">Use o botão Suporte no canto inferior direito.</span>
        )}
      </div>
    </div>
  );
}
