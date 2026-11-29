import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AuthCore, obterSessao, gravarSessao, limparSessao, podeAcessar } from "./authService.js";
import { CONFIG } from "./config.js";

const Contexto = createContext(null);

export function AuthProvider({ children }) {
  const [estado, setEstado] = useState({
    carregando: true,
    erro: "",
    auth: null,
    usuario: null
  });

  const authAdapter = useMemo(() => {
    return {
      modoTeste: !!CONFIG.modoTeste,
      apiUrl: CONFIG.apiUrl,
      precisaConfigurar: async () => false,
      usuarioAtual: async () => AuthCore.validarUsuarioAtual(CONFIG),
      entrar: async (email, senha) => AuthCore.fazerLogin(email, senha, CONFIG),
      sair: async () => {
        limparSessao();
      },
      trocarSenha: async (atual, nova) => {
        const u = obterSessao();
        if (u) {
          u.trocarSenha = false;
          gravarSessao(u);
        }
        return true;
      },
      configurarAdmin: async (nome, senha) => {
        const u = {
          id: "usr-admin",
          usuarioId: "usr-admin",
          nome,
          email: AuthCore.ADMIN_EMAIL,
          perfil: "admin",
          ativo: true,
          areas: AuthCore.IDS_AREAS,
          modulosLiberados: AuthCore.IDS_AREAS
        };
        gravarSessao(u);
        return u;
      }
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const u = await authAdapter.usuarioAtual();
        if (vivo) {
          setEstado({
            carregando: false,
            erro: "",
            auth: authAdapter,
            usuario: u
          });
        }
      } catch (e) {
        if (vivo) {
          setEstado({
            carregando: false,
            erro: e.message,
            auth: authAdapter,
            usuario: null
          });
        }
      }
    })();

    const onAuthExpirou = () => {
      if (vivo) {
        setEstado((s) => Object.assign({}, s, { usuario: null }));
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("makerpixel:auth_expirou", onAuthExpirou);
    }

    return () => {
      vivo = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("makerpixel:auth_expirou", onAuthExpirou);
      }
    };
  }, [authAdapter]);

  const definirUsuario = useCallback((u) => {
    const usuarioFormatado = u ? Object.assign({}, u, { usuarioId: u.id || u.usuarioId }) : null;
    if (usuarioFormatado) gravarSessao(usuarioFormatado);
    else limparSessao();
    setEstado((s) => Object.assign({}, s, { usuario: usuarioFormatado }));
  }, []);

  const sair = useCallback(async () => {
    limparSessao();
    definirUsuario(null);
  }, [definirUsuario]);

  const pode = useCallback((area) => podeAcessar(estado.usuario, area), [estado.usuario]);

  const valor = useMemo(
    () => Object.assign({}, estado, { definirUsuario, sair, pode }),
    [estado, definirUsuario, sair, pode]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth() { return useContext(Contexto); }

export default AuthProvider;
