import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, readRequestError, SESSION_INVALID_MESSAGE } from './client';

export type UseApiQueryOptions = {
  /** Đường dẫn API (bắt đầu bằng /api/...). Truyền null để tạm dừng query. */
  path: string | null;
  accessToken?: string;
  onAuthExpired?: () => void;
  /** Thông báo lỗi mặc định khi server không trả message cụ thể. */
  fallbackError: string;
  /** Tăng giá trị này để buộc query chạy lại (dùng chung giữa nhiều query). */
  refreshTick?: number;
  /**
   * Mặc định true: giữ data của lần tải trước trong lúc tải lại (bảng không bị trắng).
   * Đặt false khi data cũ thuộc ngữ cảnh khác (ví dụ đổi shop) và không được hiển thị tạm.
   */
  keepPreviousData?: boolean;
};

export type UseApiQueryResult<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Chạy lại query hiện tại. */
  reload: () => void;
  /** Cập nhật data cục bộ sau mutation mà không cần refetch. */
  setData: (updater: (current: T | null) => T | null) => void;
};

type QueryResult<T> = {
  key: string;
  data: T | null;
  error: string | null;
};

export function useApiQuery<T>(options: UseApiQueryOptions): UseApiQueryResult<T> {
  const { path, accessToken, refreshTick = 0, keepPreviousData = true } = options;
  const [internalTick, setInternalTick] = useState(0);
  const [result, setResult] = useState<QueryResult<T> | null>(null);

  const callbacksRef = useRef({ onAuthExpired: options.onAuthExpired, fallbackError: options.fallbackError });
  useEffect(() => {
    callbacksRef.current = { onAuthExpired: options.onAuthExpired, fallbackError: options.fallbackError };
  });

  const enabled = path !== null && Boolean(accessToken);
  const key = enabled ? `${refreshTick}:${internalTick}:${accessToken}:${path}` : null;

  useEffect(() => {
    if (key === null || path === null || !accessToken) {
      return;
    }

    let cancelled = false;

    apiRequest<T>(path, {
      accessToken,
      onAuthExpired: () => callbacksRef.current.onAuthExpired?.(),
      fallbackError: callbacksRef.current.fallbackError,
    })
      .then((data) => {
        if (!cancelled) {
          setResult({ key, data, error: null });
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setResult({ key, data: null, error: readRequestError(requestError, callbacksRef.current.fallbackError) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [key, path, accessToken]);

  const reload = useCallback(() => {
    setInternalTick((tick) => tick + 1);
  }, []);

  const setData = useCallback((updater: (current: T | null) => T | null) => {
    setResult((current) => (current ? { ...current, data: updater(current.data) } : current));
  }, []);

  const unauthorized = path !== null && !accessToken;
  const loading = key !== null && result?.key !== key;

  const isCurrentResult = result !== null && result.key === key;

  return {
    data: key !== null && result !== null && (keepPreviousData || isCurrentResult) ? result.data : null,
    loading,
    error: unauthorized ? SESSION_INVALID_MESSAGE : isCurrentResult ? result.error : null,
    reload,
    setData,
  };
}
