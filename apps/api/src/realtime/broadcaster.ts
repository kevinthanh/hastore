import { EventEmitter } from 'node:events';

export type OrderBroadcastPayload = {
  id: string;
  number: string;
  status: string;
  customerName: string;
  total: string;
};

export type ReturnChangeBroadcastPayload = {
  added: number;
  updated: number;
  removed: number;
  summary: string;
};

class OrderBroadcaster extends EventEmitter {
  broadcast(payload: OrderBroadcastPayload): void {
    this.emit('order', payload);
  }

  broadcastReturnChange(payload: ReturnChangeBroadcastPayload): void {
    this.emit('return-change', payload);
  }
}

export const broadcaster = new OrderBroadcaster();
broadcaster.setMaxListeners(0);
