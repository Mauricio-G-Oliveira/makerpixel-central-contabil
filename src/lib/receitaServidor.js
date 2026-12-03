/*
 * Cliente da Calculadora RTC da Receita Federal via API da Central Contábil (/api/v1/reforma).
 * Em modo demonstração ou quando desconectado do backend, falha graciosamente para o caller decidir
 * se executa simulação local transparente (regras LC 214/2025).
 */
import apiClient from "./apiClient.mjs";
import { CONFIG } from "./config.js";

export const RECEITA_NO_SERVIDOR = !CONFIG.modoDemo && !!CONFIG.apiUrl;

/** { versaoApp, versaoDb, dataVersaoDb, descricaoVersaoDb, statusServico } */
export const versaoReceita = () => apiClient.get("/api/v1/reforma/versao");

/** operacao: OperacaoInput (montarOperacao(...).operacao) → resposta ROC da Receita Federal. */
export const calcularNaReceita = (operacao) => apiClient.post("/api/v1/reforma/calcular", operacao);

/** payload: campos NF-e/NFC-e → { baseRG, baseIS, baseSN, avisos } */
export const calcularBaseUnificadaNaReceita = (payload) =>
  apiClient.post("/api/v1/reforma/base-calculo-unificada", payload);
