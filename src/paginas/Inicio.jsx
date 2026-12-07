import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import Icone from "../componentes/Icone.jsx";
import { escritorioAtivo, obterConsumoPlano, podeUsarModulo } from "../lib/multiEscritorio.mjs";
import {
  carregarEstadoChecklist,
  calcularChecklistPrimeirosPassos,
  definirChecklistForcado,
  deveExibirChecklist,
  isChecklistForcado,
  lerEstadoLocalPrimeirosPassos
} from "../lib/ajuda/primeirosPassos.js";

import { useDadosExemplo } from "../lib/dadosDemo.js";
import { ehEscritorioModelo } from "../lib/authService.js";

export default function Inicio() {
  const { usuario, pode } = useAuth();
  const [dadosExemplo, definirDadosExemplo, podeAlternarDemo] = useDadosExemplo(usuario);
  const [versaoEsc, setVersaoEsc] = useState(0);
  const ehAdmin = Boolean(usuario && (usuario.perfil === "admin" || usuario.perfil === "ADMIN_PRODUTO"));
  const ehVitrineModelo = ehEscritorioModelo(usuario);
  const [checklist, setChecklist] = useState(() => calcularChecklistPrimeirosPassos(lerEstadoLocalPrimeirosPassos()));
  const [forcarChecklist, setForcarChecklist] = useState(() => isChecklistForcado());

  useEffect(() => {
    const f = () => setVersaoEsc((v) => v + 1);
    window.addEventListener("makerpixel:escritorio_mudou", f);
    return () => window.removeEventListener("makerpixel:escritorio_mudou", f);
  }, []);

  useEffect(() => {
    if (!ehAdmin) return;
    let ativo = true;
    carregarEstadoChecklist().then((res) => {
      if (ativo) setChecklist(res);
    });
    return () => { ativo = false; };
  }, [ehAdmin, versaoEsc, dadosExemplo]);

  const mostrarChecklist = ehAdmin && deveExibirChecklist({
    tudoFeito: checklist.tudoFeito,
    forcarMostrar: forcarChecklist
  });

  const esc = useMemo(() => escritorioAtivo(), [versaoEsc, dadosExemplo]);
  const consumo = useMemo(() => obterConsumoPlano(esc?.id || null), [esc, dadosExemplo]);

  const modulos = [
    {
      id: "notasync",
      titulo: "NotaSync",
      subtitulo: "SEF/SC & DF-e na Nuvem",
      desc: "Captura automática de NFC-e, NF-e e CT-e com certificado digital seguro no cofre.",
      icone: "notasync",
      rota: "/notasync",
      badge: "Fiscal"
    },
    {
      id: "reforma",
      titulo: "Reforma Tributária",
      subtitulo: "Auditor IBS/CBS & RTC",
      desc: "Conferência de alíquotas, cClassTrib, CST e cálculo automático que usa a calculadora da Receita Federal (serviço público em piloto).",
      icone: "ibs",
      rota: "/ibs-cbs",
      badge: "Fiscal"
    },
    {
      id: "danfse",
      titulo: "DANFSe",
      subtitulo: "NFS-e Nacional WASM",
      desc: "Emissão e impressão ultrarrápida no padrão nacional de NFS-e direto pelo navegador.",
      icone: "danfse",
      rota: "/danfse",
      badge: "Fiscal"
    },
    {
      id: "xml-excel",
      titulo: "XML → Excel",
      subtitulo: "Conversão e Exportação",
      desc: "Transforme pacotes de XML em planilhas estruturadas e detalhadas por item de produto e imposto.",
      icone: "excel",
      rota: "/xml-excel",
      badge: "Produtividade"
    },
    {
      id: "em-dia",
      titulo: "Em Dia",
      subtitulo: "Gestão Diária de Obrigações",
      desc: "O que cada empresa precisa no mês, quem está cuidando e o status em tempo real com tarefas automáticas.",
      icone: "emdia",
      rota: "/em-dia",
      badge: "Operacional"
    }
  ];

  return (
    <div className="space-y-8">
      {/* Cabeçalho de Boas-vindas */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Olá, {usuario ? usuario.nome.split(" ")[0] : "Contador"}! 👋
          </h1>
          <p className="text-muted text-sm mt-1">
            Painel de controle de{" "}
            <strong>{usuario?.nomeEscritorio || (esc ? (esc.nomeFantasia || esc.razaoSocial) : "Central Contábil")}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {podeAlternarDemo && (
            <button
              type="button"
              onClick={() => definirDadosExemplo(!dadosExemplo)}
              className={
                "text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 border transition-colors " +
                (dadosExemplo
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-line bg-surface-2 text-ink-2 hover:border-brand/50")
              }
            >
              <span>{dadosExemplo ? "🧪 Desligar dados de exemplo" : "🧪 Ativar dados de exemplo"}</span>
            </button>
          )}
          {ehAdmin && (
            <Link
              to="/admin-makerpixel"
              className="btn-contorno text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <span>🏢 Gerenciar Escritório</span>
            </Link>
          )}
          {ehVitrineModelo && !ehAdmin && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <span>🏪 Vitrine Comercial — Demonstração</span>
            </span>
          )}
        </div>
      </div>

      {/* Checklist "Primeiros passos" para Admin do Escritório */}
      {mostrarChecklist && (
        <section className="cartao p-5 border-brand/30 bg-brand-soft/15 space-y-4" aria-label="Primeiros passos">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-ink">Primeiros passos do escritório</h2>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-soft text-brand">
                  {checklist.concluidos} de {checklist.total} concluídos
                </span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Acompanhe as etapas iniciais de ativação. Os itens marcam sozinhos conforme você configura o sistema.
              </p>
            </div>
            {checklist.tudoFeito && (
              <button
                type="button"
                onClick={() => {
                  definirChecklistForcado(false);
                  setForcarChecklist(false);
                }}
                className="btn-fantasma btn-sm text-xs self-start sm:self-center"
              >
                Ocultar
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {checklist.itens.map((passo, idx) => (
              <div
                key={passo.id}
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-colors ${
                  passo.concluido
                    ? "bg-surface/80 border-credit/40"
                    : "bg-surface border-line"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5 ${
                      passo.concluido
                        ? "bg-ok-soft text-credit"
                        : "bg-surface-2 text-muted border border-line"
                    }`}
                  >
                    {passo.concluido ? "✓" : idx + 1}
                  </span>
                  <div className="min-w-0">
                    <strong className={`block text-sm ${passo.concluido ? "text-ink" : "text-ink"}`}>
                      {passo.titulo}
                    </strong>
                    <p className="text-xs text-muted mt-0.5 leading-snug">{passo.descricao}</p>
                  </div>
                </div>
                <Link
                  to={passo.rota}
                  className="text-xs font-semibold text-brand hover:underline whitespace-nowrap shrink-0 mt-0.5"
                >
                  {passo.labelLink} →
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cartões de Consumo do Plano */}
      {consumo && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="cartao p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>USUÁRIOS ATIVOS</span>
              <span>👥</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink">{consumo.usuarios.total}</span>
              <span className="text-xs text-muted">/ {consumo.usuarios.limite} contratados</span>
            </div>
            <div className="mt-3 w-full bg-surface-2 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-brand h-full rounded-full transition-all"
                style={{ width: `${Math.min(consumo.usuarios.percentual, 100)}%` }}
              />
            </div>
          </div>

          <div className="cartao p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>EMPRESAS ATENDIDAS</span>
              <span>🏢</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink">{consumo.empresas.total}</span>
              <span className="text-xs text-muted">/ {consumo.empresas.limite} do plano</span>
            </div>
            <div className="mt-3 w-full bg-surface-2 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-credit h-full rounded-full transition-all"
                style={{ width: `${Math.min(consumo.empresas.percentual, 100)}%` }}
              />
            </div>
          </div>

          <div className="cartao p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>ARMAZENAMENTO SEGURO</span>
              <span>💾</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink">{consumo.armazenamento.usadoGb} GB</span>
              <span className="text-xs text-muted">/ {consumo.armazenamento.limiteGb} GB</span>
            </div>
            <div className="mt-3 w-full bg-surface-2 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-info h-full rounded-full transition-all"
                style={{ width: `${Math.min(consumo.armazenamento.percentual, 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Grade de Ferramentas / Módulos Ativos */}
      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Ferramentas Disponíveis</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {modulos.map((m) => {
            const liberado = pode(m.id) && podeUsarModulo(esc, m.id);
            return (
              <Link
                key={m.id}
                to={m.rota}
                className={`cartao p-5 flex flex-col justify-between group transition-all duration-200 hover:shadow-md hover:border-brand/40 ${
                  !liberado ? "opacity-75" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Icone nome={m.icone} className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface-2 text-muted border border-line">
                      {m.badge}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-ink group-hover:text-brand transition-colors">
                    {m.titulo}
                  </h3>
                  <p className="text-xs font-medium text-brand mb-2">{m.subtitulo}</p>
                  <p className="text-xs text-muted leading-relaxed">{m.desc}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs font-semibold text-brand">
                  <span>Acessar ferramenta</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
