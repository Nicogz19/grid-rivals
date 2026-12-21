import { useEffect, type RefObject } from 'react';

/**
 * Keyboard support for a vertical menu: Up/Down (and W/S) move focus between
 * the buttons inside `ref`, and `onEscape` (if given) runs on Escape.
 * The first button is focused on mount so the menu works without a mouse.
 */
export function useMenuKeys(ref: RefObject<HTMLElement | null>, onEscape?: () => void, autoFocus = true): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const buttons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    if (autoFocus) buttons()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscape) {
        e.preventDefault();
        onEscape();
        return;
      }
      const dir = e.key === 'ArrowDown' || e.key === 's' ? 1 : e.key === 'ArrowUp' || e.key === 'w' ? -1 : 0;
      if (dir === 0) return;
      const list = buttons();
      if (list.length === 0) return;
      e.preventDefault();
      const index = list.indexOf(document.activeElement as HTMLButtonElement);
      const next = index === -1 ? 0 : (index + dir + list.length) % list.length;
      list[next].focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref, onEscape, autoFocus]);
}
