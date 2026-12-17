import type { MouseEvent } from 'react';

/** Classes for a list card whose whole surface triggers its main action. */
export const clickableRowClass = 'cursor-pointer transition-colors hover:bg-bg';

/**
 * Click handler for a list card: runs the card's main action unless the click
 * landed on a control inside it (button, link, input), which keeps its own action.
 * Keyboard users reach the same action through the card's visible button.
 */
export function rowClick(action: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const control = target.closest('button, a, input, select, textarea, label, [role="button"]');
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) {
      return;
    }
    if (window.getSelection()?.toString()) {
      return;
    }
    action();
  };
}
