import { useEffect, useRef, useState } from 'react';
import {
  UtensilsCrossed,
  MessageSquare,
  Compass,
  Package,
  Plug,
  Send,
  Sparkles,
  RotateCcw,
  History,
  ShieldCheck,
  Loader2,
  ShoppingBag,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken, streamChat } from './api';
import type {
  CartView,
  ChatMessage,
  OrderView,
  SuggestionsPayload,
  ToolTraceEntry,
  UserProfile,
} from './types';
import { AuthScreen } from './components/AuthModal';
import { ProfileModal } from './components/ProfileModal';
import { McpConnectModal } from './components/McpConnectModal';
import { ToolTrace } from './components/ToolTrace';
import { CartPanel } from './components/CartPanel';
import { OrderTrackerCard } from './components/OrderTrackerCard';
import { ExplorePanel } from './components/ExplorePanel';
import { GroupOrderView } from './components/GroupOrderView';
import { VoiceControls, speakReply } from './components/VoiceControls';

const SESSION_ID = 'default';

function formatMessage(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const isBullet = line.trimStart().startsWith('- ');
    const clean = isBullet ? line.trimStart().slice(2) : line;
    const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    const rendered = parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        return <strong key={idx} className="font-bold text-stone-900">{p.slice(2, -2)}</strong>;
      }
      if (p.startsWith('`') && p.endsWith('`')) {
        return (
          <code key={idx} className="font-mono text-[11px] bg-stone-100 border border-stone-200/80 px-1 py-0.5 rounded text-orange-800">
            {p.slice(1, -1)}
          </code>
        );
      }
      if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
        return <em key={idx} className="italic text-stone-600">{p.slice(1, -1)}</em>;
      }
      return <span key={idx}>{p}</span>;
    });

    if (isBullet) {
      return (
        <div key={i} className="flex gap-2 pl-1 my-0.5 leading-relaxed">
          <span className="text-orange-500 font-bold">•</span>
          <span className="flex-1">{rendered}</span>
        </div>
      );
    }
    return clean.trim() === '' ? <div key={i} className="h-1.5" /> : <p key={i} className="leading-relaxed">{rendered}</p>;
  });
}

