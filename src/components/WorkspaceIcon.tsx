import type { ReactNode } from 'react';

const icons = {
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  cloud: <path d="M7 18a4 4 0 1 1 .55-7.96 5 5 0 0 1 9.53 1.03A3.5 3.5 0 1 1 18 18H7Z"/>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  expand: <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  back: <path d="m11 6-6 6 6 6M5 12h14"/>,
} satisfies Record<string, ReactNode>;

export function WorkspaceIcon({name}: {name: keyof typeof icons}) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
