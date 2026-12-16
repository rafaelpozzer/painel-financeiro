// Folha que sobe de baixo (padrão de app no celular). Fecha ao tocar fora,
// no X ou com Esc. No computador vira um painel centralizado.
import { useEffect, type ReactNode } from 'react';
import { IconeFechar } from './Icones';

interface Props {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  /** Conteúdo fixo no rodapé (ex.: botão "Aplicar"). */
  rodape?: ReactNode;
}

export function BottomSheet({ aberto, titulo, aoFechar, children, rodape }: Props) {
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', aoTeclar);
    document.body.style.overflow = 'hidden'; // não rola a página por trás
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = '';
    };
  }, [aberto, aoFechar]);

  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <button className="absolute inset-0 bg-slate-900/40" aria-label="Fechar" onClick={aoFechar} />
      <div className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl md:rounded-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300 md:hidden" />
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button className="-mr-2 rounded-full p-2 text-slate-500 active:bg-slate-100" onClick={aoFechar} aria-label="Fechar">
            <IconeFechar />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">{children}</div>
        {rodape && <div className="border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{rodape}</div>}
      </div>
    </div>
  );
}
