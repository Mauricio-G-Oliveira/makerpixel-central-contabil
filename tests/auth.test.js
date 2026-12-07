// Autenticação e permissões da Central Contábil v4
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { AuthCore, podeAcessar, problemaSenha, senhaProvisoria } from "../src/lib/authService.js";

describe("authService — senhas e segurança", () => {
  test("validação de regras de senha", () => {
    assert.match(problemaSenha("curta1"), /8 caracteres/);
    assert.match(problemaSenha("somenteletras"), /letras e números/);
    assert.equal(problemaSenha("Exemplo2026senha"), "");
  });

  test("senha provisória no formato Xxxx-0000-xxxx e válida pelas regras", () => {
    const s = senhaProvisoria();
    assert.match(s, /^[A-Z][a-z]{3}-\d{4}-[a-z]{4}$/);
    assert.equal(problemaSenha(s), "");
  });
});

describe("authService — permissões e perfis", () => {
  test("administrador acessa todas as áreas, inclusive painel SaaS e usuários", () => {
    const admin = { id: "1", perfil: "admin" };
    assert.equal(podeAcessar(admin, "notasync"), true);
    assert.equal(podeAcessar(admin, "reforma"), true);
    assert.equal(podeAcessar(admin, "danfse"), true);
    assert.equal(podeAcessar(admin, "xml-excel"), true);
    assert.equal(podeAcessar(admin, "em-dia"), true);
    assert.equal(podeAcessar(admin, "usuarios"), true);
    assert.equal(podeAcessar(admin, "admin-makerpixel"), true);
  });

  test("ADMIN_ESCRITORIO (cliente ou vendedor modelo) acessa módulos do escritório, mas é bloqueado em admin-makerpixel e usuarios", () => {
    const vendedorModelo = {
      id: "usr-vendas",
      perfil: "ADMIN_ESCRITORIO",
      escritorioId: AuthCore.ESCRITORIO_MODELO_ID,
      escritorioModelo: true
    };
    assert.equal(podeAcessar(vendedorModelo, "notasync"), true);
    assert.equal(podeAcessar(vendedorModelo, "reforma"), true);
    assert.equal(podeAcessar(vendedorModelo, "admin-makerpixel"), false);
    assert.equal(podeAcessar(vendedorModelo, "usuarios"), false);
    assert.equal(AuthCore.ehEscritorioModelo(vendedorModelo), true);
    assert.equal(AuthCore.ehAdminProduto(vendedorModelo), false);
  });

  test("usuário comum só acessa módulos liberados na sua lista de áreas", () => {
    const user = { id: "2", perfil: "usuario", areas: ["notasync", "danfse"] };
    assert.equal(podeAcessar(user, "notasync"), true);
    assert.equal(podeAcessar(user, "danfse"), true);
    assert.equal(podeAcessar(user, "reforma"), false);
    assert.equal(podeAcessar(user, "em-dia"), false);
    assert.equal(podeAcessar(user, "admin-makerpixel"), false);
  });

  test("sem usuário nada é permitido exceto áreas públicas", () => {
    assert.equal(podeAcessar(null, "notasync"), false);
    assert.equal(podeAcessar(null, "inicio"), false);
  });
});

