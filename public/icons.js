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
    // Três pinos e bola
    boliche: wrap('<g transform="translate(15 26) scale(1.25)"><path d="M0-16c3 4.5 3.8 7.5 2.3 11.2-1 2.6-.8 5.2.7 7.5C4.8 5.4 5.3 8.8 4.6 12.6H-4.6C-5.3 8.8-4.8 5.4-3 2.7c1.5-2.3 1.7-4.9.7-7.5C-3.8-8.5-3-11.5 0-16Z"/><path d="M-3.4-4h6.8"/></g><g transform="translate(31 21) scale(1.45)"><path d="M0-16c3 4.5 3.8 7.5 2.3 11.2-1 2.6-.8 5.2.7 7.5C4.8 5.4 5.3 8.8 4.6 12.6H-4.6C-5.3 8.8-4.8 5.4-3 2.7c1.5-2.3 1.7-4.9.7-7.5C-3.8-8.5-3-11.5 0-16Z"/><path d="M-3.4-4h6.8"/></g><g transform="translate(23 43) scale(1.35)"><path d="M0-16c3 4.5 3.8 7.5 2.3 11.2-1 2.6-.8 5.2.7 7.5C4.8 5.4 5.3 8.8 4.6 12.6H-4.6C-5.3 8.8-4.8 5.4-3 2.7c1.5-2.3 1.7-4.9.7-7.5C-3.8-8.5-3-11.5 0-16Z"/><path d="M-3.4-4h6.8"/></g><circle cx="47" cy="47" r="12"/><circle cx="43" cy="43" r="1.9" fill="currentColor" stroke="none"/><circle cx="49" cy="42" r="1.9" fill="currentColor" stroke="none"/><circle cx="46" cy="48" r="1.9" fill="currentColor" stroke="none"/>'),
    // Lápis desenhando
    desenha: wrap('<path d="M44 8l12 12L26 50l-14 4 4-14Z"/><path d="M38 14l12 12"/><path d="M10 58h44"/>'),
    // Raio do Stop Relâmpago
    stop: wrap('<path d="M36 6L16 36h13l-5 22 24-32H34Z" fill="currentColor" stroke="none"/>'),
    // Interrogação
    quiz: wrap('<path d="M22 22c1-7 6-11 12-11 6.5 0 11 4.4 11 10 0 8-11 9-11 17"/><circle cx="34" cy="51" r="3.4" fill="currentColor" stroke="none"/>'),
    // Olho do impostor
    impostor: wrap('<path d="M4 32c7-13 16-19 28-19s21 6 28 19c-7 13-16 19-28 19S11 45 4 32Z"/><circle cx="32" cy="32" r="9"/><circle cx="32" cy="32" r="3" fill="currentColor" stroke="none"/>'),
    // Cartas
    cartas: wrap('<rect x="10" y="14" width="30" height="42" rx="5" transform="rotate(-9 25 35)"/><rect x="26" y="10" width="30" height="42" rx="5" transform="rotate(8 41 31)"/><circle cx="41" cy="31" r="7"/>'),
    // Dado do Ludo
    ludo: wrap('<rect x="10" y="10" width="44" height="44" rx="10"/><circle cx="22" cy="22" r="4" fill="currentColor" stroke="none"/><circle cx="42" cy="22" r="4" fill="currentColor" stroke="none"/><circle cx="32" cy="32" r="4" fill="currentColor" stroke="none"/><circle cx="22" cy="42" r="4" fill="currentColor" stroke="none"/><circle cx="42" cy="42" r="4" fill="currentColor" stroke="none"/>'),
    // Lua do Devaneio
    devaneio: wrap('<path d="M44 8a26 26 0 1 0 12 36A21 21 0 0 1 44 8Z"/><path d="M50 14l1.6 4.4L56 20l-4.4 1.6L50 26l-1.6-4.4L44 20l4.4-1.6Z"/>'),
    // Telefone com lápis
    telefone: wrap('<path d="M14 10h10l4 14-6 5a34 34 0 0 0 13 13l5-6 14 4v10a6 6 0 0 1-6 6A52 52 0 0 1 8 16a6 6 0 0 1 6-6Z"/>'),
    // Cadeado de código
    decrypto: wrap('<rect x="14" y="28" width="36" height="28" rx="6"/><path d="M22 28v-8a10 10 0 0 1 20 0v8"/><circle cx="32" cy="40" r="4" fill="currentColor" stroke="none"/><path d="M32 44v5"/>'),
    // Jogo da velha
    velha: wrap('<path d="M24 8v48M40 8v48M8 24h48M8 40h48"/><path d="M12 12l8 8M20 12l-8 8"/><circle cx="48" cy="48" r="6"/>'),
  };
})();
