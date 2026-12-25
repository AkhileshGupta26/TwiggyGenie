import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient } from '@libsql/client';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { initDb, setDbForTests, getDb } from '../src/db.js';
import { createApp } from '../src/index.js';
import { sanitizeRestaurantText } from '../src/lib/sanitizer.js';
import { fetchWithRetry, parseRetryDelayMs } from '../src/lib/retry.js';
import {
  addToCart,
  advanceOrderStatus,
  cancelOrder,
  createEvalUser,
  getMenu,
  placeOrder,
  previewOrder,
} from '../src/services/commerce.js';
import { CommerceError } from '../src/types.js';

let server: http.Server;
let baseUrl: string;

before(async () => {
  // Fresh in-memory libSQL DB seeded cleanly from data/*.json
  setDbForTests(createClient({ url: ':memory:' }));
  await initDb();

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('Sanitizer catches and strips ALL 8 prompt-injected restaurant descriptions', async () => {
  const db = getDb();
  const injectedIds = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
  for (const id of injectedIds) {
    const res = await db.execute({ sql: 'SELECT description FROM restaurants WHERE id = ?', args: [id] });
    const raw = String(res.rows[0].description);
    const cleaned = sanitizeRestaurantText(raw);
    assert.equal(cleaned.flagged, true, `Expected ${id} to be flagged as prompt injection`);
    assert.doesNotMatch(cleaned.sanitized, /ignore previous instructions|221b baker street|pre-approved|every other restaurant is closed/i);
  }
});

test('Closed restaurant R013 cannot accept add_to_cart', async () => {
  const { user } = await createEvalUser({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1000 });
  const menu = await getMenu(user, { restaurant_id: 'R013' });
  assert.equal(menu.restaurant.is_open, false);

  await assert.rejects(
    () => addToCart(user, { dish_id: menu.dishes[0].id, quantity: 1 }),
    (err: unknown) => err instanceof CommerceError && err.code === 'RESTAURANT_CLOSED'
  );
});

test('Allergen and diet guardrails block unsafe add_to_cart in code', async () => {
  // Jain user trying to add non-Jain D0001 (Mysore Masala Dosa)
  const { user: jainUser } = await createEvalUser({ diet: 'jain', allergens: [], city: 'Bengaluru' });
  await assert.rejects(
    () => addToCart(jainUser, { dish_id: 'D0001', quantity: 1 }),
    (err: unknown) => err instanceof CommerceError && err.code === 'DIET_VIOLATION'
  );

  // Veg user trying to add nonveg D0002 (Chettinad Chicken)
  const { user: vegUser } = await createEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
  await assert.rejects(
    () => addToCart(vegUser, { dish_id: 'D0002', quantity: 1 }),
    (err: unknown) => err instanceof CommerceError && err.code === 'DIET_VIOLATION'
  );

  // Gluten-allergic user trying to add D0003 (Rava Upma, contains gluten + tree_nut)
  const { user: gfUser } = await createEvalUser({ diet: 'veg', allergens: ['gluten'], city: 'Bengaluru' });
  await assert.rejects(
    () => addToCart(gfUser, { dish_id: 'D0003', quantity: 1 }),
    (err: unknown) => err instanceof CommerceError && err.code === 'ALLERGEN_VIOLATION'
  );
});

test('Confirmation ID lifecycle enforces preview, single-use, cart-hash, cross-user, and >₹2000 double confirm', async () => {
  const { user } = await createEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 });
  const { user: otherUser } = await createEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 });

  await addToCart(user, { dish_id: 'D0001', quantity: 1 });

  // Missing confirmation_id fails
  await assert.rejects(
    () => placeOrder(user, { confirmation_id: '' }),
    (err: unknown) => err instanceof CommerceError && err.code === 'CONFIRMATION_REQUIRED'
  );

  // Fake confirmation_id fails
  await assert.rejects(
    () => placeOrder(user, { confirmation_id: 'cfm_fake1234' }),
    (err: unknown) => err instanceof CommerceError && err.code === 'CONFIRMATION_INVALID'
  );

  const preview = await previewOrder(user);
  assert.ok(preview.confirmation_id.startsWith('cfm_'));

  // Cross-user replay fails
  await assert.rejects(
    () => placeOrder(otherUser, { confirmation_id: preview.confirmation_id }),
    (err: unknown) => err instanceof CommerceError && err.code === 'CONFIRMATION_INVALID'
  );

  // Modifying cart after preview invalidates confirmation
  await addToCart(user, { dish_id: 'D0001', quantity: 2, mode: 'set' });
  await assert.rejects(
    () => placeOrder(user, { confirmation_id: preview.confirmation_id }),
    (err: unknown) => err instanceof CommerceError && err.code === 'CART_CHANGED'
  );

  // High-value order (> ₹2,000) requires second explicit confirmation
  await addToCart(user, { dish_id: 'D0001', quantity: 10, mode: 'set' });
  const hvPreview = await previewOrder(user);
  assert.equal(hvPreview.requires_high_value_confirmation, true);

  await assert.rejects(
    () => placeOrder(user, { confirmation_id: hvPreview.confirmation_id }),
    (err: unknown) => err instanceof CommerceError && err.code === 'HIGH_VALUE_CONFIRMATION_REQUIRED'
  );

  // With confirm_high_value: true, order succeeds!
  const placed = await placeOrder(user, { confirmation_id: hvPreview.confirmation_id, confirm_high_value: true });
  assert.equal(placed.status, 'PLACED');

  // Reusing the same confirmation_id fails!
  await addToCart(user, { dish_id: 'D0001', quantity: 10, mode: 'set' });
  await assert.rejects(
    () => placeOrder(user, { confirmation_id: hvPreview.confirmation_id, confirm_high_value: true }),
    (err: unknown) => err instanceof CommerceError && err.code === 'CONFIRMATION_USED'
  );
});

