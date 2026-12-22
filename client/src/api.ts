import type {
  CartView,
  GroupOrder,
  OrderPreview,
  OrderView,
  SafeDish,
  SafeRestaurant,
  SuggestionsPayload,
  UserProfile,
} from './types';

const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (auth) {
    const token = getStoredToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.code || 'API_ERROR',
      data.message || `Request failed (${res.status})`,
      res.status,
      data.details
    );
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{ status: string; llm_provider: string; llm_model: string }>('/health', {}, false),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    address?: string;
    diet: string;
    allergens: string[];
    budget: number;
  }) =>
    request<{ user: UserProfile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false),

  login: (email: string, password: string) =>
    request<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, false),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => request<{ user: UserProfile; token: string }>('/api/auth/me'),

  updateProfile: (patch: Partial<Pick<UserProfile, 'name' | 'city' | 'address' | 'diet' | 'allergens' | 'budget'>>) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  searchRestaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) qs.set(k, String(v));
    }
    return request<{
      restaurants: SafeRestaurant[];
      matching_dishes: SafeDish[];
      total_found: number;
      security_notices: string[];
    }>(`/api/restaurants?${qs.toString()}`);
  },

  getMenu: (restaurantId: string, safeOnly = false) =>
    request<{ restaurant: SafeRestaurant; dishes: SafeDish[]; security_notice?: string }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?safe_only=${safeOnly}`
    ),

  getCart: () => request<{ cart: CartView }>('/api/cart'),

  addToCart: (payload: {
    dish_id: string;
    quantity?: number;
    mode?: 'add' | 'set';
    replace_cart?: boolean;
  }) =>
    request<{ cart: CartView }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeCartItem: (dishId: string) =>
    request<{ cart: CartView }>(`/api/cart/items/${encodeURIComponent(dishId)}`, { method: 'DELETE' }),

  clearCart: () => request<{ cart: CartView }>('/api/cart', { method: 'DELETE' }),

  previewOrder: (delivery_address?: string) =>
    request<OrderPreview>('/api/orders/preview', {
      method: 'POST',
      body: JSON.stringify({ delivery_address }),
    }),

  placeOrder: (confirmation_id: string, confirm_high_value = false) =>
    request<{ order: OrderView }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, confirm_high_value }),
    }),

  listOrders: () => request<{ orders: OrderView[] }>('/api/orders'),

  cancelOrder: (orderId: string, reason?: string) =>
    request<{ order: OrderView }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  advanceOrder: (orderId: string) =>
    request<{ order: OrderView | null }>(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: 'POST',
    }),

  getSuggestions: () => request<SuggestionsPayload>('/api/suggestions'),

  getChatHistory: (sessionId: string) =>
    request<{
      session_id: string;
      messages: Array<{ id: string; role: 'user' | 'assistant'; content: string; tool_trace: unknown[]; created_at: string }>;
    }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}`),

  clearChatHistory: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),

  // Group Orders (Bonus)
  createGroup: (restaurant_id: string, title?: string) =>
    request<{ group: GroupOrder; share_path: string }>('/api/groups', {
      method: 'POST',
      body: JSON.stringify({ restaurant_id, title }),
    }),

  getGroup: (code: string) =>
    request<{
      group: GroupOrder;
      menu: Array<{
        id: string;
        name: string;
        veg_type: string;
        jain_friendly: boolean;
        spice_level: number;
        allergens: string[];
        price: number;
        rating: number;
      }>;
    }>(`/api/groups/${encodeURIComponent(code)}`, {}, false),

  addGroupItem: (
    code: string,
    payload: { participant_name: string; diet: string; allergens: string[]; dish_id: string; quantity: number }
  ) =>
    request<{ group: GroupOrder }>(`/api/groups/${encodeURIComponent(code)}/items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false),

  checkoutGroup: (code: string) =>
    request<{ preview: OrderPreview; group: GroupOrder }>(`/api/groups/${encodeURIComponent(code)}/checkout`, {
      method: 'POST',
    }),
};

/**
 * Stream chat SSE events from POST /api/chat
 */
export async function streamChat(
  message: string,
  sessionId: string,
  onEvent: (event: string, data: Record<string, unknown>) => void
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, session_id: sessionId }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Chat request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const lines = part.split('\n');
      let eventType = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine) as Record<string, unknown>;
        onEvent(eventType, parsed);
      } catch {
        // ignore malformed chunk
      }
    }
  }
}
