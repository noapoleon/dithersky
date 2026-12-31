// The screens are old: now and then one flickers, a line of text slips sideways, and a bright band rolls down.
const STEP_MS = 45, REST_MS = [500, 2600] as const; // how fast a fit moves, and the calm between fits
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const pick = <T>(l: readonly T[]): T | undefined => l[Math.floor(Math.random() * l.length)];

export function attachFlicker(): void {
  const rest = (): void => { setTimeout(fit, REST_MS[0] + Math.random() * (REST_MS[1] - REST_MS[0])); };
  const fit = (): void => {
    const s = document.hidden || calm.matches || 'moving' in document.body.dataset ? undefined
      : pick([...document.querySelectorAll<HTMLElement>('#readout, .title h2, #photo-info')].filter((e) => getComputedStyle(e).visibility === 'visible' && e.offsetWidth));
    if (!s) return rest();
    const lines = s.children.length ? [...s.querySelectorAll<HTMLElement>('b, .seedline, #status, span')] : [s], bloom = s.closest('.panel')!.querySelector<HTMLElement>(':scope > .bloom');
    let left = 4 + Math.floor(Math.random() * 6), slipped: HTMLElement | undefined;
    s.classList.add('rolling');
    const step = (): void => {
      if (slipped) slipped.style.transform = '';
      if (!left--) { s.style.opacity = ''; s.style.removeProperty('--roll'); s.classList.remove('rolling'); if (bloom) bloom.style.opacity = ''; return rest(); }
      const dim = Math.random() < 0.5 ? 1 : 0.72 + Math.random() * 0.2;
      s.style.opacity = String(dim); if (bloom) bloom.style.opacity = String(dim);
      s.style.setProperty('--roll', `${Math.floor(((8 - left) / 9) * (s.offsetHeight / 2)) * 2}px`);
      // Slips are one art pixel, so the letters stay on the grid
      slipped = Math.random() < 0.55 ? pick(lines) : undefined;
      if (slipped) slipped.style.transform = `translateX(${Math.random() < 0.5 ? -2 : 2}px)`;
      setTimeout(step, STEP_MS);
    };
    step();
  };
  rest();
}
