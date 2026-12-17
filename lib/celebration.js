export function setupCelebration(element) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let cleanupTimer;

  function stop() {
    clearTimeout(cleanupTimer);
    element.classList.remove('is-active');
    element.hidden = true;
  }

  element.addEventListener('animationend', event => {
    if (event.target.classList.contains('santa-flight')) stop();
  });
  document.addEventListener('motionchange', event => { if (event.detail.paused) stop(); });
  preference.addEventListener('change', () => { if (preference.matches) stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('hashchange', stop);

  return { play() {
    stop();
    if (preference.matches || document.body.classList.contains('motion-paused')) return;
    element.hidden = false;
    // Restart a single flight on repeated clicks, without accumulating decorations or timers.
    void element.offsetWidth;
    element.classList.add('is-active');
    cleanupTimer = setTimeout(stop, 5500);
  } };
}
