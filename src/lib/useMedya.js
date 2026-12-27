import { useCallback, useSyncExternalStore } from 'react';

/** CSS medya sorgusunun şu an uyup uymadığı; ekran değişince günceller. */
export function useMedya(sorgu) {
  const abone = useCallback(
    (cb) => {
      const m = window.matchMedia(sorgu);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    [sorgu]
  );
  return useSyncExternalStore(abone, () => window.matchMedia(sorgu).matches);
}
