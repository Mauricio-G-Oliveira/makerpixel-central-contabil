// Testes do controle global de dados de exemplo (desligado por padrão para venda/produção).
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

describe("dadosDemo — sistema inicia zerado e alterna com botão Liga/Desliga", async () => {
  // Simula localStorage + window mínimo em Node
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.window = { dispatchEvent: () => {} };
  globalThis.CustomEvent = class CustomEvent { constructor(t, opts) { this.type = t; this.detail = opts?.detail; } };

  const D = await import("../src/lib/dadosDemo.js");
  const M = await import("../src/lib/multiEscritorio.mjs");

  test("dadosExemploAtivos começa desligado (false) por padrão", () => {
    store.clear();
    assert.equal(D.dadosExemploAtivos(), false);
    const consumo = M.obterConsumoPlano();
    assert.equal(consumo.empresas.total, 0);
    assert.equal(consumo.armazenamento.usadoGb, 0);
  });

  test("alternarDadosExemplo liga e desliga mantendo empresas reais intactas", () => {
    store.clear();
    store.set("notasync:empresas_v3", JSON.stringify([
      { id: "emp-real", cnpj: "12345678000195", razaoSocial: "Empresa Real Cliente Ltda" },
      { id: "emp-1", cnpj: "11222333000181", razaoSocial: "Mercado Modelo Ltda" }
    ]));

    assert.equal(D.alternarDadosExemplo(), true);
    assert.equal(D.dadosExemploAtivos(), true);
    assert.equal(M.obterConsumoPlano().empresas.total, 2);

    assert.equal(D.alternarDadosExemplo(), false);
    assert.equal(D.dadosExemploAtivos(), false);

    // Ao desligar, remove sementes fictícias antigas e preserva a empresa real do cliente
    const restantes = JSON.parse(store.get("notasync:empresas_v3"));
    assert.equal(restantes.length, 1);
    assert.equal(restantes[0].cnpj, "12345678000195");
    assert.equal(M.obterConsumoPlano().empresas.total, 1);
  });

  test("listarEscritorios mostra apenas escritório principal quando demo está desligado e inclui exemplo quando ligado", () => {
    store.clear();
    assert.equal(M.listarEscritorios().length, 1);
    assert.equal(M.listarEscritorios()[0].nomeFantasia, "Escritório Principal");

    D.definirDadosExemploAtivos(true);
    assert.equal(M.listarEscritorios().length, 2);

    D.definirDadosExemploAtivos(false);
    assert.equal(M.listarEscritorios().length, 1);
  });

  test("somente Escritório Modelo (ou Admin no modo estático) pode ver/ativar Dados demo; clientes reais nunca veem", () => {
    store.clear();
    const clienteReal = {
      id: "usr-cli",
      email: "contato@clientereal.com.br",
      perfil: "ADMIN_ESCRITORIO",
      escritorioId: "esc-cliente-1",
      escritorioModelo: false
    };
    const vendedorVitrine = {
      id: "usr-vendas",
      email: "vendas@makerpixel.demo",
      perfil: "ADMIN_ESCRITORIO",
      escritorioId: "00000000-0000-0000-0000-00000000d300",
      escritorioModelo: true
    };

    D.definirDadosExemploAtivos(true);
    assert.equal(D.podeAlternarDadosExemplo(clienteReal), false);
    assert.equal(D.usandoVitrineDemo(clienteReal), false);
    assert.equal(D.emSimulacaoLocal(clienteReal), false);

    assert.equal(D.podeAlternarDadosExemplo(vendedorVitrine), true);
    assert.equal(D.usandoVitrineDemo(vendedorVitrine), true);
    assert.equal(D.emSimulacaoLocal(vendedorVitrine), true);

    D.definirDadosExemploAtivos(false);
    assert.equal(D.usandoVitrineDemo(vendedorVitrine), false);
    assert.equal(D.emSimulacaoLocal(vendedorVitrine), false);
  });
});
