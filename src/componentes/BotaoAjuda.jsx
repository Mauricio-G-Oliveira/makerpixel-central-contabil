import { Link } from "react-router-dom";
import Icone from "./Icone.jsx";

/**
 * Botão "?" compacto para o cabeçalho das telas principais, abrindo a Ajuda já filtrada.
 */
export default function BotaoAjuda({ categoria, titulo = "Ajuda sobre esta tela", className = "" }) {
  const destino = categoria ? `/ajuda?categoria=${encodeURIComponent(categoria)}` : "/ajuda";
  return (
    <Link
      to={destino}
      title={titulo}
      aria-label={titulo}
      className={`inline-flex items-center justify-center w-7 h-7 rounded-full border border-line bg-surface text-muted hover:text-brand hover:border-brand transition-colors shrink-0 ${className}`}
    >
      <Icone nome="ajuda" className="w-4 h-4" />
    </Link>
  );
}
