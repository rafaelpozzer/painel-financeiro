// Folha que sobe de baixo (padrão de app no celular). Fecha ao tocar fora,
// no X, com Esc ou com o botão VOLTAR do celular. No computador vira um
// painel centralizado.
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconeFechar } from './Icones';

interface Props {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  /** Conteúdo fixo no rodapé (ex.: botão "Aplicar"). */
  rodape?: ReactNode;
}

// -----------------------------------------------------------------------------
// Botão Voltar do celular
// Cada folha aberta coloca uma entrada "falsa" no histórico do navegador.
// Voltar remove essa entrada e fecha SÓ a folha de cima (em vez de trocar de
// tela e perder o que foi digitado). Quando a folha é fechada pelo X/Salvar,
// a entrada falsa sobra; se nenhuma outra folha a reaproveitar logo em
// seguida, ela é retirada com history.back() (e esse "voltar" é ignorado).
// -----------------------------------------------------------------------------
const pilha: { id: number; fechar: () => void }[] = [];
let proximoId = 1;
let entradaLivre = false; // há uma entrada falsa no topo sem folha dona
let ignorarVoltas = 0;    // voltas feitas pelo próprio app

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorarVoltas > 0) {
      ignorarVoltas--;
      return;
    }
    entradaLivre = false;
    pilha.pop()?.fechar();
  });
}

function registrarFolha(fechar: () => void): () => void {
  const id = proximoId++;
  pilha.push({ id, fechar });
  if (entradaLivre) entradaLivre = false; // reaproveita a entrada que sobrou
  else history.pushState({ ...(history.state ?? {}), folha: id }, '');
  return () => {
    const i = pilha.findIndex((f) => f.id === id);
    if (i < 0) return; // já fechada pelo Voltar
    pilha.splice(i, 1);
    entradaLivre = true;
    setTimeout(() => {
      if (!entradaLivre) return;
      entradaLivre = false;
      ignorarVoltas++;
      history.back();
    }, 60);
  };
}

export function BottomSheet({ aberto, titulo, aoFechar, children, rodape }: Props) {
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;

  useEffect(() => {
    if (!aberto) return;
    const desregistrar = registrarFolha(() => aoFecharRef.current());
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && aoFecharRef.current();
    window.addEventListener('keydown', aoTeclar);
    document.body.style.overflow = 'hidden'; // não rola a página por trás
    return () => {
      desregistrar();
      window.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = '';
    };
  }, [aberto]);

  if (!aberto) return null;
  // Portal: desenha a folha direto no <body>. Dentro do cabeçalho (que tem
  // efeito de desfoque) o "fixed" ficaria preso ao cabeçalho e a folha sumiria.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <button className="absolute inset-0 bg-black/50" aria-label="Fechar" onClick={aoFechar} />
      {/* dvh = altura VISÍVEL (desconta o teclado), para o rodapé não ficar escondido */}
      <div className="relative flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl md:rounded-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300 md:hidden" />
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button className="-mr-2 rounded-full p-2 text-slate-500 active:bg-slate-100" onClick={aoFechar} aria-label="Fechar">
            <IconeFechar />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {rodape && <div className="border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{rodape}</div>}
      </div>
    </div>,
    document.body,
  );
}
