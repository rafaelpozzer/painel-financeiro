// Cabeçalho das telas que ficam dentro de "Mais" (com botão de voltar).
import { useApp } from '../estado/AppEstado';
import { IconeEsquerda } from './Icones';

export function TituloComVoltar({ titulo }: { titulo: string }) {
  const { irPara } = useApp();
  return (
    <div className="-ml-2 mb-1 flex items-center gap-1">
      <button className="rounded-full p-2 text-slate-600 active:bg-slate-200" onClick={() => irPara('mais')} aria-label="Voltar para Mais">
        <IconeEsquerda />
      </button>
      <h1 className="text-lg font-semibold">{titulo}</h1>
    </div>
  );
}
