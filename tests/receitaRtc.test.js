// Calculadora RTC da Receita Federal (src/lib/receitaRtc.mjs) e camposDoItem (src/lib/ibsCbs.mjs).
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const R = require("../src/lib/receitaRtc.mjs");
const Ibs = require("../src/lib/ibsCbs.mjs");

const XML = `<nfeProc><NFe><infNFe Id="NFe42261100000000000191550010000090011000000010" versao="4.00"><ide><cUF>42</cUF><mod>55</mod>
<nNF>9001</nNF><dhEmi>2026-11-20T10:15:00-03:00</dhEmi><cMunFG>4218707</cMunFG></ide></infNFe></NFe></nfeProc>`;

const item = (o) => Object.assign({
  nItem: "1",
  found: true,
  cst: "000",
  cClassTrib: "000001",
  ncm: "8471.30.12",
  bc: 1000,
  vProd: 1000,
  qCom: 2,
  vCbs: 9,
  vIbsUf: 1,
  vIbsMun: 0
}, o);

describe("Receita RTC — contexto da nota", () => {
  test("lê data, modelo, município, UF e chave", () => {
    const c = R.contextoNota(XML);
    assert.deepEqual(c, {
      chave: "42261100000000000191550010000090011000000010",
      dhEmi: "2026-11-20T10:15:00-03:00",
      modelo: "55",
      municipio: "4218707",
      uf: "SC"
    });
    assert.deepEqual(R.contextoNota("<x/>"), { chave: "", dhEmi: "", modelo: "", municipio: "", uf: "" });
  });

  test("data no formato da Receita", () => {
    assert.equal(R.dataHoraReceita("2026-11-20T10:15-03:00"), "2026-11-20T10:15:00-03:00");
    assert.equal(R.dataHoraReceita("2026-11-20"), "2026-11-20T12:00:00-03:00");
    assert.equal(R.dataHoraReceita("20/11/2026"), "");
  });
});

describe("Receita RTC — OperacaoInput e 2027", () => {
  test("monta OperacaoInput e separa itens sem grupo/cClassTrib", () => {
    const ctx = R.contextoNota(XML);
    const r = R.montarOperacao(
      [item(), item({ nItem: "2", cClassTrib: "" }), item({ nItem: "3", found: false }), item({ nItem: "4", bc: null, vProd: 50.456 })],
      ctx,
      "nota-1"
    );
    assert.equal(r.erro, null);
    assert.deepEqual(r.enviados, [1, 4]);
    assert.deepEqual(r.fora.map((f) => f.nItem), [2, 3]);
    assert.deepEqual(r.operacao, {
      id: "nota-1",
      versao: "1.0.0",
      dhFatoGerador: "2026-11-20T10:15:00-03:00",
      municipio: 4218707,
      uf: "SC",
      tpDoc: 55,
      itens: [
        { numero: 1, cst: "000", cClassTrib: "000001", baseCalculo: 1000, ncm: "84713012", quantidade: 2, unidade: "UN" },
        { numero: 4, cst: "000", cClassTrib: "000001", baseCalculo: 50.46, ncm: "84713012", quantidade: 2, unidade: "UN" }
      ]
    });
  });

  test("recusa nota sem data, sem município ou de 2027 sem alíquotas nominais", () => {
    assert.match(R.montarOperacao([item()], { municipio: "4218707" }).erro, /Data de emissão/);
    assert.match(R.montarOperacao([item()], { dhEmi: "2026-11-20" }).erro, /cMunFG/);
    assert.match(R.montarOperacao([item()], { dhEmi: "2027-01-05", municipio: "4218707" }).erro, /2027/);
    assert.match(R.montarOperacao([item({ found: false })], { dhEmi: "2026-11-20", municipio: "4218707" }).erro, /Nenhum item/);
  });

  test("aceita 2027 quando alíquotas nominais são informadas", () => {
    const r = R.montarOperacao(
      [item({ nItem: "1", ncm: "", nbs: "122011200", cst: "200", cClassTrib: "200028", bc: 1200 })],
      { dhEmi: "2027-03-10", municipio: "4314902", uf: "RS", aliquotasNominais: { cbs: 8.8, ibsEstadual: 0.05, ibsMunicipal: 0.05 } },
      "op-2027"
    );
    assert.equal(r.erro, null);
    assert.equal(r.operacao.itens[0].nbs, "122011200");
    assert.deepEqual(r.operacao.itens[0].aliquotasNominais, { cbs: 8.8, ibsEstadual: 0.05, ibsMunicipal: 0.05 });
  });
});

const ROC = {
  objetos: [
    {
      nObj: 1,
      tribCalc: {
        IBSCBS: {
          CST: "000",
          cClassTrib: "000001",
          gIBSCBS: {
            vBC: "1000.00",
            gIBSUF: { pIBSUF: "0.1000", vIBSUF: "1.00", memoriaCalculo: "1000 x 0,1%" },
            gIBSMun: { pIBSMun: "0.0000", vIBSMun: "0.00" },
            vIBS: "1.00",
            gCBS: { pCBS: "0.9000", vCBS: "9.00", memoriaCalculo: "1000 x 0,9%" }
          }
        }
      }
    },
    {
      nobj: 4,
      tribcalc: {
        ibscbs: {
          cst: "200",
          cclasstrib: "200003",
          gibscbs: {
            vbc: 50.46,
            gibsuf: { pibsuf: 0.1, vibsuf: 0.02, gred: { pRedAliq: 60, pAliqEfet: 0.04 } },
            gibsmun: { pibsmun: 0, vibsmun: 0 },
            gcbs: { pcbs: 0.9, vcbs: 0.18 }
          }
        }
      }
    }
  ]
};

