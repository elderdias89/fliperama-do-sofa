'use strict';
// Ícones profissionais dos jogos: traço consistente, sem emoji.
(function () {
  const wrap = (body) =>
    `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  window.GAME_ICONS = {
    // Volante
    kart: wrap('<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="6"/><path d="M11 26h15M38 26h15M32 38v14"/>'),
    // Bomba com pavio
    arena: wrap('<circle cx="30" cy="40" r="17"/><path d="M40 26c2-6 7-9 13-9"/><path d="M53 10l2 5M58 15l-5 2M50 14l4 3"/><circle cx="24" cy="34" r="2.5" fill="currentColor" stroke="none"/>'),
    // Bandeira no buraco
    golfe: wrap('<path d="M24 8v40"/><path d="M24 10l22 7-22 7" fill="currentColor" stroke="none"/><ellipse cx="32" cy="53" rx="18" ry="5"/><circle cx="45" cy="49" r="4" fill="currentColor" stroke="none"/>'),
    // Pino e bola
    boliche: wrap('<path d="M24 8c4 6 5 10 3 15-1.4 3.5-1 7 1 10 2.4 3.6 3 8 2 13H18c-1-5-.4-9.4 2-13 2-3 2.4-6.5 1-10-2-5-1-9 3-15Z"/><path d="M19 24h10"/><circle cx="45" cy="46" r="11"/><circle cx="41" cy="42" r="1.8" fill="currentColor" stroke="none"/><circle cx="47" cy="41" r="1.8" fill="currentColor" stroke="none"/><circle cx="44" cy="47" r="1.8" fill="currentColor" stroke="none"/>'),
    // Lápis desenhando
    desenha: wrap('<path d="M44 8l12 12L26 50l-14 4 4-14Z"/><path d="M38 14l12 12"/><path d="M10 58h44"/>'),
    // Raio do Stop Relâmpago
    stop: wrap('<path d="M36 6L16 36h13l-5 22 24-32H34Z" fill="currentColor" stroke="none"/>'),
    // Interrogação
    quiz: wrap('<path d="M22 22c1-7 6-11 12-11 6.5 0 11 4.4 11 10 0 8-11 9-11 17"/><circle cx="34" cy="51" r="3.4" fill="currentColor" stroke="none"/>'),
  };
})();
