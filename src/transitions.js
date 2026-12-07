// Page transitions, with the browser's View Transitions API.
//
// `document.startViewTransition(update)` takes a picture of the page, runs
// `update` (which changes the page), takes a picture of the new page, then
// lets us animate between the two pictures. Ours:
//
//   open  the new page (an instrument) appears inside a circle that grows
//         from where you struck the instrument, until it fills the screen,
//         while the home page behind it zooms gently towards you and fades
//   back  the instrument page shrinks into a circle and disappears into the
//         instrument it came from
//
// Browsers without the API, and people who ask their system for less motion,
// get an instant change instead.

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const EASE = 'cubic-bezier(0.65, 0, 0.25, 1)';

// origin: {x, y} in the window, or a function that finds it once the new
// page is in place (going back, the instrument only exists after `update`)
export function pageTransition(update, { direction, origin }) {
  if (!document.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.transition = direction;
  const transition = document.startViewTransition(update);

  transition.ready
    .then(() => {
      const point = (typeof origin === 'function' ? origin() : origin) ?? {
        x: innerWidth / 2,
        y: innerHeight / 2,
      };
      const { x, y } = point;
      // Far enough to cover the furthest corner of the window
      const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const dot = `circle(0px at ${x}px ${y}px)`;
      const full = `circle(${reach}px at ${x}px ${y}px)`;
      const opening = direction === 'open';
      const timing = { duration: opening ? 760 : 560, easing: EASE, fill: 'both' };
      const at = `${x}px ${y}px`;

      root.animate(
        { clipPath: opening ? [dot, full] : [full, dot] },
        { ...timing, pseudoElement: opening ? '::view-transition-new(root)' : '::view-transition-old(root)' },
      );
      root.animate(
        {
          transformOrigin: [at, at],
          transform: opening ? ['scale(1)', 'scale(1.08)'] : ['scale(1.08)', 'scale(1)'],
          opacity: opening ? [1, 0.25] : [0.25, 1],
        },
        { ...timing, pseudoElement: opening ? '::view-transition-old(root)' : '::view-transition-new(root)' },
      );
    })
    .catch(() => {});

  transition.finished
    .finally(() => {
      delete root.dataset.transition;
    })
    .catch(() => {});
}
