// 24×24 stroke icons, currentColor. Tiny on purpose.
const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  arrow: svg(`<path d="M5 12h14M13 6l6 6-6 6"/>`),
  mic: svg(`<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>`),
  chevronDown: svg(`<path d="M6 9l6 6 6-6"/>`),
  close: svg(`<path d="M6 6l12 12M18 6L6 18"/>`),
  check: svg(`<path d="M5 12.5l4.5 4.5L19 7.5"/>`),
  help: svg(`<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>`),
  sparkle: svg(`<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>`),
  wave: svg(`<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>`),
  pointer: svg(`<path d="M5 3l14 7-6 2-2 6z"/>`),
  hand: svg(`<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V11m0-3a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7l-2.6-4a1.5 1.5 0 0 1 2.5-1.7L8 14"/>`),
  shield: svg(`<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>`),
  minus: svg(`<path d="M6 12h12"/>`),
};
