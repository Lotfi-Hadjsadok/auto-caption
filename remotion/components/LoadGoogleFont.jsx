import { useLayoutEffect } from 'react';
import { continueRender, delayRender } from 'remotion';
import { getGoogleFontSpec } from '../../src/renderer/lib/captionStyleUtils.js';

/**
 * Delays Remotion until a Google Font stylesheet is applied (or timeout).
 */
export function LoadGoogleFont({ fontFamilyId }) {
  const spec = fontFamilyId ? getGoogleFontSpec(fontFamilyId) : null;

  useLayoutEffect(() => {
    if (!spec) return;

    const handle = delayRender(`google-font:${spec}`);
    const id = `rem-gf-${spec.replace(/[^a-z0-9]/gi, '')}`;
    if (document.getElementById(id)) {
      continueRender(handle);
      return undefined;
    }

    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;

    const finish = () => continueRender(handle);
    link.onload = finish;
    link.onerror = finish;
    document.head.appendChild(link);

    const t = setTimeout(finish, 10_000);
    return () => clearTimeout(t);
  }, [spec]);

  return null;
}
