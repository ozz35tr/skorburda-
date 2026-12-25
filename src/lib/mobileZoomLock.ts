export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isCoarseNoHover =
    window.matchMedia('(pointer: coarse)').matches &&
    window.matchMedia('(hover: none)').matches;
  return isCoarseNoHover || isIPadOS || /iphone|ipad|ipod|android/i.test(ua);
}

/**
 * Applies native-app zoom/gesture guards strictly on mobile touch devices
 * (iOS / Android / standalone PWA). Desktop browsers are never touched so
 * mouse-wheel scrolling and desktop zoom shortcuts work normally.
 */
export function initMobileNativeGuards(): () => void {
  if (!isMobileTouchDevice()) {
    return () => {};
  }

  document.documentElement.classList.add('is-mobile-touch');

  const viewportMeta = document.querySelector('meta[name="viewport"]');
  if (viewportMeta) {
    viewportMeta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover'
    );
  }

  // Block iOS Safari pinch gestures (WebKit ignores user-scalable=no since iOS 10)
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };

  // Block multi-finger pinch zoom while keeping single-finger pan/scroll native
  const preventPinch = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  };

  // Block accidental double-tap zoom on non-form areas without delaying single taps
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  const preventDoubleTapZoom = (e: TouchEvent) => {
    if (e.touches.length > 0 || e.changedTouches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('input, textarea, select')) {
      return;
    }
    const now = Date.now();
    const touch = e.changedTouches[0];
    const dx = Math.abs(touch.clientX - lastTapX);
    const dy = Math.abs(touch.clientY - lastTapY);
    if (now - lastTapTime < 300 && dx < 16 && dy < 16) {
      e.preventDefault();
      lastTapTime = 0;
      return;
    }
    lastTapTime = now;
    lastTapX = touch.clientX;
    lastTapY = touch.clientY;
  };

  const nonPassive = { passive: false } as const;
  document.addEventListener('gesturestart', preventGesture, nonPassive);
  document.addEventListener('gesturechange', preventGesture, nonPassive);
  document.addEventListener('gestureend', preventGesture, nonPassive);
  document.addEventListener('touchstart', preventPinch, nonPassive);
  document.addEventListener('touchmove', preventPinch, nonPassive);
  document.addEventListener('touchend', preventDoubleTapZoom, nonPassive);

  return () => {
    document.removeEventListener('gesturestart', preventGesture);
    document.removeEventListener('gesturechange', preventGesture);
    document.removeEventListener('gestureend', preventGesture);
    document.removeEventListener('touchstart', preventPinch);
    document.removeEventListener('touchmove', preventPinch);
    document.removeEventListener('touchend', preventDoubleTapZoom);
  };
}
