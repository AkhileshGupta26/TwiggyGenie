import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { generateId } from '../lib/auth.js';
import { checkDishGuardrails, normalizeAllergens, normalizeDiet } from '../lib/guardrails.js';
import { eventBus } from '../lib/events.js';
import { addToCart, clearCart, getMenu, previewOrder } from '../services/commerce.js';
import { requireAuth } from '../middleware/auth.js';
import { CommerceError, type DishRow, type RestaurantRow } from '../types.js';

export const groupRouter = Router();

async function getGroupPayload(code: string) {
  const db = getDb();
  const res = await db.execute({ sql: 'SELECT * FROM group_orders WHERE UPPER(code) = UPPER(?)', args: [code] });
  if (res.rows.length === 0) {
    throw new CommerceError('NOT_FOUND', `Group order "${code}" not found.`, 404);
  }
  const g = res.rows[0] as unknown as Record<string, unknown>;
  const itemsRes = await db.execute({
    sql: 'SELECT * FROM group_order_items WHERE group_code = ? ORDER BY created_at ASC',
    args: [String(g.code)],
  });
  const items = itemsRes.rows.map((row) => ({
    id: Number(row.id),
    participant_name: String(row.participant_name),
    participant_diet: String(row.participant_diet),
    participant_allergens: JSON.parse(String(row.participant_allergens || '[]')),
    dish_id: String(row.dish_id),
    dish_name: String(row.dish_name),
    unit_price: Number(row.unit_price),
    quantity: Number(row.quantity),
    line_total: Number(row.unit_price) * Number(row.quantity),
  }));
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  return {
    code: String(g.code),
    restaurant_id: String(g.restaurant_id),
    restaurant_name: String(g.restaurant_name),
    title: String(g.title),
    status: String(g.status),
    items,
    subtotal,
    participant_count: new Set(items.map((i) => i.participant_name.toLowerCase())).size,
    created_at: String(g.created_at),
  };
}

const createGroupSchema = z.object({
  restaurant_id: z.string().min(1),
  title: z.string().min(1).max(80).optional(),
});

groupRouter.post('/groups', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createGroupSchema.parse(req.body ?? {});
    const menu = await getMenu(req.user!, { restaurant_id: parsed.restaurant_id });
    if (!menu.restaurant.is_open) {
      throw new CommerceError('RESTAURANT_CLOSED', `${menu.restaurant.name} is currently closed.`, 409);
    }
    const code = generateId('grp').slice(4, 10).toUpperCase();
    const db = getDb();
    await db.execute({
      sql: `INSERT INTO group_orders (code, host_user_id, restaurant_id, restaurant_name, title, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`,
      args: [
        code,
        req.user!.id,
        menu.restaurant.id,
        menu.restaurant.name,
        parsed.title || `${req.user!.name}'s Group Order`,
        new Date().toISOString(),
      ],
    });
    const group = await getGroupPayload(code);
    res.status(201).json({ group, share_path: `/group/${code}` });
  } catch (err) {
    next(err);
  }
});

// Public read so friends can open the shared link in any browser/incognito window
groupRouter.get('/groups/:code', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const group = await getGroupPayload(String(req.params.code));
    const db = getDb();
    const dishRes = await db.execute({
      sql: 'SELECT id, name, veg_type, jain_friendly, spice_level, allergens, price, rating FROM dishes WHERE restaurant_id = ? ORDER BY rating DESC',
      args: [group.restaurant_id],
    });
    const menu = dishRes.rows.map((d) => ({
      id: String(d.id),
      name: String(d.name),
      veg_type: String(d.veg_type),
      jain_friendly: Number(d.jain_friendly) === 1,
      spice_level: Number(d.spice_level),
      allergens: JSON.parse(String(d.allergens || '[]')),
      price: Number(d.price),
      rating: Number(d.rating),
    }));
    res.json({ group, menu });
  } catch (err) {
    next(err);
  }
});

groupRouter.get('/groups/:code/stream', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const code = String(req.params.code).toUpperCase();
    const group = await getGroupPayload(code);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: group_update\ndata: ${JSON.stringify(group)}\n\n`);
    const off = eventBus.onGroupUpdate(code, (payload) => {
      res.write(`event: group_update\ndata: ${JSON.stringify(payload)}\n\n`);
    });
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      off();
    });
  } catch (err) {
    next(err);
  }
});

const addGroupItemSchema = z.object({
  participant_name: z.string().min(1).max(40),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(10).default(1),
});

groupRouter.post('/groups/:code/items', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = addGroupItemSchema.parse(req.body ?? {});
    const group = await getGroupPayload(String(req.params.code));
    if (group.status !== 'OPEN') {
      throw new CommerceError('VALIDATION_ERROR', 'This group order is already closed.', 409);
    }

    const db = getDb();
    const dishRes = await db.execute({
      sql: 'SELECT * FROM dishes WHERE UPPER(id) = UPPER(?) AND restaurant_id = ?',
      args: [parsed.dish_id, group.restaurant_id],
    });
    if (dishRes.rows.length === 0) {
      throw new CommerceError('NOT_FOUND', 'Dish not found at this group restaurant.', 404);
    }
    const restRes = await db.execute({ sql: 'SELECT * FROM restaurants WHERE id = ?', args: [group.restaurant_id] });
    const dish = dishRes.rows[0] as unknown as DishRow;
    const rest = restRes.rows[0] as unknown as RestaurantRow;

    const friendDiet = normalizeDiet(parsed.diet || 'nonveg');
    const friendAllergens = normalizeAllergens(parsed.allergens || []);
    const check = checkDishGuardrails({ diet: friendDiet, allergens: friendAllergens }, dish, rest);
    if (!check.allowed && check.code) {
      throw new CommerceError(check.code, check.reasons.join(' '), 422);
    }

    await db.execute({
      sql: `INSERT INTO group_order_items (group_code, participant_name, participant_diet, participant_allergens, dish_id, dish_name, unit_price, quantity, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        group.code,
        parsed.participant_name.trim(),
        friendDiet,
        JSON.stringify(friendAllergens),
        dish.id,
        dish.name,
        Number(dish.price),
        parsed.quantity,
        new Date().toISOString(),
      ],
    });

    const updated = await getGroupPayload(group.code);
    eventBus.emitGroupUpdate(group.code, updated);
    res.status(201).json({ group: updated });
  } catch (err) {
    next(err);
  }
});

// Host imports group items into their Twiggy cart and generates a preview
groupRouter.post('/groups/:code/checkout', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const group = await getGroupPayload(String(req.params.code));
    if (group.items.length === 0) {
      throw new CommerceError('EMPTY_CART', 'No items in this group order yet.', 400);
    }
    await clearCart(req.user!);
    for (const item of group.items) {
      await addToCart(req.user!, { dish_id: item.dish_id, quantity: item.quantity });
    }
    const preview = await previewOrder(req.user!);
    res.json({ preview, group });
  } catch (err) {
    next(err);
  }
});
