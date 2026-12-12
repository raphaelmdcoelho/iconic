export const ARROW_UP =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';

export const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${inner}</svg>`;

export const HOME = wrap('<path d="M3 12l9-9 9 9M5 10v10h14V10" fill="none" stroke="#111" stroke-width="2"/>');