describe("Receita RTC — resposta e comparação", () => {
  test("lê item a item (case-insensitive) com gRed e compara tolerância 1 centavo", () => {
    const l = R.lerResultado(ROC);
    assert.deepEqual([l[1].vBC, l[1].vCbs, l[1].vIbsUf, l[1].vIbsMun, l[1].vIbs, l[1].memoria.length], [1000, 9, 1, 0, 1, 2]);
    assert.deepEqual([l[4].cst, l[4].vCbs, l[4].vIbsUf, l[4].redUf], ["200", 0.18, 0.02, { pRedAliq: 60, pAliqEfet: 0.04 }]);
    assert.deepEqual(R.lerResultado(null), {});

    assert.deepEqual(R.compararComReceita(item(), l[1]), { nivel: "ok", msgs: [] });
    assert.equal(R.compararComReceita(item({ vCbs: 9.01 }), l[1]).nivel, "ok");
    const e = R.compararComReceita(item({ vCbs: 10, bc: 1100 }), l[1]);
    assert.equal(e.nivel, "erro");
    assert.equal(e.msgs.length, 2);
  });

  test("mensagens de erro e formatação de versão", () => {
    assert.equal(R.mensagemErro('{"titulo":"Erro de validação","objects":[{"userMessage":"cClassTrib inválido"}]}'), "Erro de validação · cClassTrib inválido");
    assert.equal(R.textoVersao({ versaoApp: "1.7.3-a286b4b3", versaoDb: "V0074", dataVersaoDb: "2026-11-26" }), "Regras da Receita: V0074 de 26/11/2026 (calculadora 1.7.3)");
  });

  test("simularOperacaoLocal aplica redução de 60% e gRed no modelo ROC da Receita", () => {
    const { operacao } = R.montarOperacao(
      [{ nItem: 1, found: true, cst: "200", cClassTrib: "200028", nbs: "122011200", bc: 1200, qCom: 1 }],
      { dhEmi: "2027-03-10", municipio: "4314902", uf: "RS", aliquotasNominais: { cbs: 8.8, ibsEstadual: 0.05, ibsMunicipal: 0.05 } },
      "edu-2027"
    );
    const sim = R.lerResultado(R.simularOperacaoLocal(operacao));
    assert.equal(sim[1].vCbs, 42.24);
    assert.equal(sim[1].vIbsUf, 0.24);
    assert.equal(sim[1].vIbsMun, 0.24);
    assert.equal(sim[1].vIbs, 0.48);
    assert.deepEqual(sim[1].redCbs, { pRedAliq: 60, pAliqEfet: 3.52 });
  });

  test("calcularBaseUnificada segue exatamente o exemplo oficial da Receita Federal (2027 vs 2026)", () => {
    const r2027 = R.calcularBaseUnificada({
      anoFatoGerador: 2027,
      vProd: 1000,
      vFrete: 50,
      vSeg: 20,
      vOutro: 10,
      vDesc: 50,
      vIS: 30,
      vPIS: 9.25,
      vCOFINS: 46.25,
      vICMS: 180,
      vFCP: 10
    });
    assert.equal(r2027.baseRG, 870);
    assert.equal(r2027.baseIS, 840);
    assert.equal(r2027.baseSN, 1060);
    assert.equal(r2027.avisos.length, 2);

    const r2026 = R.calcularBaseUnificada({
      anoFatoGerador: 2026,
      vProd: 1000,
      vFrete: 50,
      vSeg: 20,
      vOutro: 10,
      vDesc: 50,
      vIS: 30,
      vPIS: 9.25,
      vCOFINS: 46.25,
      vICMS: 180,
      vFCP: 10
    });
    assert.equal(r2026.baseRG, 814.5);
    assert.equal(r2026.baseSN, 1060);
    assert.equal(r2026.avisos.length, 0);
  });

  test("camposDoItem devolve diagnóstico campo a campo em conferir()", () => {
    const res = Ibs.conferir(item({ cst: "000", cClassTrib: "200001" }));
    assert.equal(res.nivel, "erro");
    assert.match(res.campos.cClassTrib.erro, /Não pertence ao CST 000/);
  });

  test("IT 2025.002 v1.80: simularOperacaoLocal bloqueia 200015 em NFC-e (65) e calcula alíquota zero em NF-e (55)", () => {
    const opNfce = R.montarOperacao(
      [item({ cst: "200", cClassTrib: "200015", ncm: "87032210", bc: 100000 })],
      { dhEmi: "2026-12-28", municipio: "4218707", uf: "SC", modelo: "65" },
      "nfce-200015"
    ).operacao;
    const simNfce = R.lerResultado(R.simularOperacaoLocal(opNfce));
    assert.equal(simNfce[1].estadoItem, "INCONSISTENCIA_ENTRADA");
    assert.equal(simNfce[1].erros[0].code, "REG-MOD");

    const opNfe = R.montarOperacao(
      [item({ cst: "200", cClassTrib: "200015", ncm: "87032210", bc: 100000 })],
      { dhEmi: "2026-12-28", municipio: "4218707", uf: "SC", modelo: "55" },
      "nfe-200015"
    ).operacao;
    const simNfe = R.lerResultado(R.simularOperacaoLocal(opNfe));
    assert.equal(simNfe[1].vCbs, 0);
    assert.equal(simNfe[1].redCbs.pRedAliq, 100);
  });
});
