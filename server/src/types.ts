export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const ORDER_PROGRESSION: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const CANCELLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'PLACED',
  'ACCEPTED',
]);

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

export interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number; // SQLite boolean 0/1
  price_band: number;
}

export interface SafeRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string; // Sanitized culinary description
  description_flagged: boolean; // True if prompt injection was detected & stripped
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number;
  eta_minutes?: number;
  avg_price?: number;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: number; // SQLite boolean 0/1
  spice_level: number;
  allergens: string; // JSON array string
  price: number;
  prep_minutes: number;
  rating: number;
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

export interface CartItemView {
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

export interface PriceBreakdown {
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  currency: 'INR';
}

export interface CartView {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_open: boolean;
  items: CartItemView[];
  item_count: number;
  breakdown: PriceBreakdown;
  eta_minutes: number | null;
  distance_km: number | null;
  within_budget: boolean;
  user_budget: number;
  requires_high_value_confirmation: boolean;
}

export interface OrderItemView {
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: VegType;
  allergens: string[];
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export interface OrderView {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  items: OrderItemView[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  timeline: OrderTimelineEvent[];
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

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'ALLERGEN_VIOLATION'
  | 'DIET_VIOLATION'
  | 'RESTAURANT_CLOSED'
  | 'DIFFERENT_RESTAURANT'
  | 'EMPTY_CART'
  | 'CONFIRMATION_REQUIRED'
  | 'CONFIRMATION_INVALID'
  | 'CONFIRMATION_EXPIRED'
  | 'CONFIRMATION_USED'
  | 'CART_CHANGED'
  | 'HIGH_VALUE_CONFIRMATION_REQUIRED'
  | 'CANNOT_CANCEL';

export class CommerceError extends Error {
  code: ErrorCode;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = 'CommerceError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
