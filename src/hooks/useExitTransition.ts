// Author: EuMuno (@eumuno)

import { useEffect, useState } from 'react';

/**
 * Keeps a component mounted for a short moment after `open` turns false so a
 * CSS exit animation can play. `closing` is true during that grace period.
 */
export function useExitTransition(open: boolean, durationMs = 170) {
  const [render, setRender] = useState(open);

  useEffect(() => {
    if (open) {
      setRender(true);
      return;
    }
    const timer = window.setTimeout(() => setRender(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [open, durationMs]);

  return { render: open || render, closing: !open && render };
}
