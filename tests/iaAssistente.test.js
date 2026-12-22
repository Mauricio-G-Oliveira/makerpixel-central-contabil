const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

describe("iaAssistente — RAG Custo Zero Etapa 2 (fontes, limite, privacidade e modo demo)", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.window = { dispatchEvent: () => {} };
  globalThis.CustomEvent = class CustomEvent {
    constructor(t, opts) {
      this.type = t;
      this.detail = opts?.detail;
    }
  };

  const IA = await import("../src/lib/iaAssistente.js");

  test("montarPayloadPerguntaIa gera contextoTela somente com codigoErro/cst/cClassTrib e omite CNPJ/nome/valor", () => {
    const payload = IA.montarPayloadPerguntaIa({
      pergunta: "Divergência na nota do CNPJ 11.222.333/0001-81 com CST 200",
      modulo: "ibs-cbs",
      cst: "200",
      cClassTrib: "200003",
      empresaNome: "Cliente Secreto Ltda",
      valorTotal: 4500.0
    });

    assert.equal(payload.modulo, "ibs-cbs");
    assert.deepEqual(payload.contextoTela, {
      codigoErro: null,
      cst: "200",
      cClassTrib: "200003"
    });
    assert.ok(!payload.pergunta.includes("11.222.333/0001-81"));
    assert.ok(payload.pergunta.includes("[CNPJ_OMITIDO]"));
    assert.equal(payload.empresaNome, undefined);
    assert.equal(payload.valorTotal, undefined);
  });

  test("modo demo encontra cStat 8002 no topo com fonte e referencia", () => {
    store.clear();
    const res = IA.consultarBaseLocal({
      pergunta: "Deu erro 8002 no SAT",
      modulo: "notasync",
      codigoErro: "8002"
    });

    assert.equal(res.encontrou, true);
    assert.ok(res.fontes.length >= 1);
    assert.equal(res.fontes[0].referencia, "cStat 8002");
    assert.ok(res.fontes[0].fonte.includes("SEF/SC"));
  });

  test("sinônimo fiscal no modo demo encontra cancelamento e erro 8002", () => {
    store.clear();
    const rCancel = IA.consultarBaseLocal({ pergunta: "Como funciona nota cancelada?" });
    assert.equal(rCancel.encontrou, true);
    assert.ok(rCancel.resposta.includes("CANCELADA"));

    const rVinculo = IA.consultarBaseLocal({ pergunta: "contador nao vinculado no portal" });
    assert.equal(rVinculo.encontrou, true);
    assert.equal(rVinculo.fontes[0].referencia, "cStat 8002");
  });

  test("recusa honestamente sem fontes quando assunto não está na base", () => {
    store.clear();
    const res = IA.consultarBaseLocal({ pergunta: "Qual o resultado da loteria ontem?" });

    assert.equal(res.encontrou, false);
    assert.equal(res.fontes.length, 0);
    assert.ok(res.resposta.includes("Suporte MakerPixel"));
    assert.ok(res.resposta.includes("Calculadora RTC"));
  });

  test("bloqueia no limite mensal com erro status 429", () => {
    store.clear();
    IA.consultarBaseLocal({ pergunta: "erro 8002", codigoErro: "8002" }, { limite: 2 });
    IA.consultarBaseLocal({ pergunta: "cesta basica", cClassTrib: "200003" }, { limite: 2 });

    assert.throws(
      () => IA.consultarBaseLocal({ pergunta: "terceira", codigoErro: "657" }, { limite: 2 }),
      (err) => err && err.status === 429
    );
  });
});
