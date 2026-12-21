import type { PointerEvent } from 'react';

const MAX_DEGREES = 6;

/**
 * Leans the element's .tilt-card toward the mouse. Spread onto the element
 * around the card: it stays still, so the edge can't slip out from under the
 * pointer. Touch is ignored; globals.css handles the lift and reduced motion.
 */
export const tiltHandlers = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') return;
    const card = event.currentTarget.querySelector<HTMLElement>('.tilt-card');
    if (!card) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    card.style.setProperty('--tilt-x', `${(-y * 2 * MAX_DEGREES).toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${(x * 2 * MAX_DEGREES).toFixed(2)}deg`);
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    const card = event.currentTarget.querySelector<HTMLElement>('.tilt-card');
    card?.style.removeProperty('--tilt-x');
    card?.style.removeProperty('--tilt-y');
  },
};
