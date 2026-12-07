import { useEffect, useState } from "react";
import { CONFIG } from "./config.js";
import { ehAdminProduto, ehEscritorioModelo, obterSessao } from "./authService.js";

export const CHAVE_DADOS_EXEMPLO = "mp:dados_exemplo_ativos";
export const EVENTO_DADOS_EXEMPLO = "makerpixel:dados_exemplo_mudou";

const CNPJS_DEMO = new Set([
  "11222333000181",
  "22333444000192",
  "33444555000103",
  "44555666000180"
]);

/**
 * Indica se o usuário ligou manualmente a exibição de dados fictícios de exemplo (para demonstrações/vendas).
 * Por padrão vem sempre DESLIGADO (false) para que o sistema abra zerado e pronto para uso comercial real.
 */
export function dadosExemploAtivos() {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(CHAVE_DADOS_EXEMPLO) === "true";
  } catch (e) {
    return false;
  }
}

/**
 * Remove eventuais sementes fictícias gravadas em sessões antigas no localStorage,
 * preservando qualquer empresa, nota ou cadastro real inserido pelo usuário.
 */
export function limparCacheDemoSeDesligado() {
  if (typeof localStorage === "undefined" || dadosExemploAtivos()) return;
  try {
    const rawEmp = localStorage.getItem("notasync:empresas_v3");
    if (rawEmp) {
      const lista = JSON.parse(rawEmp);
      if (Array.isArray(lista)) {
        const filtrada = lista.filter((e) => !CNPJS_DEMO.has(String(e?.cnpj || "").replace(/\D/g, "")));
        if (filtrada.length === 0) localStorage.removeItem("notasync:empresas_v3");
        else if (filtrada.length !== lista.length) localStorage.setItem("notasync:empresas_v3", JSON.stringify(filtrada));
      }
    }

    const rawDocs = localStorage.getItem("notasync:documentos_v3");
    if (rawDocs) {
      const docs = JSON.parse(rawDocs);
      if (Array.isArray(docs)) {
        const filtrados = docs.filter((d) => !String(d?.id || "").startsWith("demo-"));
        if (filtrados.length === 0) localStorage.removeItem("notasync:documentos_v3");
        else if (filtrados.length !== docs.length) localStorage.setItem("notasync:documentos_v3", JSON.stringify(filtrados));
      }
    }

    const rawExec = localStorage.getItem("notasync:execucoes_v3");
    if (rawExec) {
      const execs = JSON.parse(rawExec);
      if (Array.isArray(execs)) {
        const filtradas = execs.filter((x) => !String(x?.id || "").startsWith("exec-demo-"));
        if (filtradas.length === 0) localStorage.removeItem("notasync:execucoes_v3");
        else if (filtradas.length !== execs.length) localStorage.setItem("notasync:execucoes_v3", JSON.stringify(filtradas));
      }
    }

    const rawEsc = localStorage.getItem("mp:escritorios");
    if (rawEsc) {
      const escs = JSON.parse(rawEsc);
      if (Array.isArray(escs) && escs.every((e) => e?.id === "esc-modelo" || e?.id === "esc-teste-3d")) {
        localStorage.removeItem("mp:escritorios");
      }
    }
  } catch (e) {}
}

/**
 * Liga ou desliga o carregamento de dados fictícios de exemplo em toda a aplicação.
 */
export function definirDadosExemploAtivos(ativo) {
  const val = Boolean(ativo);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(CHAVE_DADOS_EXEMPLO, val ? "true" : "false");
    } catch (e) {}
  }
  if (!val) {
    limparCacheDemoSeDesligado();
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENTO_DADOS_EXEMPLO, { detail: { ativo: val } }));
  }
  return val;
}

export function alternarDadosExemplo() {
  return definirDadosExemploAtivos(!dadosExemploAtivos());
}

/**
 * Define quem pode visualizar e alternar o botão "Dados demo: Ligado/Desligado":
 * - Escritório Modelo comercial (funciona tanto em produção quanto no Pages);
 * - Administrador SaaS em modo de demonstração estática (Pages).
 * Clientes reais nunca veem nem ativam sementes fictícias.
 */
export function podeAlternarDadosExemplo(usuario = obterSessao()) {
  if (!usuario) return false;
  return ehEscritorioModelo(usuario) || (CONFIG.modoDemo && ehAdminProduto(usuario));
}

/**
 * Indica se a tela atual deve renderizar a vitrine demonstrativa com dados fictícios em memória.
 */
export function usandoVitrineDemo(usuario = obterSessao(), ativo = dadosExemploAtivos()) {
  if (!ativo) return false;
  return podeAlternarDadosExemplo(usuario);
}

/**
 * Indica se as operações da página devem simular localmente em memória (sem gravar no banco da API).
 */
export function emSimulacaoLocal(usuario = obterSessao()) {
  return Boolean(CONFIG.modoDemo || usandoVitrineDemo(usuario));
}

/**
 * Hook React reativo ao botão global Liga/Desliga de dados de exemplo (restrito por perfil/escritório).
 */
export function useDadosExemplo(usuarioParam) {
  const usuario = usuarioParam !== undefined ? usuarioParam : obterSessao();
  const podeAlternar = podeAlternarDadosExemplo(usuario);
  const [ativoBruto, setAtivoBruto] = useState(() => dadosExemploAtivos());

  useEffect(() => {
    limparCacheDemoSeDesligado();
    const atualizar = () => setAtivoBruto(dadosExemploAtivos());
    window.addEventListener(EVENTO_DADOS_EXEMPLO, atualizar);
    window.addEventListener("storage", atualizar);
    return () => {
      window.removeEventListener(EVENTO_DADOS_EXEMPLO, atualizar);
      window.removeEventListener("storage", atualizar);
    };
  }, []);

  return [podeAlternar && ativoBruto, definirDadosExemploAtivos, podeAlternar];
}
