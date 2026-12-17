export function setupConfetti(canvas, button) {
  const context = canvas.getContext('2d');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = preference.matches;
  let frame = 0;
  let lastTime = 0;
  let width = 0;
  let height = 0;
  let particles = [];
  let elapsed = 0;
  let burstUntil = 0;
  const colors = ['#c94346', '#2c7151', '#efbf4f', '#ef9daf', '#bad2aa'];

  function resize() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function particle(burst = false) {
    return { x: Math.random() * width, y: burst ? -Math.random() * height * .5 : -20,
      size: 4 + Math.random() * 5, speed: burst ? 85 + Math.random() * 110 : 22 + Math.random() * 23,
      rotation: Math.random() * 6.28, spin: (Math.random() - .5) * 3,
      drift: (Math.random() - .5) * 35, color: colors[Math.floor(Math.random() * colors.length)] };
  }

  function tick(time) {
    frame = 0;
    if (paused || document.hidden || !context) return;
    const dt = Math.min((time - (lastTime || time)) / 1000, .045);
    lastTime = time;
    elapsed += dt;
    if (elapsed > .6 && particles.length < 55) { particles.push(particle()); elapsed = 0; }
    context.clearRect(0, 0, width, height);
    particles = particles.filter(p => p.y < height + 25);
    for (const p of particles) {
      p.y += p.speed * dt;
      p.x += (Math.sin(time / 1100 + p.rotation) * 15 + p.drift) * dt;
      p.rotation += p.spin * dt;
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.rotation);
      context.fillStyle = p.color;
      context.globalAlpha = time < burstUntil ? .9 : .55;
      context.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * .5 * Math.cos(p.rotation));
      context.restore();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    document.body.classList.toggle('motion-paused', paused);
    document.dispatchEvent(new CustomEvent('motionchange', { detail: { paused } }));
    button.textContent = paused ? 'Activar papelitos' : 'Pausar papelitos';
    button.setAttribute('aria-pressed', String(paused));
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    context?.clearRect(0, 0, width, height);
    lastTime = 0;
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  button.addEventListener('click', () => { paused = !paused; sync(); });
  preference.addEventListener('change', () => { paused = preference.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  addEventListener('resize', resize);
  resize();
  for (let i = 0; i < 15; i++) { const p = particle(); p.y = Math.random() * height; particles.push(p); }
  sync();
  return { burst() {
    if (paused || !context) return;
    burstUntil = performance.now() + 5000;
    particles.push(...Array.from({ length: 90 }, () => particle(true)));
    particles = particles.slice(-180);
  } };
}
