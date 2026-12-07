/*
 * primeirosPassos.js — Lógica do checklist "Primeiros passos" para administradores do escritório.
 * Verifica o estado real (certificado A1, empresas, primeira busca e equipe cadastrada).
 */
import { CONFIG } from "../config.js";
import apiClient from "../apiClient.mjs";
import { gerarSementesNfceDemo } from "../notasync.mjs";

import { dadosExemploAtivos, usandoVitrineDemo } from "../dadosDemo.js";

export const KEY_CHECKLIST_FORCADO = "mp:primeiros_passos_forcado";
export const KEY_TEM_CERTIFICADO = "notasync:tem_certificado_v3";

/**
 * Calcula o estado de cada um dos 4 passos iniciais a partir dos dados reais.
 */
export function calcularChecklistPrimeirosPassos({
  temCertificado = false,
  empresas = [],
  execucoes = [],
  usuarios = []
} = {}) {
  const qtdEmpresas = Array.isArray(empresas) ? empresas.length : Number(empresas) || 0;
  const qtdExecucoes = Array.isArray(execucoes) ? execucoes.length : Number(execucoes) || 0;
  const qtdUsuarios = Array.isArray(usuarios) ? usuarios.length : Number(usuarios) || 0;

  const itens = [
    {
      id: "certificado",
      titulo: "Certificado enviado",
      descricao: "Suba o certificado digital A1 (.pfx/.p12) do contador no Cofre Seguro.",
      concluido: Boolean(temCertificado),
      rota: "/notasync",
      labelLink: "Enviar certificado"
    },
    {
      id: "empresas",
      titulo: "Empresas importadas",
      descricao: "Adicione os CNPJs dos clientes no NotaSync (CSV ou manual).",
      concluido: qtdEmpresas > 0,
      rota: "/notasync",
      labelLink: "Importar empresas"
    },
    {
      id: "primeira-busca",
      titulo: "Primeira busca concluída",
      descricao: "Execute ou aguarde a primeira consulta automática na SEF/SC.",
      concluido: qtdExecucoes > 0,
      rota: "/notasync",
      labelLink: "Ver buscas"
    },
    {
      id: "equipe",
      titulo: "Equipe cadastrada",
      descricao: "Cadastre ao menos um colega de equipe com acesso aos módulos liberados.",
      concluido: qtdUsuarios > 1,
      rota: "/usuarios",
      labelLink: "Cadastrar usuários"
    }
  ];

  const concluidos = itens.filter((i) => i.concluido).length;
  const tudoFeito = concluidos === itens.length;

  return {
    itens,
    concluidos,
    total: itens.length,
    tudoFeito
  };
}

/**
 * Define se o cartão "Primeiros passos" deve aparecer no Início.
 * Some automaticamente quando tudo estiver feito, salvo se o usuário pedir para mostrar de novo na Ajuda.
 */
export function deveExibirChecklist({ tudoFeito, forcarMostrar = false } = {}) {
  return !tudoFeito || Boolean(forcarMostrar);
}

export function isChecklistForcado() {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(KEY_CHECKLIST_FORCADO) === "1";
  } catch (e) {
    return false;
  }
}

export function definirChecklistForcado(ativo) {
  if (typeof localStorage === "undefined") return;
  try {
    if (ativo) localStorage.setItem(KEY_CHECKLIST_FORCADO, "1");
    else localStorage.removeItem(KEY_CHECKLIST_FORCADO);
  } catch (e) {}
}

/**
 * Lê o estado persistido localmente (modo demonstração e fallback offline).
 */
export function lerEstadoLocalPrimeirosPassos() {
  const mostrarDemo = usandoVitrineDemo() || Boolean(CONFIG.modoDemo && dadosExemploAtivos());
  let temCertificado = mostrarDemo;
  let empresas = [];
  let execucoes = [];
  let usuarios = [];

  if (typeof localStorage !== "undefined") {
    try {
      const rawCert = localStorage.getItem(KEY_TEM_CERTIFICADO);
      if (rawCert !== null && !mostrarDemo) temCertificado = rawCert === "1";
    } catch (e) {}

    try {
      const rawEmp = localStorage.getItem("notasync:empresas_v3");
      if (rawEmp) empresas = JSON.parse(rawEmp);
      else if (mostrarDemo) empresas = gerarSementesNfceDemo().empresas;
    } catch (e) {}

    try {
      const rawExec = localStorage.getItem("notasync:execucoes_v3");
      if (rawExec) execucoes = JSON.parse(rawExec);
      else if (mostrarDemo) execucoes = gerarSementesNfceDemo().execucoes;
    } catch (e) {}

    try {
      const rawUsers = localStorage.getItem("mp:usuarios") || localStorage.getItem("auth:usuarios");
      if (rawUsers) usuarios = JSON.parse(rawUsers);
    } catch (e) {}
  }

  return { temCertificado, empresas, execucoes, usuarios };
}

/**
 * Carrega o estado real dos Primeiros Passos (da API em produção ou localStorage no modo demo/offline).
 */
export async function carregarEstadoChecklist() {
  const local = lerEstadoLocalPrimeirosPassos();

  if (CONFIG.modoDemo || !CONFIG.apiUrl || usandoVitrineDemo()) {
    return calcularChecklistPrimeirosPassos(local);
  }

  let { temCertificado, empresas, execucoes, usuarios } = local;
  try {
    const [certRes, empRes, execRes] = await Promise.allSettled([
      apiClient.get("/api/v1/certificados/ativo"),
      apiClient.get("/api/v1/notasync/empresas"),
      apiClient.get("/api/v1/notasync/execucoes")
    ]);

    if (certRes.status === "fulfilled") {
      temCertificado = Boolean(certRes.value && (certRes.value.id || certRes.value.documento || certRes.value.titular));
    }
    if (empRes.status === "fulfilled" && Array.isArray(empRes.value)) {
      empresas = empRes.value;
    }
    if (execRes.status === "fulfilled" && Array.isArray(execRes.value)) {
      execucoes = execRes.value;
    }
  } catch (e) {}

  return calcularChecklistPrimeirosPassos({ temCertificado, empresas, execucoes, usuarios });
}