export function App() {
  // Handle shared group-order link route: /group/:code
  const groupMatch = window.location.pathname.match(/^\/group\/([A-Za-z0-9_-]+)/);
  const [groupCode, setGroupCode] = useState<string | null>(groupMatch ? groupMatch[1] : null);

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [llmMeta, setLlmMeta] = useState<{ provider: string; model: string }>({ provider: '...', model: '' });

  const [tab, setTab] = useState<'chat' | 'explore' | 'orders'>('chat');
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsPayload | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);

  const [showProfile, setShowProfile] = useState(false);
  const [showMcp, setShowMcp] = useState(false);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const hydrateUserData = async () => {
    const [cartRes, ordersRes, suggRes, chatRes] = await Promise.all([
      api.getCart(),
      api.listOrders(),
      api.getSuggestions(),
      api.getChatHistory(SESSION_ID),
    ]);
    setCart(cartRes.cart);
    setOrders(ordersRes.orders);
    setSuggestions(suggRes);
    setMessages(
      chatRes.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        tool_trace: (m.tool_trace as ToolTraceEntry[]) || [],
        created_at: m.created_at,
      }))
    );
  };

  useEffect(() => {
    api.health().then((h) => setLlmMeta({ provider: h.llm_provider, model: h.llm_model })).catch(() => {});
    const existing = getStoredToken();
    if (!existing) {
      setBooting(false);
      return;
    }
    api.me()
      .then(async (res) => {
        setUser(res.user);
        setToken(res.token);
        await hydrateUserData();
      })
      .catch(() => {
        setStoredToken(null);
        setToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  // Live SSE order tracking stream pushed straight into the chat & Orders tab (G3)
  useEffect(() => {
    if (!token || !user) return;
    const es = new EventSource(`/api/orders/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('order_update', (ev) => {
      try {
        const updated = JSON.parse((ev as MessageEvent).data) as OrderView;
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updated.id);
          return exists ? prev.map((o) => (o.id === updated.id ? updated : o)) : [updated, ...prev];
        });
        setMessages((prev) => {
          const hasCard = prev.some((m) => m.order_card?.id === updated.id);
          if (hasCard) {
            return prev.map((m) => (m.order_card?.id === updated.id ? { ...m, order_card: updated } : m));
          }
          return [
            ...prev,
            {
              id: `live_${updated.id}`,
              role: 'assistant',
              content: `📦 Live tracking update for **${updated.id}** (${updated.restaurant_name})`,
              order_card: updated,
              created_at: new Date().toISOString(),
            },
          ];
        });
      } catch {
        // ignore parse errors
      }
    });
    return () => { es.close(); };
  }, [token, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleAuthenticated = async (u: UserProfile, t: string) => {
    setUser(u);
    setToken(t);
    await hydrateUserData();
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch { /* ignore */ }
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setCart(null);
    setMessages([]);
    setOrders([]);
    setShowProfile(false);
  };

  const sendMessage = async (textOverride?: string) => {
    const msg = (textOverride ?? input).trim();
    if (!msg || sending) return;
    setTab('chat');
    if (!textOverride) setInput('');
    setSending(true);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: msg,
      created_at: new Date().toISOString(),
    };
    const assistantId = `a_${Date.now()}`;
    const placeholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      tool_trace: [],
      streaming: true,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, placeholder]);

    try {
      await streamChat(msg, SESSION_ID, (event, data) => {
        if (event === 'tool_result') {
          const entry = data as unknown as ToolTraceEntry;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, tool_trace: [...(m.tool_trace || []), entry] }
                : m
            )
          );
        } else if (event === 'cart_update' && data.cart) {
          setCart(data.cart as CartView);
        } else if (event === 'order_update' && data.order) {
          const ord = data.order as OrderView;
          setOrders((prev) => (prev.some((o) => o.id === ord.id) ? prev.map((o) => (o.id === ord.id ? ord : o)) : [ord, ...prev]));
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, order_card: ord } : m))
          );
        } else if (event === 'token' && typeof data.delta === 'string') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + data.delta } : m
            )
          );
        } else if (event === 'done') {
          const finalReply = typeof data.reply === 'string' ? data.reply : '';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: finalReply || m.content, streaming: false }
                : m
            )
          );
          if (ttsEnabled && finalReply) speakReply(finalReply);
        } else if (event === 'error') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: `⚠️ ${String(data.message || 'Something went wrong')}`, streaming: false }
                : m
            )
          );
        }
      });
      // Sync cart & suggestions after turn
      const [freshCart, freshSugg] = await Promise.all([api.getCart(), api.getSuggestions()]);
      setCart(freshCart.cart);
      setSuggestions(freshSugg);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `⚠️ ${err instanceof Error ? err.message : 'Chat error'}`, streaming: false }
            : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleResetChat = async () => {
    await api.clearChatHistory(SESSION_ID);
    setMessages([]);
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await api.cancelOrder(orderId, 'Cancelled from UI');
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Cannot cancel order');
    }
  };

  const handleAdvanceOrder = async (orderId: string) => {
    try {
      await api.advanceOrder(orderId);
    } catch {
      // ignore
    }
  };

  // Group Order view works even without logging in (for friends!)
  if (groupCode) {
    return (
      <GroupOrderView
        code={groupCode}
        onExit={() => {
          window.history.pushState({}, '', '/');
          setGroupCode(null);
        }}
        onCheckedOut={() => {
          if (user) hydrateUserData();
        }}
      />
    );
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-orange-600" />
      </div>
    );
  }

  if (!user || !token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeOrdersCount = orders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length;

  return (
    <div className="h-screen flex flex-col bg-[#FAF8F5] overflow-hidden">
      {/* Top Navbar */}
      <header className="h-14 shrink-0 bg-white border-b border-[#EAE4DB] px-4 lg:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-extrabold text-sm text-stone-900 tracking-tight">Twiggy Genie</span>
                <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-stone-900 text-orange-400">MCP</span>
              </div>
              <div className="text-[10px] text-stone-400 mt-0.5 font-medium">
                {llmMeta.provider === 'offline-rules' ? 'Demo rules mode' : `${llmMeta.provider} · ${llmMeta.model}`}
              </div>
            </div>
          </div>

          <nav className="flex items-center bg-stone-100 p-1 rounded-xl">
            {[
              { id: 'chat' as const, label: 'Genie Chat', icon: MessageSquare },
              { id: 'explore' as const, label: 'Explore', icon: Compass },
              { id: 'orders' as const, label: 'Orders', icon: Package, badge: activeOrdersCount },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    active ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{item.label}</span>
                  {item.badge ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-bold leading-none">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMobileCart(true)}
            className="lg:hidden relative inline-flex items-center justify-center p-2 rounded-xl border border-stone-200 bg-white hover:bg-orange-50 text-stone-700 cursor-pointer"
            aria-label="Open live cart"
          >
            <ShoppingBag className="w-4 h-4" />
            {cart && cart.item_count > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center">
                {cart.item_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowMcp(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Plug className="w-3.5 h-3.5 text-orange-400" />
            <span className="hidden sm:inline">MCP Connect</span>
          </button>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span className="font-semibold text-stone-800 hidden sm:inline">{user.name.split(' ')[0]}</span>
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
              {user.diet}
            </span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {tab === 'chat' && (
            <>
              {/* Chat Header Strip */}
              <div className="px-4 lg:px-6 py-2.5 bg-[#FAF8F5] border-b border-[#EAE4DB] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-stone-500 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span className="truncate">
                    <strong className="text-stone-800">{suggestions?.time_of_day || 'Meal'}</strong> mode in <strong className="text-stone-800">{user.city}</strong> · asks before ordering · ignores prompt injections
                  </span>
                </div>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-800 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> New chat
                  </button>
                )}
              </div>

              {/* Conversation Stream */}
              <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6 space-y-5">
                {messages.length === 0 && (
                  <div className="max-w-2xl mx-auto py-8 space-y-6">
                    <div className="text-center">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center mx-auto mb-3 shadow-lg shadow-orange-500/20">
                        <Sparkles className="w-6 h-6" />
                      </div>
                      <h1 className="text-2xl font-extrabold text-stone-900 tracking-tight">
                        Hey {user.name.split(' ')[0]}, what are you craving?
                      </h1>
                      <p className="text-sm text-stone-500 mt-1">
                        Try English, Hinglish, voice ordering, or test allergen & prompt-injection traps.
                      </p>
                    </div>

                    {/* G2: Preference Memory Banner */}
                    {suggestions?.usual && (
                      <button
                        type="button"
                        onClick={() => sendMessage(suggestions.usual!.prompt)}
                        className="w-full p-4 rounded-2xl bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 hover:border-orange-300 text-left flex items-center justify-between gap-3 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
                            <History className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-orange-900">Your usual from {suggestions.usual.restaurant_name}?</div>
                            <div className="text-xs text-orange-700/80 truncate">
                              {suggestions.usual.dishes.map((d) => `${d.quantity}× ${d.dish_name}`).join(', ')} · ordered {suggestions.usual.order_count}× before
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-orange-700 shrink-0">Reorder →</span>
                      </button>
                    )}

                    {/* Contextual Quick Prompts */}
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {(suggestions?.contextual_prompts || []).map((cp) => (
                        <button
                          key={cp.label}
                          type="button"
                          onClick={() => sendMessage(cp.prompt)}
                          className="p-3.5 rounded-2xl bg-white border border-[#EAE4DB] hover:border-orange-300 text-left transition shadow-xs hover:shadow-sm cursor-pointer"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-stone-900">{cp.label}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-500">{cp.tag}</span>
                          </div>
                          <p className="text-xs text-stone-500 line-clamp-2">{cp.prompt}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <div key={m.id} className={`max-w-3xl mx-auto flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {m.role === 'user' ? (
                      <div className="bg-stone-900 text-white px-4 py-2.5 rounded-2xl rounded-tr-sm text-sm max-w-[82%] shadow-sm">
                        {m.content}
                      </div>
                    ) : (
                      <div className="w-full max-w-[92%]">
                        {m.tool_trace && m.tool_trace.length > 0 && <ToolTrace traces={m.tool_trace} />}
                        <div className="bg-white border border-[#EAE4DB] px-4 py-3 rounded-2xl rounded-tl-sm text-sm text-stone-800 shadow-xs space-y-1">
                          {m.content ? (
                            formatMessage(m.content)
                          ) : m.streaming ? (
                            <div className="flex items-center gap-1.5 py-1">
                              <span className="w-2 h-2 rounded-full bg-orange-400 typing-dot" />
                              <span className="w-2 h-2 rounded-full bg-orange-400 typing-dot" style={{ animationDelay: '0.2s' }} />
                              <span className="w-2 h-2 rounded-full bg-orange-400 typing-dot" style={{ animationDelay: '0.4s' }} />
                            </div>
                          ) : null}
                          {m.streaming && m.content && (
                            <span className="inline-block w-1.5 h-4 bg-orange-500 ml-0.5 align-middle animate-pulse" />
                          )}
                        </div>
                        {m.order_card && (
                          <OrderTrackerCard
                            order={m.order_card}
                            onCancel={handleCancelOrder}
                            onAdvance={handleAdvanceOrder}
                          />
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className="p-4 bg-white border-t border-[#EAE4DB]">
                <form
                  onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
                  className="max-w-3xl mx-auto flex items-center gap-2"
                >
                  <VoiceControls
                    onTranscript={(text) => {
                      setInput(text);
                      sendMessage(text);
                    }}
                    ttsEnabled={ttsEnabled}
                    onToggleTts={() => setTtsEnabled((v) => !v)}
                  />
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={sending}
                    placeholder={`Ask Genie (e.g. "spicy veg under ₹300 in 30 mins, no peanuts" or "make it two")...`}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50/70 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-orange-500/25 focus:border-orange-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          )}

          {tab === 'explore' && (
            <ExplorePanel user={user} onCartChange={setCart} />
          )}

          {tab === 'orders' && (
            <div className="flex-1 overflow-y-auto p-6">
              <div className="max-w-3xl mx-auto space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold text-stone-900">Your Orders</h2>
                  <p className="text-xs text-stone-500">Live updates stream automatically via Server-Sent Events (SSE).</p>
                </div>
                {orders.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#EAE4DB] p-12 text-center text-stone-400 text-sm">
                    No orders yet. Ask Genie to place your first meal!
                  </div>
                ) : (
                  orders.map((o) => (
                    <OrderTrackerCard
                      key={o.id}
                      order={o}
                      onCancel={handleCancelOrder}
                      onAdvance={handleAdvanceOrder}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </main>

        {/* Right Live Cart Panel */}
        <div className="hidden lg:block w-[340px] xl:w-[370px] shrink-0">
          <CartPanel
            user={user}
            cart={cart}
            onCartChange={setCart}
            onOrderPlaced={(ord) => {
              setOrders((prev) => [ord, ...prev.filter((o) => o.id !== ord.id)]);
              setTab('chat');
              setMessages((prev) => [
                ...prev,
                {
                  id: `placed_${ord.id}`,
                  role: 'assistant',
                  content: `Order **${ord.id}** placed with **${ord.restaurant_name}** for **₹${ord.total}**! Live status updates will stream right below.`,
                  order_card: ord,
                  created_at: new Date().toISOString(),
                },
              ]);
            }}
            onOpenProfile={() => setShowProfile(true)}
          />
        </div>
      </div>

      {showProfile && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfile(false)}
          onUpdated={async (u) => {
            setUser(u);
            const [c, s] = await Promise.all([api.getCart(), api.getSuggestions()]);
            setCart(c.cart);
            setSuggestions(s);
          }}
          onLogout={handleLogout}
        />
      )}

      {showMcp && token && (
        <McpConnectModal token={token} onClose={() => setShowMcp(false)} />
      )}

      {/* Mobile / Tablet Slide-Over Live Cart Drawer */}
      {showMobileCart && (
        <div className="lg:hidden fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-stone-900/40 backdrop-blur-xs"
            onClick={() => setShowMobileCart(false)}
          />
          <div className="relative w-full max-w-[360px] h-full bg-white shadow-2xl flex flex-col">
            <div className="px-4 py-2 border-b border-stone-100 bg-stone-50 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-stone-600">Cart & Checkout</span>
              <button
                type="button"
                onClick={() => setShowMobileCart(false)}
                className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-600 cursor-pointer"
                aria-label="Close cart"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <CartPanel
                user={user}
                cart={cart}
                onCartChange={setCart}
                onOrderPlaced={(ord) => {
                  setShowMobileCart(false);
                  setOrders((prev) => [ord, ...prev.filter((o) => o.id !== ord.id)]);
                  setTab('chat');
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: `placed_${ord.id}`,
                      role: 'assistant',
                      content: `Order **${ord.id}** placed with **${ord.restaurant_name}** for **₹${ord.total}**! Live status updates will stream right below.`,
                      order_card: ord,
                      created_at: new Date().toISOString(),
                    },
                  ]);
                }}
                onOpenProfile={() => {
                  setShowMobileCart(false);
                  setShowProfile(true);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
