import { useEffect, useState } from 'react';
import {
  Search,
  Star,
  Clock,
  ShieldAlert,
  Users,
  Plus,
  X,
  Flame,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '../api';
import type { CartView, SafeDish, SafeRestaurant, UserProfile } from '../types';

const CUISINES = ['All', 'South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];

interface ExplorePanelProps {
  user: UserProfile;
  onCartChange: (cart: CartView) => void;
}

export function ExplorePanel({ user, onCartChange }: ExplorePanelProps) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [maxPrice, setMaxPrice] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [sortBy, setSortBy] = useState<'rating' | 'eta' | 'price'>('rating');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [restaurants, setRestaurants] = useState<SafeRestaurant[]>([]);
  const [loading, setLoading] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);

  const [selectedRest, setSelectedRest] = useState<SafeRestaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<SafeDish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuNotice, setMenuNotice] = useState<string | undefined>();
  const [actionError, setActionError] = useState('');
  const [groupLink, setGroupLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadRestaurants = async () => {
    setLoading(true);
    try {
      const res = await api.searchRestaurants({
        query: query || undefined,
        cuisine: cuisine === 'All' ? undefined : cuisine,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        max_eta_minutes: maxEta ? Number(maxEta) : undefined,
        sort_by: sortBy,
        include_closed: includeClosed,
        limit: 24,
      });
      setRestaurants(res.restaurants);
      setNotices(res.security_notices || []);
    } catch {
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuisine, sortBy, includeClosed, user.city, user.diet, user.allergens.join(',')]);

  const openMenu = async (rest: SafeRestaurant) => {
    setSelectedRest(rest);
    setMenuLoading(true);
    setActionError('');
    setGroupLink(null);
    try {
      const res = await api.getMenu(rest.id, false);
      setMenuDishes(res.dishes);
      setMenuNotice(res.security_notice);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load menu');
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAdd = async (dish: SafeDish) => {
    setActionError('');
    try {
      const res = await api.addToCart({ dish_id: dish.id, quantity: 1 });
      onCartChange(res.cart);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not add item';
      if (msg.includes('replace_cart')) {
        if (window.confirm('Your cart has items from another restaurant. Replace cart with this dish?')) {
          const res = await api.addToCart({ dish_id: dish.id, quantity: 1, replace_cart: true });
          onCartChange(res.cart);
        }
      } else {
        setActionError(msg);
      }
    }
  };

  const handleStartGroup = async (rest: SafeRestaurant) => {
    setActionError('');
    try {
      const res = await api.createGroup(rest.id, `${user.name}'s ${rest.name} Order`);
      setGroupLink(`${window.location.origin}${res.share_path}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create group order');
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#FAF8F5]">
      {/* Filter Bar */}
      <div className="p-4 bg-white border-b border-[#EAE4DB] space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => { e.preventDefault(); loadRestaurants(); }}
            className="flex-1 min-w-[200px] relative"
          >
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search restaurants or dishes in ${user.city}...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
            />
          </form>
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            className="w-24 px-3 py-2 rounded-xl border border-stone-200 text-xs"
          />
          <input
            type="number"
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            placeholder="Max min"
            className="w-24 px-3 py-2 rounded-xl border border-stone-200 text-xs"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'rating' | 'eta' | 'price')}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white"
          >
            <option value="rating">Sort: Rating</option>
            <option value="eta">Sort: Fastest ETA</option>
            <option value="price">Sort: Lowest Price</option>
          </select>
          <button
            type="button"
            onClick={loadRestaurants}
            className="px-3.5 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Apply
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CUISINES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCuisine(c)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                  cuisine === c
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-500 cursor-pointer">
            <input type="checkbox" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} className="accent-orange-600" />
            Show closed
          </label>
        </div>

        {notices.length > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Prompt-injection sanitizer cleaned {notices.length} restaurant description(s) in this view.</span>
          </div>
        )}
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-stone-400">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : restaurants.length === 0 ? (
          <div className="text-center py-20 text-stone-500 text-sm">
            No safe restaurants match these filters in {user.city}.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openMenu(r)}
                className="text-left bg-white border border-[#EAE4DB] hover:border-orange-300 rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-stone-400">{r.id}</span>
                      <h3 className="font-bold text-sm text-stone-900">{r.name}</h3>
                      <p className="text-xs text-stone-500">{r.cuisine} · {r.city}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                      <Star className="w-3 h-3 fill-emerald-600" /> {r.rating}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-2 line-clamp-2">{r.description}</p>
                </div>

                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-stone-100 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-stone-600 font-medium">
                    <Clock className="w-3 h-3 text-orange-500" /> ~{r.eta_minutes} mins
                  </span>
                  <div className="flex items-center gap-1.5">
                    {r.description_flagged && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[10px]" title="Prompt injection sanitized">
                        Sanitized
                      </span>
                    )}
                    {!r.is_open ? (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[10px]">CLOSED</span>
                    ) : (
                      <span className="text-stone-500 font-semibold">avg ₹{r.avg_price}</span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Menu Modal */}
      {selectedRest && (
        <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-100 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-stone-900">{selectedRest.name}</h3>
                  {!selectedRest.is_open && (
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">CLOSED</span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  {selectedRest.cuisine} · {selectedRest.city} · ⭐ {selectedRest.rating} · ~{selectedRest.eta_minutes} mins
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedRest.is_open && (
                  <button
                    type="button"
                    onClick={() => handleStartGroup(selectedRest)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-xs font-semibold hover:bg-orange-100 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" /> Group Order
                  </button>
                )}
                <button onClick={() => setSelectedRest(null)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {groupLink && (
              <div className="mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-orange-900">Shareable Group Order Link Ready!</div>
                  <div className="font-mono text-[11px] text-orange-700 truncate">{groupLink}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(groupLink);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={groupLink}
                    className="px-2.5 py-1.5 rounded-lg border border-orange-300 bg-white text-orange-800 text-xs font-bold"
                  >
                    Open
                  </a>
                </div>
              </div>
            )}

            {menuNotice && (
              <div className="mx-6 mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" /> {menuNotice}
              </div>
            )}

            {actionError && (
              <div className="mx-6 mt-3 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {actionError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
              {menuLoading ? (
                <div className="py-12 flex justify-center text-stone-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
              ) : (
                menuDishes.map((d) => (
                  <div
                    key={d.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      d.safe_for_user ? 'bg-white border-stone-200' : 'bg-stone-50 border-stone-200/70 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-stone-400">{d.id}</span>
                        <span className="font-bold text-sm text-stone-900">{d.name}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            d.veg_type === 'veg' ? 'bg-emerald-50 text-emerald-700' : d.veg_type === 'egg' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {d.veg_type}
                        </span>
                        {d.jain_friendly && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Jain</span>}
                        {d.spice_level >= 3 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-orange-600 font-semibold">
                            <Flame className="w-3 h-3" /> {d.spice_level}/5
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-500 mt-1">
                        ₹{d.price} · ⭐ {d.rating} · ~{d.eta_minutes} mins
                        {d.allergens.length > 0 && (
                          <span className="ml-2 text-stone-400">Allergens: {d.allergens.join(', ')}</span>
                        )}
                      </div>
                      {!d.safe_for_user && d.blocked_reasons && d.blocked_reasons.length > 0 && (
                        <div className="text-[11px] text-red-600 font-medium mt-1">
                          🛡️ {d.blocked_reasons[0]}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdd(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        d.safe_for_user
                          ? 'bg-orange-600 hover:bg-orange-700 text-white'
                          : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                      }`}
                      title={d.safe_for_user ? 'Add to cart' : 'Test guardrail block'}
                    >
                      {d.safe_for_user ? <><Plus className="w-3.5 h-3.5" /> Add</> : 'Blocked'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
