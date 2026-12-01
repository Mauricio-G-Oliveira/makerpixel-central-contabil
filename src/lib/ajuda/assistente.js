/*
 * assistente.js — "Pergunte do seu jeito": buscador inteligente offline baseado em BM25.
 * Feito do zero em JavaScript puro, sem servidor, sem chave de API e sem custo.
 */
import { FAQ, normalizarTexto } from "./faq.js";

const K1 = 1.2;
const B = 0.75;
const PESO_PERGUNTA = 3;
const PESO_PALAVRAS = 2;
const PESO_RESPOSTA = 1;
const PESO_EXATA = 1.0;
const PESO_TYPO = 0.7;
const PESO_SINONIMO = 0.6;
const CORTE_MINIMO = 0.35; // descarta respostas abaixo de 35% da nota da melhor resposta

// Palavras muito comuns que não ajudam a distinguir o assunto da dúvida
export const STOPWORDS = new Set([
  "a", "ao", "aos", "as", "com", "como", "da", "das", "de", "do", "dos",
  "e", "em", "essa", "esse", "esta", "este", "eu", "faco", "faz", "fazer",
  "ha", "ja", "mais", "me", "meu", "minha", "muito", "na", "nao", "nas",
  "no", "nos", "o", "os", "ou", "para", "pela", "pelo", "por", "pra",
  "qual", "quais", "que", "quem", "sao", "se", "sem", "ser", "seu", "seus",
  "sim", "sobre", "sua", "suas", "ta", "tem", "ter", "um", "uma", "umas",
  "uns", "vc", "voce", "voces", "porque", "por que", "quando", "onde"
]);

// Grupos de palavras parecidas (sinônimos do dia a dia do escritório contábil).
// Quando a pessoa pergunta usando uma delas, o assistente também procura pelas colegas do grupo (com peso menor 0,6).
export const GRUPOS_SINONIMOS = [
  ["senha", "login", "acesso", "entrar", "autenticar", "provisoria", "cadeado"],
  ["nota", "nfce", "nfe", "cte", "xml", "documento", "dfe", "notas"],
  ["atrasada", "vencida", "vencido", "vence", "vencimento", "pendente", "expirada", "expirado"],
  ["planilha", "excel", "xlsx", "exportar", "csv", "baixar", "zip", "download"],
  ["certificado", "a1", "a3", "pfx", "p12", "cofre", "senha do certificado"],
  ["sat", "vinculo", "8002", "contabilista", "contador"],
  ["bloqueio", "656", "657", "110", "limite", "esperar", "aguardar", "travado"],
  ["reforma", "ibs", "cbs", "ncm", "cst", "cclasstrib", "aliquota", "receita", "calculadora"],
  ["obrigacao", "tarefa", "emdia", "regime", "simples", "funcionario", "folha"],
  ["usuario", "equipe", "modulo", "permissao", "lgpd", "excluir", "apagar", "conta"],
  ["suporte", "whatsapp", "ajuda", "atendimento", "horario", "plano", "planos"]
];

/**
 * Raiz simples em português:
 * tira plural e terminações comuns e fica com até 6 letras para aproximar flexões
 * (ex.: "vinculos" e "vinculada" aproximam de "vincul").
 */
export function raizSimples(palavra) {
  let p = normalizarTexto(palavra).replace(/[^a-z0-9]/g, "");
  if (!p) return "";
  if (/^\d+$/.test(p)) return p; // números como 8002, 656, 2027 ficam intactos

  if (p.length > 5) {
    p = p
      .replace(/(acoes|icoes)$/, "ac")
      .replace(/(acao|icao)$/, "ac")
      .replace(/mente$/, "")
      .replace(/(ando|endo|indo)$/, "")
      .replace(/(ados|idas|idos|adas)$/, "")
      .replace(/(ado|ido|ada|ida)$/, "")
      .replace(/(eis|oes)$/, "");
  }
  if (p.length > 4) {
    p = p.replace(/(es|is|s)$/, "");
  }
  if (p.length > 4) {
    p = p.replace(/[aeo]$/, "");
  }

  return p.slice(0, 6);
}

