// Ícones em SVG embutido (nenhuma biblioteca ou fonte externa).
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (props: P, d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{d}</svg>
);

export const IconeResumo = (p: P) => base(p, <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>);
export const IconeLista = (p: P) => base(p, <><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></>);
export const IconeCalendario = (p: P) => base(p, <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>);
export const IconeCofre = (p: P) => base(p, <><path d="M3 20V9l9-6 9 6v11" /><path d="M7 20v-6h10v6M3 20h18" /></>);
export const IconeLampada = (p: P) => base(p, <><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z" /></>);
export const IconeMais = (p: P) => base(p, <><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>);
export const IconeOlho = (p: P) => base(p, <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>);
export const IconeOlhoFechado = (p: P) => base(p, <><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.7-1.3" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>);
export const IconeSeta = (p: P) => base(p, <path d="M6 9l6 6 6-6" />);
export const IconeEsquerda = (p: P) => base(p, <path d="M15 18l-6-6 6-6" />);
export const IconeDireita = (p: P) => base(p, <path d="M9 18l6-6-6-6" />);
export const IconeFechar = (p: P) => base(p, <path d="M18 6L6 18M6 6l12 12" />);
export const IconeFiltro = (p: P) => base(p, <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" />);
export const IconeBusca = (p: P) => base(p, <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>);
export const IconeDownload = (p: P) => base(p, <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 21h14" /></>);
export const IconeUpload = (p: P) => base(p, <><path d="M12 21V9M7 14l5-5 5 5" /><path d="M5 3h14" /></>);
export const IconeAdicionar = (p: P) => base(p, <path d="M12 5v14M5 12h14" />);
export const IconeEditar = (p: P) => base(p, <><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></>);
export const IconeAlerta = (p: P) => base(p, <><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18h.01" /></>);
