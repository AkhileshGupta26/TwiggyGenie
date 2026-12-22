import { getDb } from '../db.js';
import { config } from '../config.js';
import { advanceOrderStatus } from './commerce.js';

let simTimer: NodeJS.Timeout | null = null;
let ticking = false;

/**
 * Periodically advances active orders along the Twiggy lifecycle:
 * PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
 * Each transition emits an SSE event via eventBus so Genie chat updates live (G3).
 */
export function startOrderSimulator(): void {
  if (simTimer) return;
  const interval = Math.max(3000, config.orderSimIntervalMs);
  // Check every 3s, advance each order once `interval` ms have elapsed since its last transition.
  simTimer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      const db = getDb();
      const cutoff = Date.now() - interval;
      const res = await db.execute({
        sql: `SELECT id FROM orders
              WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
                AND last_status_at <= ?
              LIMIT 25`,
        args: [cutoff],
      });
      for (const row of res.rows) {
        await advanceOrderStatus(String(row.id));
      }
    } catch (err) {
      console.error('[simulator] tick error:', err);
    } finally {
      ticking = false;
    }
  }, 3000);
  simTimer.unref?.();
}

export function stopOrderSimulator(): void {
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
}
