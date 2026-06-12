import { EventEmitter } from 'node:events';

export type OrderBroadcastPayload = {
  wooOrderId: number;
  number: string | null;
  status: string;
  customerName: string | null;
  total: string;
};

class OrderBroadcaster extends EventEmitter {
  broadcast(payload: OrderBroadcastPayload): void {
    this.emit('order', payload);
  }
}

export const broadcaster = new OrderBroadcaster();
broadcaster.setMaxListeners(0);
