import { WIN_TARGET_TOOLTIP } from '../engine/win';

export type TooltipController = {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  dispose: () => void;
};

/**
 * Hover/focus (desktop) + tap-to-toggle (touch) tooltip for the title card.
 * Keeps the popover on-screen and above the canvas.
 */
export function bindWinTooltip(
  brand: HTMLElement,
  tip: HTMLElement,
  opts: { coarsePointer?: () => boolean } = {},
): TooltipController {
  tip.textContent = WIN_TARGET_TOOLTIP;
  let open = false;
  let hoverOpen = false;
  let tapPinned = false;
  let suppressClick = false;

  const isCoarse = () =>
    opts.coarsePointer?.() ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches);

  const place = () => {
    // Reset then clamp so mobile never clips left/right.
    tip.style.left = '0px';
    tip.style.right = 'auto';
    tip.style.transform = 'none';
    const tipRect = tip.getBoundingClientRect();
    const pad = 12;
    const overflowRight = tipRect.right - (window.innerWidth - pad);
    const overflowLeft = tipRect.left - pad;
    if (overflowRight > 0) {
      tip.style.left = `${-overflowRight}px`;
    } else if (overflowLeft < 0) {
      tip.style.left = `${-overflowLeft}px`;
    }
  };

  const sync = () => {
    brand.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      tip.hidden = false;
      place();
    } else {
      tip.hidden = true;
    }
  };

  const show = () => {
    open = true;
    sync();
  };

  const hide = () => {
    open = false;
    hoverOpen = false;
    tapPinned = false;
    sync();
  };

  const toggle = () => {
    if (open && tapPinned) hide();
    else {
      tapPinned = true;
      hoverOpen = false;
      show();
    }
  };

  const onEnter = () => {
    if (isCoarse()) return;
    hoverOpen = true;
    show();
  };

  const onLeave = () => {
    if (isCoarse()) return;
    hoverOpen = false;
    if (!tapPinned) hide();
  };

  const onFocus = () => {
    hoverOpen = true;
    show();
  };

  const onBlur = () => {
    hoverOpen = false;
    if (!tapPinned) hide();
  };

  const onClick = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    // Coarse/touch: always tap-to-toggle. Fine pointer: click toggles only when
    // not already shown via hover (so a click doesn't immediately dismiss).
    if (isCoarse() || !hoverOpen) {
      toggle();
    }
  };

  // Touch path: toggle on pointerup (reliable when click is suppressed elsewhere).
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    e.stopPropagation();
    suppressClick = true;
    toggle();
  };

  const onDocPointer = (e: Event) => {
    if (!open) return;
    const t = e.target;
    if (t instanceof Node && (brand.contains(t) || tip.contains(t))) return;
    hide();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) hide();
  };

  brand.addEventListener('mouseenter', onEnter);
  brand.addEventListener('mouseleave', onLeave);
  brand.addEventListener('focus', onFocus);
  brand.addEventListener('blur', onBlur);
  brand.addEventListener('click', onClick);
  brand.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointerdown', onDocPointer, true);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', place);

  sync();

  return {
    show,
    hide,
    toggle,
    isOpen: () => open,
    dispose: () => {
      brand.removeEventListener('mouseenter', onEnter);
      brand.removeEventListener('mouseleave', onLeave);
      brand.removeEventListener('focus', onFocus);
      brand.removeEventListener('blur', onBlur);
      brand.removeEventListener('click', onClick);
      brand.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerdown', onDocPointer, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
    },
  };
}
