import { useEffect, useState } from 'react';
import { Users, UtensilsCrossed, Plus, ArrowLeft, ShieldCheck, Loader2 } from 'lucide-react';
import { api, getStoredToken } from '../api';
import type { GroupOrder } from '../types';

const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'shellfish', 'egg'];

interface GroupOrderViewProps {
  code: string;
  onExit: () => void;
  onCheckedOut?: () => void;
}

export function GroupOrderView({ code, onExit, onCheckedOut }: GroupOrderViewProps) {
  const [group, setGroup] = useState<GroupOrder | null>(null);
  const [menu, setMenu] = useState<Array<{
    id: string;
    name: string;
    veg_type: string;
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    price: number;
    rating: number;
  }>>([]);
  const [name, setName] = useState('');
  const [diet, setDiet] = useState('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);

  const hasHostToken = Boolean(getStoredToken());

  useEffect(() => {
    let es: EventSource | null = null;
    api.getGroup(code)
      .then((res) => {
        setGroup(res.group);
        setMenu(res.menu);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Group not found'))
      .finally(() => setLoading(false));

    es = new EventSource(`/api/groups/${encodeURIComponent(code)}/stream`);
    es.addEventListener('group_update', (ev) => {
      try {
        setGroup(JSON.parse((ev as MessageEvent).data));
      } catch {
        // ignore
      }
    });
    return () => { es?.close(); };
  }, [code]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleAdd = async (dishId: string) => {
    if (!name.trim()) {
      setError('Enter your name first before adding an item.');
      return;
    }
    setError('');
    try {
      const res = await api.addGroupItem(code, {
        participant_name: name.trim(),
        diet,
        allergens,
        dish_id: dishId,
        quantity: 1,
      });
      setGroup(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add dish');
    }
  };

  const handleCheckout = async () => {
    setCheckingOut(true);
    setError('');
    try {
      await api.checkoutGroup(code);
      onCheckedOut?.();
      onExit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed (must be logged in as host)');
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-orange-600" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <button onClick={onExit} className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back to Twiggy Genie
          </button>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
            <Users className="w-3.5 h-3.5" /> Group Code: {code.toUpperCase()}
          </div>
        </div>

        {group && (
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Menu */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EAE4DB] p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center">
                  <UtensilsCrossed className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-lg font-extrabold text-stone-900">{group.title}</h1>
                  <p className="text-xs text-stone-500">{group.restaurant_name} · Per-person guardrails active</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                <div className="text-xs font-bold text-stone-700 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Your details & safety profile
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name (e.g. Priya)"
                    className="px-3 py-2 rounded-lg border border-stone-200 bg-white text-sm"
                  />
                  <select value={diet} onChange={(e) => setDiet(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-200 bg-white text-sm">
                    <option value="veg">Vegetarian</option>
                    <option value="jain">Jain</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAllergen(a)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer ${
                        allergens.includes(a) ? 'bg-red-50 border-red-300 text-red-700' : 'bg-white border-stone-200 text-stone-600'
                      }`}
                    >
                      {allergens.includes(a) ? '✕ ' : '+ '}{a.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">{error}</div>
              )}

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {menu.map((d) => (
                  <div key={d.id} className="p-3 rounded-xl border border-stone-200 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-stone-900">{d.name}</div>
                      <div className="text-xs text-stone-500">
                        ₹{d.price} · {d.veg_type}{d.jain_friendly ? ' · Jain' : ''}
                        {d.allergens.length > 0 ? ` · Contains: ${d.allergens.join(', ')}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdd(d.id)}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Group Cart */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EAE4DB] p-5 flex flex-col justify-between h-fit">
              <div>
                <h2 className="font-bold text-base text-stone-900 mb-1">Live Group Bag</h2>
                <p className="text-xs text-stone-500 mb-4">{group.participant_count} participant(s) joined · synced live via SSE</p>

                {group.items.length === 0 ? (
                  <div className="text-center py-8 text-xs text-stone-400">No items added yet. Be the first!</div>
                ) : (
                  <div className="space-y-2 mb-4">
                    {group.items.map((item) => (
                      <div key={item.id} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70 flex justify-between items-center text-xs">
                        <div>
                          <div className="font-bold text-stone-900">{item.quantity}× {item.dish_name}</div>
                          <div className="text-[11px] text-stone-500">
                            {item.participant_name} ({item.participant_diet})
                          </div>
                        </div>
                        <span className="font-bold text-stone-800">₹{item.line_total}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-stone-200 space-y-3">
                <div className="flex justify-between text-sm font-extrabold text-stone-900">
                  <span>Group Subtotal</span>
                  <span>₹{group.subtotal}</span>
                </div>
                {hasHostToken && group.items.length > 0 && (
                  <button
                    type="button"
                    disabled={checkingOut}
                    onClick={handleCheckout}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {checkingOut ? 'Importing...' : 'Import Group Items to Cart & Preview'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
