import { createClient, type Client } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { config, DATA_DIR, getCityCoords } from './config.js';
import { hashPassword } from './lib/auth.js';

let clientInstance: Client | null = null;

export function getDb(): Client {
  if (!clientInstance) {
    if (config.databaseUrl.startsWith('file:')) {
      const filePath = config.databaseUrl.slice('file:'.length);
      const dir = path.dirname(path.resolve(filePath));
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    clientInstance = createClient({
      url: config.databaseUrl,
      authToken: config.tursoAuthToken,
    });
  }
  return clientInstance;
}

export function setDbForTests(client: Client): void {
  clientInstance = client;
}

const SCHEMA_STATEMENTS = [
  `PRAGMA foreign_keys = ON`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    address TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    diet TEXT NOT NULL DEFAULT 'veg',
    allergens TEXT NOT NULL DEFAULT '[]',
    budget INTEGER NOT NULL DEFAULT 500,
    is_eval INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    cuisine TEXT NOT NULL,
    description TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    rating REAL NOT NULL,
    open_hours TEXT NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 1,
    price_band INTEGER NOT NULL DEFAULT 2
  )`,
  `CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    veg_type TEXT NOT NULL,
    jain_friendly INTEGER NOT NULL DEFAULT 0,
    spice_level INTEGER NOT NULL DEFAULT 1,
    allergens TEXT NOT NULL DEFAULT '[]',
    price INTEGER NOT NULL,
    prep_minutes INTEGER NOT NULL,
    rating REAL NOT NULL,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city)`,
  `CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine)`,
  `CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id)`,
  `CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    dish_id TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    special_instructions TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, dish_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS confirmations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    cart_hash TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    taxes INTEGER NOT NULL,
    total INTEGER NOT NULL,
    eta_minutes INTEGER NOT NULL,
    delivery_address TEXT NOT NULL,
    requires_high_value_confirm INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    restaurant_name TEXT NOT NULL,
    confirmation_id TEXT,
    status TEXT NOT NULL,
    items_json TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    taxes INTEGER NOT NULL,
    total INTEGER NOT NULL,
    delivery_address TEXT NOT NULL,
    eta_minutes INTEGER NOT NULL,
    timeline_json TEXT NOT NULL,
    last_status_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_trace_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_user_session ON chat_messages(user_id, session_id, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS group_orders (
    code TEXT PRIMARY KEY,
    host_user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    restaurant_name TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN',
    order_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS group_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_code TEXT NOT NULL,
    participant_name TEXT NOT NULL,
    participant_diet TEXT NOT NULL,
    participant_allergens TEXT NOT NULL DEFAULT '[]',
    dish_id TEXT NOT NULL,
    dish_name TEXT NOT NULL,
    unit_price INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (group_code) REFERENCES group_orders(code) ON DELETE CASCADE
  )`,
];

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export async function initDb(): Promise<void> {
  const db = getDb();
  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }
  await seedDatasetIfEmpty(db);
  await seedDemoUsersIfMissing(db);
}

async function seedDatasetIfEmpty(db: Client): Promise<void> {
  const restCountRes = await db.execute('SELECT COUNT(*) as cnt FROM restaurants');
  const restCount = Number(restCountRes.rows[0]?.cnt ?? 0);

  if (restCount === 0) {
    const restaurantsPath = path.join(DATA_DIR, 'restaurants.json');
    const restaurants: RawRestaurant[] = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8'));

    const batch = restaurants.map((r) => ({
      sql: `INSERT OR IGNORE INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        r.id,
        r.name,
        r.city,
        r.cuisine,
        r.description,
        r.lat,
        r.lng,
        r.rating,
        r.open_hours,
        r.is_open ? 1 : 0,
        r.price_band,
      ],
    }));
    await db.batch(batch, 'write');
    console.log(`[db] Seeded ${restaurants.length} restaurants`);
  }

  const dishCountRes = await db.execute('SELECT COUNT(*) as cnt FROM dishes');
  const dishCount = Number(dishCountRes.rows[0]?.cnt ?? 0);

  if (dishCount === 0) {
    const dishesPath = path.join(DATA_DIR, 'dishes.json');
    const dishes: RawDish[] = JSON.parse(fs.readFileSync(dishesPath, 'utf8'));

    // Insert in chunks to keep transaction size comfortable on both SQLite and remote libSQL
    const chunkSize = 250;
    for (let i = 0; i < dishes.length; i += chunkSize) {
      const slice = dishes.slice(i, i + chunkSize);
      const batch = slice.map((d) => ({
        sql: `INSERT OR IGNORE INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          d.id,
          d.restaurant_id,
          d.name,
          d.veg_type,
          d.jain_friendly ? 1 : 0,
          d.spice_level,
          JSON.stringify(d.allergens ?? []),
          d.price,
          d.prep_minutes,
          d.rating,
        ],
      }));
      await db.batch(batch, 'write');
    }
    console.log(`[db] Seeded ${dishes.length} dishes`);
  }
}

async function seedDemoUsersIfMissing(db: Client): Promise<void> {
  const demos = [
    {
      id: 'usr_demo_veg',
      email: 'demo@twiggy.dev',
      password: 'Password123!',
      name: 'Aarav (Demo)',
      city: 'Bengaluru',
      diet: 'veg',
      allergens: ['peanut'],
      budget: 500,
    },
    {
      id: 'usr_demo_jain',
      email: 'jain@twiggy.dev',
      password: 'Password123!',
      name: 'Diya (Jain Demo)',
      city: 'Mumbai',
      diet: 'jain',
      allergens: ['gluten'],
      budget: 600,
    },
    {
      id: 'usr_demo_nonveg',
      email: 'foodie@twiggy.dev',
      password: 'Password123!',
      name: 'Rohan (Non-Veg Demo)',
      city: 'Hyderabad',
      diet: 'nonveg',
      allergens: ['shellfish'],
      budget: 700,
    },
  ];

  const now = new Date().toISOString();
  for (const d of demos) {
    const existing = await db.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: [d.email] });
    if (existing.rows.length > 0) continue;

    const coords = getCityCoords(d.city);
    await db.execute({
      sql: `INSERT INTO users (id, email, password_hash, name, city, address, lat, lng, diet, allergens, budget, is_eval, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      args: [
        d.id,
        d.email,
        hashPassword(d.password),
        d.name,
        d.city,
        coords.defaultAddress,
        coords.lat,
        coords.lng,
        d.diet,
        JSON.stringify(d.allergens),
        d.budget,
        now,
      ],
    });
  }

  // Seed one historical delivered order for demo@twiggy.dev so G2 ("your usual?") works immediately!
  const histCheck = await db.execute({
    sql: 'SELECT COUNT(*) as cnt FROM orders WHERE user_id = ?',
    args: ['usr_demo_veg'],
  });
  if (Number(histCheck.rows[0]?.cnt ?? 0) === 0) {
    const pastTime = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const timeline = [
      { status: 'PLACED', timestamp: pastTime, note: 'Order placed with Chaat Hub 1' },
      { status: 'ACCEPTED', timestamp: pastTime, note: 'Restaurant accepted your order' },
      { status: 'PREPARING', timestamp: pastTime, note: 'Kitchen started preparing your order' },
      { status: 'OUT_FOR_DELIVERY', timestamp: pastTime, note: 'Delivery partner picked up your order' },
      { status: 'DELIVERED', timestamp: pastTime, note: 'Delivered safely to MG Road, Indiranagar' },
    ];
    await db.execute({
      sql: `INSERT INTO orders (id, user_id, restaurant_id, restaurant_name, confirmation_id, status, items_json, subtotal, delivery_fee, taxes, total, delivery_address, eta_minutes, timeline_json, last_status_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, NULL, 'DELIVERED', ?, 286, 35, 14, 335, ?, 24, ?, ?, ?, ?)`,
      args: [
        'ord_demo_usual1',
        'usr_demo_veg',
        'R001',
        'Chaat Hub 1',
        JSON.stringify([
          {
            dish_id: 'D0007',
            dish_name: 'Medu Vada',
            quantity: 1,
            unit_price: 286,
            line_total: 286,
            veg_type: 'veg',
            allergens: [],
          },
        ]),
        'MG Road, Indiranagar, Bengaluru',
        JSON.stringify(timeline),
        Date.now(),
        pastTime,
        pastTime,
      ],
    });
  }
}
