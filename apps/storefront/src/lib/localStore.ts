'use client';

import { useSyncExternalStore } from 'react';

/** Một giá trị lưu trong localStorage của trình duyệt, đồng bộ giữa các tab. */
export function createLocalStore<T>(key: string, empty: T, isValid: (value: unknown) => boolean) {
  const changeEvent = `${key}-change`;
  let cachedRaw: string | null = null;
  let cached = empty;

  function read() {
    const raw = localStorage.getItem(key);

    // useSyncExternalStore cần cùng một tham chiếu khi dữ liệu không đổi.
    if (raw !== cachedRaw) {
      cachedRaw = raw;

      try {
        const parsed: unknown = JSON.parse(raw ?? 'null');
        cached = isValid(parsed) ? (parsed as T) : empty;
      } catch {
        cached = empty;
      }
    }

    return cached;
  }

  function write(value: T) {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(changeEvent));
  }

  function subscribe(onChange: () => void) {
    window.addEventListener(changeEvent, onChange);
    window.addEventListener('storage', onChange);

    return () => {
      window.removeEventListener(changeEvent, onChange);
      window.removeEventListener('storage', onChange);
    };
  }

  const useValue = () => useSyncExternalStore(subscribe, read, () => empty);

  return { read, write, useValue };
}
