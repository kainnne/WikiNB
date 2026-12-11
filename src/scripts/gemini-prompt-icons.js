// Decorative icons only; labels and questions remain in the locale files.
const paths={
about:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
company:'<path d="M4 21V3h10v18m0-13h6v13M2 21h20M7 7h4m-4 4h4m-4 4h4m5-3h2m-2 4h2"/>',
localAi:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3m-12-5 2 4 2-4m-4 2h4"/>',
loop:'<rect x="9" y="2" width="6" height="6" rx="2"/><rect x="2" y="16" width="6" height="6" rx="2"/><rect x="16" y="16" width="6" height="6" rx="2"/><path d="M12 8v4H5v4m7-4h7v4"/>',
training:'<path d="m2 8 10-5 10 5-10 5zm4 3v6c4 3 8 3 12 0v-6m4-3v8"/>',
portfolio:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M7 6.5h.1M10 6.5h.1M7 13h5m-5 3h9"/>',
workstyle:'<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M9 6h5a4 4 0 0 1 4 4v5m-4-3 4 3 3-3"/>',
routing:'<path d="M12 4v5m0 0-6 6v5m6-11 6 6v5m-15-3 3 3 3-3m6 0 3 3 3-3"/>',
reader:'<path d="M4 3h13a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3zm0 14a3 3 0 0 1 3-3h13M8 7h7m-7 3h5"/>',
interview:'<path d="M3 4h13v9H8l-4 3v-3H3zm8 9v5h5l4 3v-3h1V9h-5"/>',
airlock:'<path d="M3 21h18M5 21V3h12v18m-4-9h1"/><path d="M19 7q3 3 0 6"/>',
platform:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M6 6.5h1m-1 11h1"/>',
contact:'<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m3 6 9 7 9-7"/>',
learning:'<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zm16 0h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"/>',
antibully:'<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="M9 12.5h6M9 10h3"/>',
aurelodia:'<path d="M5 15c2.5 2 11.5 2 14 0l-2 3c-3 1.6-7 1.6-10 0z"/><path d="M12 15V5l5 3-5 2"/>',
music:'<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
wikinb:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 13h8M8 16h5"/>',
};
export function promptIcon(topic) {
  const key = Object.hasOwn(paths, topic) ? topic : 'about';
  // One muted color from CSS for every icon (2026-12-09); per-topic colors were dropped with the pastel chips.
  return `<span class="gemini-prompt-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg></span>`;
}
