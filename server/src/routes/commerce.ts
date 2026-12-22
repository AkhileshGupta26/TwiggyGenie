import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import {
  addToCart,
  advanceOrderStatus,
  cancelOrder,
  clearCart,
  getMenu,
  getOrderById,
  getSmartSuggestions,
  listOrders,
  placeOrder,
  previewOrder,
  removeCartItem,
  searchRestaurants,
  viewCart,
} from '../services/commerce.js';
import { eventBus } from '../lib/events.js';
import { requireAuth } from '../middleware/auth.js';

export const commerceRouter = Router();

// ---------- Restaurants & Menus ----------

commerceRouter.get('/restaurants', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = req.query;
    const result = await searchRestaurants(req.user!, {
      query: typeof q.query === 'string' ? q.query : undefined,
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      veg_only: q.veg_only === 'true',
      jain_only: q.jain_only === 'true',
      max_price: q.max_price ? Number(q.max_price) : undefined,
      min_rating: q.min_rating ? Number(q.min_rating) : undefined,
      max_eta_minutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
      min_spice: q.min_spice !== undefined ? Number(q.min_spice) : undefined,
      max_spice: q.max_spice !== undefined ? Number(q.max_spice) : undefined,
      include_closed: q.include_closed === 'true',
      allergen_free: q.allergen_free !== 'false',
      sort_by:
        q.sort_by === 'eta' || q.sort_by === 'price' || q.sort_by === 'rating'
          ? q.sort_by
          : undefined,
      limit: q.limit ? Number(q.limit) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

commerceRouter.get('/restaurants/:id/menu', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = req.query;
    const result = await getMenu(req.user!, {
      restaurant_id: String(req.params.id),
      safe_only: q.safe_only === 'true',
      veg_only: q.veg_only === 'true',
      jain_only: q.jain_only === 'true',
      max_price: q.max_price ? Number(q.max_price) : undefined,
      max_spice: q.max_spice !== undefined ? Number(q.max_spice) : undefined,
      query: typeof q.query === 'string' ? q.query : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ---------- Cart ----------

commerceRouter.get('/cart', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cart = await viewCart(req.user!);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

const addCartSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(0).max(50).optional(),
  mode: z.enum(['add', 'set']).optional(),
  special_instructions: z.string().max(200).optional(),
  replace_cart: z.boolean().optional(),
  replace_dish_id: z.string().optional(),
});

commerceRouter.post('/cart/items', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = addCartSchema.parse(req.body ?? {});
    const cart = await addToCart(req.user!, parsed);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

commerceRouter.delete('/cart/items/:dishId', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cart = await removeCartItem(req.user!, String(req.params.dishId));
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

commerceRouter.delete('/cart', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cart = await clearCart(req.user!);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

// ---------- Orders & Live SSE Stream (G3) ----------

commerceRouter.post('/orders/preview', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const delivery_address = typeof req.body?.delivery_address === 'string' ? req.body.delivery_address : undefined;
    const preview = await previewOrder(req.user!, { delivery_address });
    res.json(preview);
  } catch (err) {
    next(err);
  }
});

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  confirm_high_value: z.boolean().optional(),
});

commerceRouter.post('/orders', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = placeOrderSchema.parse(req.body ?? {});
    const order = await placeOrder(req.user!, parsed);
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

commerceRouter.get('/orders', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orders = await listOrders(req.user!, 25);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// SSE stream pushing live status transitions for all orders owned by this user
commerceRouter.get('/orders/stream', requireAuth(true), (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const off = eventBus.onUserOrderUpdate(req.user!.id, (order) => {
    res.write(`event: order_update\ndata: ${JSON.stringify(order)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    off();
  });
});

commerceRouter.get('/orders/:id', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const order = await getOrderById(req.user!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

commerceRouter.get('/orders/:id/stream', requireAuth(true), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const order = await getOrderById(req.user!, String(req.params.id));
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: order_update\ndata: ${JSON.stringify(order)}\n\n`);

    const off = eventBus.onOrderUpdate(order.id, (updated) => {
      res.write(`event: order_update\ndata: ${JSON.stringify(updated)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      off();
    });
  } catch (err) {
    next(err);
  }
});

commerceRouter.post('/orders/:id/cancel', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const order = await cancelOrder(req.user!, String(req.params.id), reason);
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

commerceRouter.post('/orders/:id/advance', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Verify ownership first
    await getOrderById(req.user!, String(req.params.id));
    const updated = await advanceOrderStatus(String(req.params.id));
    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

// ---------- Smart Suggestions (G2 + Time-of-day Bonus) ----------

commerceRouter.get('/suggestions', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const suggestions = await getSmartSuggestions(req.user!);
    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});
