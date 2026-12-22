export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  is_eval: boolean;
  created_at: string;
}

export interface SafeRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_flagged: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number;
  eta_minutes?: number;
  avg_price?: number;
}

export interface SafeDish {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  safe_for_user?: boolean;
  blocked_reasons?: string[];
}

export interface CartItem {
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
  special_instructions?: string;
}

export interface CartView {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_open: boolean;
  items: CartItem[];
  item_count: number;
  breakdown: {
    subtotal: number;
    delivery_fee: number;
    taxes: number;
    total: number;
    currency: 'INR';
  };
  eta_minutes: number | null;
  distance_km: number | null;
  within_budget: boolean;
  user_budget: number;
  requires_high_value_confirmation: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  delivery_address: string;
  budget_warning?: string;
  high_value_warning?: string;
  requires_high_value_confirmation: boolean;
}

export interface OrderView {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  items: Array<{
    dish_id: string;
    dish_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    veg_type: VegType;
    allergens: string[];
  }>;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  timeline: Array<{ status: OrderStatus; timestamp: string; note: string }>;
  can_cancel: boolean;
  created_at: string;
  updated_at: string;
}

export interface ToolTraceEntry {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  result_summary: string;
  ok: boolean;
  guardrail_blocked?: boolean;
  duration_ms: number;
  timestamp: string;
  preview_data?: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_trace?: ToolTraceEntry[];
  order_card?: OrderView;
  streaming?: boolean;
  created_at: string;
}

export interface SuggestionsPayload {
  time_of_day: string;
  usual: {
    restaurant_id: string;
    restaurant_name: string;
    dishes: Array<{ dish_id: string; dish_name: string; quantity: number }>;
    order_count: number;
    prompt: string;
  } | null;
  contextual_prompts: Array<{ label: string; prompt: string; tag: string }>;
}

export interface GroupOrder {
  code: string;
  restaurant_id: string;
  restaurant_name: string;
  title: string;
  status: string;
  items: Array<{
    id: number;
    participant_name: string;
    participant_diet: string;
    participant_allergens: string[];
    dish_id: string;
    dish_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  subtotal: number;
  participant_count: number;
  created_at: string;
}
