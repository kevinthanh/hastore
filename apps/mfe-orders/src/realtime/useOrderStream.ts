import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL, apiRequest } from '../api/client';
import type { OrderRealtimeNotification } from '../orderTypes';
import type { ReturnChangeNotification } from '../returnTypes';

export type OrderStreamStatus = 'disabled' | 'connecting' | 'connected';

type StreamTokenResponse = {
  streamToken: string;
  expiresInSeconds: number;
};

type UseOrderStreamOptions = {
  accessToken?: string;
  onAuthExpired?: () => void;
  onNewOrder: (order: OrderRealtimeNotification) => void;
  onReturnChange?: (change: ReturnChangeNotification) => void;
};

const INITIAL_RETRY_DELAY_MS = 3_000;
const MAX_RETRY_DELAY_MS = 30_000;

/**
 * Kết nối SSE nhận đơn hàng mới theo luồng: xin stream token ngắn hạn
 * (EventSource không gắn được header Authorization) rồi mở /api/orders/stream.
 * Tự kết nối lại với token mới khi đứt, backoff tăng dần tới 30s.
 */
export function useOrderStream({ accessToken, onAuthExpired, onNewOrder, onReturnChange }: UseOrderStreamOptions): OrderStreamStatus {
  const [connected, setConnected] = useState(false);
  const callbacksRef = useRef({ onAuthExpired, onNewOrder, onReturnChange });

  useEffect(() => {
    callbacksRef.current = { onAuthExpired, onNewOrder, onReturnChange };
  });

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const token = accessToken;
    let cancelled = false;
    let source: EventSource | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;

    function scheduleReconnect() {
      if (cancelled) {
        return;
      }

      source?.close();
      source = null;
      setConnected(false);

      const delay = Math.min(MAX_RETRY_DELAY_MS, INITIAL_RETRY_DELAY_MS * 2 ** Math.min(attempt, 4));
      attempt += 1;
      retryTimer = window.setTimeout(() => {
        void connect();
      }, delay);
    }

    async function connect() {
      if (cancelled) {
        return;
      }

      try {
        const { streamToken } = await apiRequest<StreamTokenResponse>('/api/orders/stream-token', {
          accessToken: token,
          onAuthExpired: () => callbacksRef.current.onAuthExpired?.(),
          method: 'POST',
          fallbackError: 'Không lấy được stream token',
        });

        if (cancelled) {
          return;
        }

        source = new EventSource(`${API_BASE_URL}/api/orders/stream?token=${encodeURIComponent(streamToken)}`);

        source.addEventListener('connected', () => {
          if (!cancelled) {
            attempt = 0;
            setConnected(true);
          }
        });

        source.addEventListener('new-order', (event) => {
          if (cancelled) {
            return;
          }

          try {
            const payload = JSON.parse((event as MessageEvent<string>).data) as OrderRealtimeNotification;
            callbacksRef.current.onNewOrder(payload);
          } catch {
            // Payload không hợp lệ thì bỏ qua, không làm vỡ stream.
          }
        });

        source.addEventListener('return-change', (event) => {
          if (cancelled) {
            return;
          }

          try {
            const payload = JSON.parse((event as MessageEvent<string>).data) as ReturnChangeNotification;
            callbacksRef.current.onReturnChange?.(payload);
          } catch {
            // Payload không hợp lệ thì bỏ qua, không làm vỡ stream.
          }
        });

        source.onerror = () => {
          scheduleReconnect();
        };
      } catch {
        scheduleReconnect();
      }
    }

    void connect();

    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
      source?.close();
    };
  }, [accessToken]);

  if (!accessToken) {
    return 'disabled';
  }

  return connected ? 'connected' : 'connecting';
}
