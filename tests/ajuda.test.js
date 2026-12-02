// Testes da Central de Ajuda (FAQ), busca tolerante, categorias, links #id, checklist Primeiros passos e revisão de textos.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  CATEGORIAS_FAQ,
  FAQ,
  buscarFaq,
  mapaAjudaErroSef,
  normalizarTexto,
  resolverItemPorHash
} from "../src/lib/ajuda/faq.js";
import {
  calcularChecklistPrimeirosPassos,
  deveExibirChecklist
} from "../src/lib/ajuda/primeirosPassos.js";
import { perguntar } from "../src/lib/ajuda/assistente.js";
import { montarMenu } from "../src/lib/menu.js";

describe("Central de Ajuda (FAQ) v4.1.4", () => {
  test("possui no mínimo 30 perguntas distribuídas pelas 8 categorias com IDs únicos", () => {
    assert.ok(FAQ.length >= 30, `Esperado >= 30 perguntas, encontrado ${FAQ.length}`);

    const ids = new Set();
    const categoriasPresentes = new Set();
    for (const item of FAQ) {
      assert.ok(item.id && typeof item.id === "string");
      assert.ok(!ids.has(item.id), `ID duplicado na FAQ: ${item.id}`);
      ids.add(item.id);

      assert.ok(item.pergunta && item.resposta);
      assert.ok(Array.isArray(item.palavras) && item.palavras.length > 0);
      categoriasPresentes.add(item.categoria);
    }

    assert.equal(CATEGORIAS_FAQ.length, 8);
    for (const cat of CATEGORIAS_FAQ) {
      assert.ok(categoriasPresentes.has(cat.id), `Categoria sem perguntas: ${cat.id}`);
    }
  });

  test("busca acha por palavra sem acento e sem maiúsculas (pergunta, resposta e palavras-chave)", () => {
    assert.equal(normalizarTexto("Vínculo SAT — Emissão"), "vinculo sat — emissao");

    const resVinculo = buscarFaq({ termo: "vinculo" });
    assert.ok(resVinculo.some((i) => i.id === "sat-vinculo-pendente"));

    const resObrigacao = buscarFaq({ termo: "OBRIGACAO" });
    assert.ok(resObrigacao.some((i) => i.id === "emdia-cadastrar-obrigacao"));

    const resAliquota = buscarFaq({ termo: "aliquota" });
    assert.ok(resAliquota.some((i) => i.id === "ibs-o-que-confere"));

    const resExclusao = buscarFaq({ termo: "esquecimento" });
    assert.ok(resExclusao.some((i) => i.id === "lgpd-excluir-conta"));
  });

  test("filtro por categoria restringe corretamente e combina com a busca", () => {
    const apenasNotaSync = buscarFaq({ categoria: "notasync" });
    assert.ok(apenasNotaSync.length > 0);
    assert.ok(apenasNotaSync.every((i) => i.categoria === "notasync"));

    const combinado = buscarFaq({ categoria: "erros-avisos", termo: "656" });
    assert.equal(combinado.length, 1);
    assert.equal(combinado[0].id, "erro-656-limite");

    const outraCategoria = buscarFaq({ categoria: "em-dia", termo: "8002" });
    assert.equal(outraCategoria.length, 0);
  });

  test("link /ajuda#id abre a pergunta certa e mapeamento de erros da SEF aponta para IDs válidos", () => {
    const itemSat = resolverItemPorHash("#sat-vinculo-pendente");
    assert.equal(itemSat?.id, "sat-vinculo-pendente");

    const itemFullPath = resolverItemPorHash("/ajuda#erro-656-limite");
    assert.equal(itemFullPath?.id, "erro-656-limite");

    assert.equal(resolverItemPorHash("#nao-existe"), null);

    const codigosConhecidos = [8002, 656, 657, 110, 280, 281, 284, 108, 109, 117];
    for (const cStat of codigosConhecidos) {
      const idMapeado = mapaAjudaErroSef(cStat);
      assert.ok(idMapeado, `cStat ${cStat} deve mapear para uma pergunta`);
      assert.ok(resolverItemPorHash(idMapeado), `ID ${idMapeado} deve existir na FAQ`);
    }

    const codigoAjuda = fs.readFileSync(path.resolve("src/paginas/Ajuda.jsx"), "utf-8");
    assert.match(codigoAjuda, /resolverItemPorHash/);
    assert.match(codigoAjuda, /scrollIntoView/);
  });

  test("revisão de texto: nenhuma pergunta ou resposta usa 'oficial', '100%' ou 'garantido'", () => {
    for (const item of FAQ) {
      const textoCompleto = `${item.pergunta} ${item.resposta}`;
      assert.ok(
        !/oficial|100%|garantid/i.test(textoCompleto),
        `Texto com promessa absoluta em ${item.id}: ${textoCompleto}`
      );
    }
  });

  test("checklist Primeiros passos marca conforme o estado real e some quando tudo concluído", () => {
    const vazio = calcularChecklistPrimeirosPassos({
      temCertificado: false,
      empresas: [],
      execucoes: [],
      usuarios: [{ id: "usr-admin" }]
    });
    assert.equal(vazio.concluidos, 0);
    assert.equal(vazio.total, 4);
    assert.equal(vazio.tudoFeito, false);
    assert.equal(deveExibirChecklist({ tudoFeito: vazio.tudoFeito, forcarMostrar: false }), true);

    const parcial = calcularChecklistPrimeirosPassos({
      temCertificado: true,
      empresas: [{ id: "e1" }],
      execucoes: [],
      usuarios: [{ id: "usr-admin" }]
    });
    assert.equal(parcial.concluidos, 2);
    assert.equal(parcial.itens.find((i) => i.id === "certificado").concluido, true);
    assert.equal(parcial.itens.find((i) => i.id === "empresas").concluido, true);
    assert.equal(parcial.itens.find((i) => i.id === "primeira-busca").concluido, false);
    assert.equal(parcial.itens.find((i) => i.id === "equipe").concluido, false);

    const completo = calcularChecklistPrimeirosPassos({
      temCertificado: true,
      empresas: [{ id: "e1" }],
      execucoes: [{ id: "ex1" }],
      usuarios: [{ id: "usr-admin" }, { id: "usr-2" }]
    });
    assert.equal(completo.concluidos, 4);
    assert.equal(completo.tudoFeito, true);
    assert.equal(deveExibirChecklist({ tudoFeito: true, forcarMostrar: false }), false);
    assert.equal(deveExibirChecklist({ tudoFeito: true, forcarMostrar: true }), true);
  });

  test("item Ajuda no menu aparece para qualquer usuário logado (comum e admin) e telas têm BotaoAjuda", () => {
    const menuComum = montarMenu(() => true, false);
    const temAjudaComum = menuComum.some((s) => s.itens.some((i) => i.para === "/ajuda" && i.icone === "ajuda"));
    assert.ok(temAjudaComum, "Usuário comum deve ver Ajuda no menu");

    const menuAdmin = montarMenu(() => true, true);
    const temAjudaAdmin = menuAdmin.some((s) => s.itens.some((i) => i.para === "/ajuda" && i.icone === "ajuda"));
    assert.ok(temAjudaAdmin, "Admin deve ver Ajuda no menu");

    for (const pagina of ["NotaSync.jsx", "IbsCbs.jsx", "EmDia.jsx", "Usuarios.jsx"]) {
      const conteudo = fs.readFileSync(path.resolve("src/paginas", pagina), "utf-8");
      assert.match(conteudo, /BotaoAjuda/, `${pagina} deve incluir BotaoAjuda no cabeçalho`);
    }
  });

  test("Fase 3B (assistente BM25): frase livre, erro de digitação, sinônimos, categorias, frase vazia e notas", () => {
    // 1. Frase livre acha a pergunta certa em primeiro lugar com nota = 1
    const livre = perguntar("por que minha empresa está pendente de vínculo?");
    assert.ok(livre.length > 0);
    assert.equal(livre[0].id, "sat-vinculo-pendente");
    assert.equal(livre[0].nota, 1);

    // 2. Notas em ordem decrescente e acima do corte de 35% (0.35)
    for (let i = 0; i < livre.length; i++) {
      assert.ok(livre[i].nota >= 0.35 && livre[i].nota <= 1);
      if (i > 0) assert.ok(livre[i].nota <= livre[i - 1].nota);
    }

    // 3. Erro de digitação (distância 1 em palavras com 4+ letras)
    const typo = perguntar("certificdo vencdo");
    assert.ok(typo.length > 0);
    assert.ok(["cert-vencimento", "erro-certificado-invalido"].includes(typo[0].id));

    // 4. Sinônimo (ex.: planilha / atrasada / login)
    const sinonimoLogin = perguntar("esqueci meu login de entrada");
    assert.ok(sinonimoLogin.some((r) => r.id === "conta-esqueci-senha"));

    const sinonimoAtrasada = perguntar("tarefa vencida");
    assert.ok(sinonimoAtrasada.some((r) => r.categoria === "em-dia" || r.id === "cert-vencimento"));

    // 5. Respeita categorias permitidas
    const restrito = perguntar("certificado ou nota", ["em-dia"], 5);
    assert.ok(restrito.every((r) => r.categoria === "em-dia"));

    // 6. Frase vazia ou só com palavras vazias -> []
    assert.deepEqual(perguntar(""), []);
    assert.deepEqual(perguntar("o que é de para como"), []);
    assert.deepEqual(perguntar("zzzzxxyywwqq"), []);
  });
});
