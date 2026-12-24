import { useEffect, useState } from 'react';

export type ViewportMode = 'desktop' | 'mobile-landscape' | 'mobile-portrait';

export interface ViewportLayout {
  mode: ViewportMode;
  tiltDeg: number;
  slabDepthPx: number;
}

function detectViewportLayout(): ViewportLayout {
  if (typeof window === 'undefined') {
    return { mode: 'desktop', tiltDeg: 18, slabDepthPx: 20 };
  }

  const isShortLandscape = window.matchMedia(
    '(orientation: landscape) and (max-height: 560px)'
  ).matches;

  if (isShortLandscape) {
    return { mode: 'mobile-landscape', tiltDeg: 13, slabDepthPx: 15 };
  }

  const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
  if (isDesktop) {
    return { mode: 'desktop', tiltDeg: 18, slabDepthPx: 20 };
  }

  return { mode: 'mobile-portrait', tiltDeg: 16, slabDepthPx: 18 };
}

export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => detectViewportLayout());

  useEffect(() => {
    const mqLandscape = window.matchMedia(
      '(orientation: landscape) and (max-height: 560px)'
    );
    const mqDesktop = window.matchMedia('(min-width: 1024px)');

    const update = () => {
      const next = detectViewportLayout();
      setLayout((prev) =>
        prev.mode === next.mode && prev.tiltDeg === next.tiltDeg ? prev : next
      );
    };

    mqLandscape.addEventListener('change', update);
    mqDesktop.addEventListener('change', update);
    window.addEventListener('resize', update);

    return () => {
      mqLandscape.removeEventListener('change', update);
      mqDesktop.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return layout;
}
