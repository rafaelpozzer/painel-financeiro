// =============================================================================
// Tema claro/escuro.
// - Escolha: "sistema" (segue o celular), "claro" ou "escuro".
// - Fica no localStorage (não é dado financeiro) para o index.html aplicar o
//   tema antes de desenhar a tela, sem piscar.
// - O CSS do modo escuro está em src/index.css (:root[data-tema='escuro']).
// =============================================================================

import { useEffect, useState } from 'react';

export type EscolhaTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'tema';
const EVENTO = 'tema-mudou';
const consulta = () => window.matchMedia('(prefers-color-scheme: dark)');

export function lerEscolhaTema(): EscolhaTema {
  const v = localStorage.getItem(CHAVE);
  return v === 'claro' || v === 'escuro' ? v : 'sistema';
}

function resolver(escolha: EscolhaTema): boolean {
  return escolha === 'escuro' || (escolha === 'sistema' && consulta().matches);
}

/** Coloca/remove data-tema="escuro" no <html> e ajusta a cor da barra do sistema. */
export function aplicarTema(): void {
  const escuro = resolver(lerEscolhaTema());
  if (escuro) document.documentElement.dataset.tema = 'escuro';
  else delete document.documentElement.dataset.tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#111827' : '#0f766e');
}

export function definirEscolhaTema(escolha: EscolhaTema): void {
  if (escolha === 'sistema') localStorage.removeItem(CHAVE);
  else localStorage.setItem(CHAVE, escolha);
  aplicarTema();
  window.dispatchEvent(new Event(EVENTO));
}

/** Liga os ouvintes: muda junto com o sistema quando a escolha é "sistema". */
export function iniciarTema(): void {
  aplicarTema();
  consulta().addEventListener('change', () => {
    aplicarTema();
    window.dispatchEvent(new Event(EVENTO));
  });
}

/** Hook: true quando o tema escuro está ativo (os gráficos usam). */
export function useTemaEscuro(): boolean {
  const [escuro, setEscuro] = useState(() => resolver(lerEscolhaTema()));
  useEffect(() => {
    const atualizar = () => setEscuro(resolver(lerEscolhaTema()));
    window.addEventListener(EVENTO, atualizar);
    return () => window.removeEventListener(EVENTO, atualizar);
  }, []);
  return escuro;
}

/** Hook: a escolha atual, para o seletor da tela Mais. */
export function useEscolhaTema(): [EscolhaTema, (e: EscolhaTema) => void] {
  const [escolha, setEscolha] = useState(lerEscolhaTema);
  return [escolha, (e) => { definirEscolhaTema(e); setEscolha(e); }];
}
