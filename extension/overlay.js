// Passes messages between the YouTube TV page (the extension's content script) and the Rooting Board inside this frame.
const board = document.getElementById('board');
const BOARD = 'https://mattorefice.github.io';
window.addEventListener('message', (e) => {
  const m = e.data;
  if (!m || typeof m !== 'object') return;
  if (e.source === board.contentWindow) {
    if (e.origin === BOARD && m.rzwUp) window.parent.postMessage(m, '*');
  } else if (e.source === window.parent && m.rzwDown) {
    board.contentWindow.postMessage(m, BOARD);
  }
});