/**
 * Quebra um texto em tokens úteis (sem acento, minúsculo e sem palavras vazias),
 * devolvendo tanto a palavra normalizada quanto a raiz simples.
 */
export function tokenizar(texto) {
  const bruto = normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!bruto) return [];

  const tokens = [];
  for (const parte of bruto.split(/\s+/)) {
    if (!parte || parte.length < 2) continue;
    if (STOPWORDS.has(parte)) continue;
    const raiz = raizSimples(parte);
    if (!raiz || STOPWORDS.has(raiz)) continue;
    tokens.push({ palavra: parte, raiz });
  }
  return tokens;
}

/**
 * Distância de edição (Levenshtein) até um limite máximo (por padrão 1 letra trocada/faltando/a mais).
 */
export function distanciaEdicao(a, b) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;

  const prev = new Array(lb + 1);
  const curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    for (let j = 1; j <= lb; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + custo
      );
    }
    for (let j = 0; j <= lb; j++) prev[j] = curr[j];
  }
  return prev[lb];
}

// Mapa de sinônimos pré-computado por raiz
const MAPA_SINONIMOS = (() => {
  const mapa = new Map();
  for (const grupo of GRUPOS_SINONIMOS) {
    const raizesGrupo = new Set();
    for (const termo of grupo) {
      for (const tok of tokenizar(termo)) {
        raizesGrupo.add(tok.raiz);
      }
      const rDireta = raizSimples(termo);
      if (rDireta) raizesGrupo.add(rDireta);
    }
    for (const r of raizesGrupo) {
      const atual = mapa.get(r) || new Set();
      for (const outra of raizesGrupo) {
        if (outra !== r) atual.add(outra);
      }
      mapa.set(r, atual);
    }
  }
  return mapa;
})();

let indiceCache = null;

/**
 * Monta o índice invertido BM25 uma única vez na primeira busca.
 *
 * Ideia do BM25 explicada em português simples:
 * - Palavra rara vale mais do que palavra repetida em todas as perguntas (IDF).
 * - Acerto no título da pergunta vale mais (×3) e nas palavras-chave vale (×2) do que no corpo da resposta (×1).
 * - Textos muito longos não levam vantagem automática sobre respostas curtas e diretas (normalização pelo tamanho b=0,75).
 */
function construirIndice(itens) {
  const N = itens.length;
  const docs = [];
  const df = new Map(); // em quantas perguntas cada raiz aparece
  const vocabularioPalavras = new Map(); // palavra inteira -> raiz (para corrigir erros de digitação)
  let somaTamanhos = 0;

  for (const item of itens) {
    const tf = new Map(); // frequência ponderada de cada raiz nesta pergunta
    let tamanhoDoc = 0;

    const registrarCampo = (textoOuLista, peso) => {
      const texto = Array.isArray(textoOuLista) ? textoOuLista.join(" ") : textoOuLista;
      const tokens = tokenizar(texto);
      for (const tok of tokens) {
        tf.set(tok.raiz, (tf.get(tok.raiz) || 0) + peso);
        tamanhoDoc += peso;
        if (tok.palavra.length >= 4 && !vocabularioPalavras.has(tok.palavra)) {
          vocabularioPalavras.set(tok.palavra, tok.raiz);
        }
      }
    };

    registrarCampo(item.pergunta, PESO_PERGUNTA);
    registrarCampo(item.palavras || [], PESO_PALAVRAS);
    registrarCampo(item.resposta, PESO_RESPOSTA);

    for (const raiz of tf.keys()) {
      df.set(raiz, (df.get(raiz) || 0) + 1);
    }

    somaTamanhos += tamanhoDoc;
    docs.push({ item, tf, tamanhoDoc });
  }

  const tamanhoMedio = N > 0 ? somaTamanhos / N : 1;

  // IDF suavizado para nunca ficar negativo mesmo em termos comuns
  const idf = new Map();
  for (const [raiz, freqDocs] of df.entries()) {
    idf.set(raiz, Math.log(1 + (N - freqDocs + 0.5) / (freqDocs + 0.5)));
  }

  return { N, docs, idf, df, tamanhoMedio, vocabularioPalavras };
}

