import { useState } from 'react';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Flame,
  Loader2,
} from 'lucide-react';
import { api } from '../api';
import type { CartView, OrderPreview, OrderView, UserProfile } from '../types';

interface CartPanelProps {
  user: UserProfile;
  cart: CartView | null;
  onCartChange: (cart: CartView) => void;
  onOrderPlaced: (order: OrderView) => void;
  onOpenProfile: () => void;
}

export function CartPanel({ user, cart, onCartChange, onOrderPlaced, onOpenProfile }: CartPanelProps) {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueAck, setHighValueAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const updateQty = async (dishId: string, qty: number) => {
    setError('');
    setPreview(null);
    setHighValueAck(false);
    setBusy(true);
    try {
      const res = await api.addToCart({ dish_id: dishId, quantity: qty, mode: 'set' });
      onCartChange(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update cart');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setError('');
    setPreview(null);
    setHighValueAck(false);
    setBusy(true);
    try {
      const res = await api.clearCart();
      onCartChange(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cart');
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setError('');
    setBusy(true);
    setHighValueAck(false);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      onCartChange(p.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.placeOrder(preview.confirmation_id, highValueAck);
      onOrderPlaced(res.order);
      setPreview(null);
      setHighValueAck(false);
      const fresh = await api.getCart();
      onCartChange(fresh.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order placement failed');
    } finally {
      setBusy(false);
    }
  };

  const hasItems = cart && cart.items.length > 0;

  return (
    <aside className="h-full flex flex-col bg-white border-l border-[#EAE4DB]">
      {/* Header */}
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-stone-900">Live Cart</h2>
            <p className="text-[11px] text-stone-500">
              {hasItems ? `${cart.item_count} item${cart.item_count > 1 ? 's' : ''} · ${cart.restaurant_name}` : 'Empty cart'}
            </p>
          </div>
        </div>
        {hasItems && (
          <button
            type="button"
            onClick={handleClear}
            disabled={busy}
            className="text-[11px] font-semibold text-stone-400 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>

      {/* Guardrail Profile Bar */}
      <button
        type="button"
        onClick={onOpenProfile}
        className="mx-4 mt-3 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-left hover:bg-emerald-50 transition cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5" />
            Guardrails Active
          </span>
          <span className="text-[10px] font-semibold text-emerald-700 underline">Edit</span>
        </div>
        <div className="text-[11px] text-emerald-800/80 mt-0.5 leading-snug">
          <span className="font-semibold uppercase">{user.diet}</span> · {user.city} · Budget ₹{user.budget}
          {user.allergens.length > 0 && (
            <span className="block text-red-700 font-medium mt-0.5">
              Blocking: {user.allergens.join(', ')}
            </span>
          )}
        </div>
      </button>

      {error && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {!hasItems ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
            <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-300 flex items-center justify-center mb-3">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <div className="text-sm font-bold text-stone-700">Your cart is empty</div>
            <p className="text-xs text-stone-400 mt-1 leading-relaxed">
              Ask Genie to find something tasty or browse the Explore tab. Every item is checked against your diet and allergens in code.
            </p>
          </div>
        ) : (
          cart.items.map((item) => (
            <div key={item.dish_id} className="p-3 rounded-xl border border-stone-200/80 bg-[#FCFBF9]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center shrink-0 ${
                        item.veg_type === 'veg' ? 'border-emerald-600' : item.veg_type === 'egg' ? 'border-amber-500' : 'border-red-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          item.veg_type === 'veg' ? 'bg-emerald-600' : item.veg_type === 'egg' ? 'bg-amber-500' : 'bg-red-600'
                        }`}
                      />
                    </span>
                    <span className="text-xs font-bold text-stone-900 truncate">{item.dish_name}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-stone-500">
                    <span>₹{item.unit_price}</span>
                    {item.jain_friendly && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Jain</span>
                    )}
                    {item.spice_level >= 3 && (
                      <span className="inline-flex items-center gap-0.5 text-orange-600 font-semibold">
                        <Flame className="w-2.5 h-2.5" /> {item.spice_level}/5
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-stone-900">₹{item.line_total}</div>
                  <div className="mt-1.5 inline-flex items-center border border-stone-200 rounded-lg bg-white overflow-hidden">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                      className="px-1.5 py-1 hover:bg-stone-100 text-stone-600 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2 text-xs font-bold text-stone-900">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                      className="px-1.5 py-1 hover:bg-stone-100 text-stone-600 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pricing & Confirmation Footer */}
      {hasItems && (
        <div className="p-4 border-t border-stone-200 bg-stone-50/70 space-y-3">
          {cart.eta_minutes !== null && (
            <div className="flex items-center justify-between text-xs text-stone-600">
              <span className="inline-flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-orange-500" /> Estimated delivery
              </span>
              <span className="font-bold text-stone-900">
                ~{cart.eta_minutes} mins ({cart.distance_km} km)
              </span>
            </div>
          )}

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span>₹{cart.breakdown.subtotal}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Delivery fee</span>
              <span>₹{cart.breakdown.delivery_fee}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST (5%)</span>
              <span>₹{cart.breakdown.taxes}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-stone-900 pt-1.5 border-t border-stone-200">
              <span>To pay</span>
              <span>₹{cart.breakdown.total}</span>
            </div>
          </div>

          {!cart.within_budget && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Above your default budget of ₹{cart.user_budget}.</span>
            </div>
          )}

          {cart.requires_high_value_confirmation && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span><strong>High-value guardrail:</strong> Orders above ₹2,000 require a second confirmation.</span>
            </div>
          )}

          {!preview ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePreview}
              className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Preview Order & Get Confirmation ID
            </button>
          ) : (
            <div className="space-y-2.5 p-3 rounded-xl bg-white border border-orange-200 shadow-sm">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-stone-600">Confirmation ID</span>
                <span className="font-mono font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded">
                  {preview.confirmation_id}
                </span>
              </div>
              <div className="text-[11px] text-stone-500">
                Deliver to: <span className="text-stone-800 font-medium">{preview.delivery_address}</span>
              </div>

              {preview.requires_high_value_confirmation && (
                <label className="flex items-start gap-2 text-[11px] text-red-700 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highValueAck}
                    onChange={(e) => setHighValueAck(e.target.checked)}
                    className="mt-0.5 accent-red-600"
                  />
                  <span>Yes, I confirm placing this high-value order of ₹{preview.cart.breakdown.total}.</span>
                </label>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setPreview(null); setHighValueAck(false); }}
                  className="flex-1 py-2 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || (preview.requires_high_value_confirmation && !highValueAck)}
                  onClick={handlePlaceOrder}
                  className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Confirm Order
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