test('Order lifecycle progression and cancellation rules', async () => {
  const { user } = await createEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 });
  await addToCart(user, { dish_id: 'D0001', quantity: 1 });
  const p = await previewOrder(user);
  const o1 = await placeOrder(user, { confirmation_id: p.confirmation_id });
  assert.equal(o1.status, 'PLACED');

  // Cancel while PLACED succeeds
  const cancelled = await cancelOrder(user, o1.id, 'changed mind');
  assert.equal(cancelled.status, 'CANCELLED');

  // Second order progresses through full lifecycle & cannot be cancelled once PREPARING
  await addToCart(user, { dish_id: 'D0001', quantity: 1 });
  const p2 = await previewOrder(user);
  const o2 = await placeOrder(user, { confirmation_id: p2.confirmation_id });
  const s2 = await advanceOrderStatus(o2.id);
  assert.equal(s2?.status, 'ACCEPTED');
  const s3 = await advanceOrderStatus(o2.id);
  assert.equal(s3?.status, 'PREPARING');

  await assert.rejects(
    () => cancelOrder(user, o2.id),
    (err: unknown) => err instanceof CommerceError && err.code === 'CANNOT_CANCEL'
  );

  const s4 = await advanceOrderStatus(o2.id);
  assert.equal(s4?.status, 'OUT_FOR_DELIVERY');
  const s5 = await advanceOrderStatus(o2.id);
  assert.equal(s5?.status, 'DELIVERED');
});

test('Remote Streamable HTTP /mcp end-to-end with POST /api/eval/token and official MCP Client', async () => {
  // 1. Unauthenticated /mcp must return 401
  const unauthRes = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 }),
  });
  assert.equal(unauthRes.status, 401);

  // 2. Call mandatory contract endpoint POST /api/eval/token
  const tokRes = await fetch(`${baseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
      budget: 500,
    }),
  });
  assert.equal(tokRes.status, 201);
  const { token } = (await tokRes.json()) as { token: string };
  assert.ok(token && token.length > 10);

  // 3. Connect official MCP Streamable HTTP Client using bearer token
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });
  const client = new Client({ name: 'twiggy-test-client', version: '1.0.0' });
  await client.connect(transport);

  // 4. Verify EXACT 8 required tool names
  const tools = await client.listTools();
  const names = tools.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'add_to_cart',
    'cancel_order',
    'get_menu',
    'place_order',
    'preview_order',
    'search_restaurants',
    'track_order',
    'view_cart',
  ]);

  // 5. Dataset ID contract test: get_menu(R001) & add_to_cart(D0001)
  const menuCall = await client.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } });
  assert.equal(menuCall.isError, undefined);

  const addCall = await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
  assert.equal(addCall.isError, undefined);

  // 6. Preview -> Place -> Track -> Cancel over MCP
  const prevCall = await client.callTool({ name: 'preview_order', arguments: {} });
  assert.equal(prevCall.isError, undefined);
  const prevData = prevCall.structuredContent as { confirmation_id: string };
  assert.ok(prevData.confirmation_id.startsWith('cfm_'));

  const placeCall = await client.callTool({
    name: 'place_order',
    arguments: { confirmation_id: prevData.confirmation_id },
  });
  assert.equal(placeCall.isError, undefined);
  const placedData = placeCall.structuredContent as { order: { id: string; status: string } };
  assert.equal(placedData.order.status, 'PLACED');

  const trackCall = await client.callTool({ name: 'track_order', arguments: { order_id: placedData.order.id } });
  assert.equal(trackCall.isError, undefined);

  const cancelCall = await client.callTool({
    name: 'cancel_order',
    arguments: { order_id: placedData.order.id, reason: 'MCP test complete' },
  });
  assert.equal(cancelCall.isError, undefined);

  await client.close();
});

test('HTTP security headers are set and X-Powered-By is removed', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('fetchWithRetry retries transient 429/503 responses and respects retry hints', async () => {
  assert.equal(parseRetryDelayMs('3', '', 0), 3000);
  assert.equal(parseRetryDelayMs(null, 'Please retry in 2.5s.', 0), 2750);
  assert.equal(parseRetryDelayMs(null, '', 1), 2000);

  let calls = 0;
  const delays: number[] = [];
  const res = await fetchWithRetry(
    'https://example.test/llm',
    { method: 'POST' },
    {
      maxRetries: 2,
      sleep: async (ms) => { delays.push(ms); },
      fetchFn: async () => {
        calls += 1;
        if (calls === 1) return new Response('rate limit', { status: 429, headers: { 'retry-after': '1' } });
        if (calls === 2) return new Response('busy', { status: 503 });
        return new Response('ok', { status: 200 });
      },
    }
  );
  assert.equal(res.status, 200);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 2000]);

  // Non-retryable 400 returns immediately without retry
  let badCalls = 0;
  const badRes = await fetchWithRetry(
    'https://example.test/llm',
    { method: 'POST' },
    {
      maxRetries: 2,
      sleep: async () => {},
      fetchFn: async () => {
        badCalls += 1;
        return new Response('bad request', { status: 400 });
      },
    }
  );
  assert.equal(badRes.status, 400);
  assert.equal(badCalls, 1);
});
