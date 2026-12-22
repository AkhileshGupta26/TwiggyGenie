import { EventEmitter } from 'node:events';
import type { OrderView } from '../types.js';

/**
 * In-process EventEmitter powering SSE streams for:
 *  - Live order tracking pushed into the Genie chat (G3)
 *  - Live group-order participant updates (Bonus)
 */
class AppEventBus extends EventEmitter {
  emitOrderUpdate(order: OrderView): void {
    this.emit(`order:${order.id}`, order);
    this.emit(`user-orders:${order.user_id}`, order);
  }

  onOrderUpdate(orderId: string, listener: (order: OrderView) => void): () => void {
    const channel = `order:${orderId}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }

  onUserOrderUpdate(userId: string, listener: (order: OrderView) => void): () => void {
    const channel = `user-orders:${userId}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }

  emitGroupUpdate(code: string, payload: unknown): void {
    this.emit(`group:${code}`, payload);
  }

  onGroupUpdate(code: string, listener: (payload: unknown) => void): () => void {
    const channel = `group:${code}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }
}

export const eventBus = new AppEventBus();
eventBus.setMaxListeners(200);
