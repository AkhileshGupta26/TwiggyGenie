import { CheckCircle2, Clock, Bike, ChefHat, XCircle, FastForward } from 'lucide-react';
import type { OrderStatus, OrderView } from '../types';

const STEPS: Array<{ status: OrderStatus; label: string; icon: typeof Clock }> = [
  { status: 'PLACED', label: 'Placed', icon: Clock },
  { status: 'ACCEPTED', label: 'Accepted', icon: CheckCircle2 },
  { status: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { status: 'OUT_FOR_DELIVERY', label: 'On the way', icon: Bike },
  { status: 'DELIVERED', label: 'Delivered', icon: CheckCircle2 },
];

interface OrderTrackerCardProps {
  order: OrderView;
  onCancel?: (orderId: string) => void;
  onAdvance?: (orderId: string) => void;
}

export function OrderTrackerCard({ order, onCancel, onAdvance }: OrderTrackerCardProps) {
  const isCancelled = order.status === 'CANCELLED';
  const activeIdx = STEPS.findIndex((s) => s.status === order.status);
  const progressPct = isCancelled ? 0 : Math.max(8, (activeIdx / (STEPS.length - 1)) * 100);

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm mt-2">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-semibold text-stone-500">{order.id}</span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isCancelled
                  ? 'bg-red-100 text-red-700'
                  : order.status === 'DELIVERED'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-orange-100 text-orange-700'
              }`}
            >
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <div className="font-bold text-sm text-stone-900 mt-0.5">{order.restaurant_name}</div>
          <div className="text-xs text-stone-500">
            {order.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(', ')} · ₹{order.total}
          </div>
        </div>
        {!isCancelled && order.status !== 'DELIVERED' && (
          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">ETA</div>
            <div className="text-sm font-extrabold text-orange-600">~{order.eta_minutes}m</div>
          </div>
        )}
      </div>

      {isCancelled ? (
        <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 rounded-xl px-3 py-2 border border-red-200">
          <XCircle className="w-4 h-4 shrink-0" />
          Order was cancelled.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative h-2 bg-stone-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                order.status === 'DELIVERED' ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 to-amber-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-5 gap-1">
            {STEPS.map((step, i) => {
              const done = i <= activeIdx;
              const Icon = step.icon;
              return (
                <div key={step.status} className={`flex flex-col items-center text-center ${done ? 'text-stone-900' : 'text-stone-400'}`}>
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center mb-1 transition ${
                      i === activeIdx && order.status !== 'DELIVERED'
                        ? 'bg-orange-500 text-white ring-4 ring-orange-100'
                        : done
                        ? 'bg-emerald-500 text-white'
                        : 'bg-stone-100 text-stone-400'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                  </div>
                  <span className="text-[10px] font-semibold leading-tight">{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {order.timeline.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-stone-100 text-[11px] text-stone-500 flex items-center justify-between gap-2">
          <span className="truncate">{order.timeline[order.timeline.length - 1].note}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onAdvance && !isCancelled && order.status !== 'DELIVERED' && (
              <button
                type="button"
                onClick={() => onAdvance(order.id)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                title="Advance simulator stage immediately"
              >
                <FastForward className="w-3 h-3" /> Next step
              </button>
            )}
            {onCancel && order.can_cancel && (
              <button
                type="button"
                onClick={() => onCancel(order.id)}
                className="text-[10px] font-semibold px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