describe("authService — Fase 1: Login de verdade e validação de token", () => {
  const originalFetch = global.fetch;
  const storage = new Map();
  global.localStorage = {
    getItem: (k) => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };

  test("1. Modo demo: recusa senha qualquer e exige credencial válida sem chamar a API", async () => {
    let apiChamada = false;
    global.fetch = async () => {
      apiChamada = true;
      throw new Error("Não deveria chamar API em modo demo");
    };

    // Qualquer senha errada deve ser recusada mesmo em modo demo
    await assert.rejects(
      async () => {
        await AuthCore.fazerLogin("mauricio", "qualquer_senha", { modoDemo: true });
      },
      (err) => {
        assert.equal(err.message, "E-mail ou senha incorretos.");
        return true;
      }
    );

    const bytes = new TextEncoder().encode("SenhaDemoTeste2026");
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    const hashTeste = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const usuario = await AuthCore.fazerLogin("mauricio", "SenhaDemoTeste2026", {
      modoDemo: true,
      demoSenhaHash: hashTeste
    });
    assert.equal(apiChamada, false);
    assert.equal(usuario.nome, "Maurício");
    assert.equal(usuario.perfil, "admin");
    assert.deepEqual(usuario.areas, AuthCore.IDS_AREAS);
    assert.equal(AuthCore.obterSessao().email, AuthCore.ADMIN_EMAIL);
  });

  test("2. Login OK: POST /api/auth/login guarda JWT e usa perfil e áreas da API", async () => {
    let endpointChamado = "";
    let bodyEnviado = null;

    global.fetch = async (url, opts) => {
      endpointChamado = url;
      bodyEnviado = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          token: "jwt_token_real_xyz",
          usuarioId: "usr-uuid-1",
          nome: "Contador Silva",
          email: "silva@contabilidade.com",
          perfil: "ADMIN_ESCRITORIO",
          escritorioId: "esc-uuid-1",
          nomeEscritorio: "Silva Contabilidade",
          trocarSenhaPrimeiroAcesso: false,
          testeAtivo: false,
          diasRestantesTeste: null,
          suporteAtivo: true,
          modulosLiberados: ["notasync", "reforma"]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const usuario = await AuthCore.fazerLogin("silva@contabilidade.com", "SenhaForte2026", {
      modoDemo: false,
      apiUrl: "https://api.makerpixeltech.com.br"
    });

    assert.equal(endpointChamado, "https://api.makerpixeltech.com.br/api/auth/login");
    assert.equal(bodyEnviado.email, "silva@contabilidade.com");
    assert.equal(bodyEnviado.senha, "SenhaForte2026");
    assert.equal(AuthCore.obterToken(), "jwt_token_real_xyz");
    assert.equal(usuario.perfil, "ADMIN_ESCRITORIO");
    assert.deepEqual(usuario.areas, ["notasync", "reforma"]);
    assert.deepEqual(usuario.modulosLiberados, ["notasync", "reforma"]);
    assert.equal(AuthCore.obterSessao().nome, "Contador Silva");
  });

  test("3. Senha errada: status 401 retorna mensagem clara 'E-mail ou senha incorretos.'", async () => {
    global.fetch = async () => {
      return new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401 });
    };

    await assert.rejects(
      async () => {
        await AuthCore.fazerLogin("silva@contabilidade.com", "senha_errada", {
          modoDemo: false,
          apiUrl: "http://localhost:8080"
        });
      },
      (err) => {
        assert.equal(err.message, "E-mail ou senha incorretos.");
        return true;
      }
    );
  });

  test("4. Sem conexão com servidor: erro de rede retorna 'Não consegui falar com o servidor.'", async () => {
    global.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    await assert.rejects(
      async () => {
        await AuthCore.fazerLogin("silva@contabilidade.com", "qualquer", {
          modoDemo: false,
          apiUrl: "http://localhost:8080"
        });
      },
      (err) => {
        assert.equal(err.message, "Não consegui falar com o servidor.");
        return true;
      }
    );
  });

  test("5. Token vencido: usuarioAtual com retorno 401 limpa sessão/token e retorna null", async () => {
    AuthCore.gravarToken("jwt_expirado_123");
    AuthCore.gravarSessao({ id: "1", nome: "Teste" });

    let eventoAuthExpirou = false;
    global.window = {
      dispatchEvent: (e) => {
        if (e.type === "makerpixel:auth_expirou") eventoAuthExpirou = true;
      }
    };

    global.fetch = async (url, opts) => {
      assert.equal(opts.headers["Authorization"], "Bearer jwt_expirado_123");
      return new Response(JSON.stringify({ error: "Token expired" }), { status: 401 });
    };

    const usuario = await AuthCore.validarUsuarioAtual({
      modoDemo: false,
      apiUrl: "https://api.makerpixeltech.com.br"
    });

    assert.equal(usuario, null);
    assert.equal(AuthCore.obterToken(), "");
    assert.equal(AuthCore.obterSessao(), null);
    assert.equal(eventoAuthExpirou, true);
  });

  test("6. Acesso Escritório Modelo (vendas): entra no ambiente vitrine sem perfil ADMIN_PRODUTO", async () => {
    global.fetch = async () => {
      throw new Error("Não deveria chamar API em modo demo");
    };

    await assert.rejects(
      async () => AuthCore.fazerLogin("vendas", "senha_errada", { modoDemo: true }),
      (err) => err.message === "E-mail ou senha incorretos."
    );

    const vendedor = await AuthCore.fazerLogin("vendas", "Vendas@2026", { modoDemo: true });
    assert.equal(vendedor.email, AuthCore.DEMO_VENDAS_EMAIL);
    assert.equal(vendedor.perfil, "ADMIN_ESCRITORIO");
    assert.equal(vendedor.escritorioId, AuthCore.ESCRITORIO_MODELO_ID);
    assert.equal(vendedor.escritorioModelo, true);
    assert.equal(AuthCore.podeAcessar(vendedor, "admin-makerpixel"), false);
    assert.equal(AuthCore.podeAcessar(vendedor, "notasync"), true);
  });
});
