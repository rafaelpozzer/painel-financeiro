// Navegação inferior (estilo app): Resumo · Entrada · Mensal · Patrimônio · Análise · Mais.
import type { ComponentType, SVGProps } from 'react';
import { useApp, type Tela } from '../estado/AppEstado';
import { IconeCalendario, IconeCofre, IconeLampada, IconeLista, IconeMais, IconeResumo } from './Icones';

const ITENS: { tela: Tela; nome: string; Icone: ComponentType<SVGProps<SVGSVGElement>>; ativoEm?: Tela[] }[] = [
  { tela: 'resumo', nome: 'Resumo', Icone: IconeResumo },
  { tela: 'entrada', nome: 'Entrada', Icone: IconeLista },
  { tela: 'mensal', nome: 'Mensal', Icone: IconeCalendario },
  { tela: 'patrimonio', nome: 'Patrimônio', Icone: IconeCofre },
  { tela: 'analise', nome: 'Análise', Icone: IconeLampada },
  { tela: 'mais', nome: 'Mais', Icone: IconeMais, ativoEm: ['gastos', 'receitas', 'orcamento'] },
];

export function BarraInferior() {
  const { tela, irPara } = useApp();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Navegação principal">
      <ul className="mx-auto grid max-w-3xl grid-cols-6">
        {ITENS.map(({ tela: t, nome, Icone, ativoEm }) => {
          const ativo = tela === t || ativoEm?.includes(tela);
          return (
            <li key={t}>
              <button
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] ${ativo ? 'font-semibold text-marca' : 'text-slate-500'}`}
                onClick={() => irPara(t)}
                aria-current={ativo ? 'page' : undefined}
              >
                <Icone width={22} height={22} />
                {nome}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
