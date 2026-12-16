// Faixa "Nova versão disponível": aparece quando uma versão nova do app foi
// publicada e baixada. A troca só acontece quando você toca em "Atualizar"
// (no meio do uso, a versão antiga continua inteira e funcionando).
import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export function AvisoAtualizacao() {
  const [temVersaoNova, setTemVersaoNova] = useState(false);
  const atualizar = useRef<((recarregar?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    atualizar.current = registerSW({ onNeedRefresh: () => setTemVersaoNova(true) });
  }, []);

  if (!temVersaoNova) return null;
  return (
    <div className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 p-3 text-sm text-white shadow-lg" role="status">
      <span className="flex-1">Nova versão do app disponível.</span>
      <button type="button" className="min-h-11 rounded-xl px-3 text-slate-300" onClick={() => setTemVersaoNova(false)}>Depois</button>
      <button type="button" className="min-h-11 rounded-xl bg-teal-500 px-4 font-semibold text-slate-900" onClick={() => void atualizar.current?.(true)}>
        Atualizar
      </button>
    </div>
  );
}