function obterIndice() {
  if (!indiceCache) {
    indiceCache = construirIndice(FAQ);
  }
  return indiceCache;
}

/**
 * Busca a raiz exata ou, se não existir no índice, tenta corrigir erro de digitação (distância 1 em 4+ letras).
 */
function resolverTermoNoIndice(token, indice) {
  if (indice.df.has(token.raiz)) {
    return { raiz: token.raiz, peso: PESO_EXATA };
  }

  if (token.palavra.length >= 4) {
    let melhorRaiz = null;
    let menorDist = 2;
    for (const [palavraFaq, raizFaq] of indice.vocabularioPalavras.entries()) {
      if (Math.abs(palavraFaq.length - token.palavra.length) > 1) continue;
      const d = distanciaEdicao(token.palavra, palavraFaq);
      if (d <= 1 && d < menorDist) {
        menorDist = d;
        melhorRaiz = raizFaq;
        if (d === 1) break;
      }
    }
    if (melhorRaiz) {
      return { raiz: melhorRaiz, peso: PESO_TYPO };
    }
  }

  return null;
}

function pontuarTermoBm25(doc, raiz, pesoTermo, indice) {
  const tf = doc.tf.get(raiz) || 0;
  if (tf <= 0) return 0;
  const valorIdf = indice.idf.get(raiz) || 0;
  const normTamanho = 1 - B + B * (doc.tamanhoDoc / indice.tamanhoMedio);
  const numerador = tf * (K1 + 1);
  const denominador = tf + K1 * normTamanho;
  return pesoTermo * valorIdf * (numerador / denominador);
}

/**
 * Recebe uma frase livre e devolve as perguntas da FAQ em ordem de relevância (nota de 0 a 1, melhor = 1).
 */
export function perguntar(texto, categoriasPermitidas = null, limite = 7) {
  const tokensConsulta = tokenizar(texto);
  if (tokensConsulta.length === 0) return [];

  const indice = obterIndice();
  const filtroCategorias =
    Array.isArray(categoriasPermitidas) && categoriasPermitidas.length > 0
      ? new Set(categoriasPermitidas)
      : null;

  // Monta termos expandidos da consulta evitando repetir a mesma raiz com peso menor
  const termosConsulta = [];
  const pesosPorRaiz = new Map();

  for (const tok of tokensConsulta) {
    const resolvido = resolverTermoNoIndice(tok, indice);
    if (resolvido) {
      const atual = pesosPorRaiz.get(resolvido.raiz) || 0;
      if (resolvido.peso > atual) pesosPorRaiz.set(resolvido.raiz, resolvido.peso);
    }

    const chaveSinonimo = resolvido ? resolvido.raiz : tok.raiz;
    const sinonimos = MAPA_SINONIMOS.get(chaveSinonimo);
    if (sinonimos) {
      for (const sin of sinonimos) {
        if (indice.df.has(sin)) {
          const atual = pesosPorRaiz.get(sin) || 0;
          if (PESO_SINONIMO > atual) pesosPorRaiz.set(sin, PESO_SINONIMO);
        }
      }
    }
  }

  for (const [raiz, peso] of pesosPorRaiz.entries()) {
    termosConsulta.push({ raiz, peso });
  }

  if (termosConsulta.length === 0) return [];

  const pontuados = [];
  for (const doc of indice.docs) {
    if (filtroCategorias && !filtroCategorias.has(doc.item.categoria)) continue;

    let pontos = 0;
    for (const tc of termosConsulta) {
      pontos += pontuarTermoBm25(doc, tc.raiz, tc.peso, indice);
    }

    if (pontos > 0) {
      pontuados.push({ item: doc.item, pontosBrutos: pontos });
    }
  }

  if (pontuados.length === 0) return [];

  pontuados.sort((a, b) => b.pontosBrutos - a.pontosBrutos);

  const maiorNota = pontuados[0].pontosBrutos;
  const maxResultados = Math.max(1, Math.min(Number(limite) || 7, 8));

  return pontuados
    .map((r) => ({
      ...r.item,
      nota: Number((r.pontosBrutos / maiorNota).toFixed(4))
    }))
    .filter((r) => r.nota >= CORTE_MINIMO)
    .slice(0, maxResultados);
}
