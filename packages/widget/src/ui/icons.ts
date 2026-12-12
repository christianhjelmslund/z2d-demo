// 24×24 stroke icons, currentColor. Tiny on purpose.
export const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  arrow: svg(`<path d="M5 12h14M13 6l6 6-6 6"/>`),
  mic: svg(`<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>`),
  chevronDown: svg(`<path d="M6 9l6 6 6-6"/>`),
  sparkle: svg(`<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>`),
  pointer: svg(`<path d="M5 3l14 7-6 2-2 6z"/>`),
  shield: svg(`<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>`),
};
