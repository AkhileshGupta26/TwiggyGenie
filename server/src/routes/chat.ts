import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { generateId } from '../lib/auth.js';
import { runGenieAgent, type ChatTurn } from '../services/agent.js';
import { requireAuth } from '../middleware/auth.js';

export const chatRouter = Router();

const chatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  session_id: z.string().min(1).max(100).optional(),
});

async function loadSessionHistory(userId: string, sessionId: string): Promise<Array<{
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_trace: unknown[];
  created_at: string;
}>> {
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT id, role, content, tool_trace_json, created_at
          FROM chat_messages
          WHERE user_id = ? AND session_id = ?
          ORDER BY created_at ASC`,
    args: [userId, sessionId],
  });
  return res.rows.map((row) => {
    let trace: unknown[] = [];
    try {
      if (row.tool_trace_json) trace = JSON.parse(String(row.tool_trace_json));
    } catch {
      trace = [];
    }
    return {
      id: String(row.id),
      role: String(row.role) as 'user' | 'assistant',
      content: String(row.content),
      tool_trace: trace,
      created_at: String(row.created_at),
    };
  });
}

chatRouter.get('/chat/sessions/:sessionId', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const messages = await loadSessionHistory(req.user!.id, String(req.params.sessionId));
    res.json({ session_id: String(req.params.sessionId), messages });
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/chat/sessions/:sessionId', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = getDb();
    await db.execute({
      sql: 'DELETE FROM chat_messages WHERE user_id = ? AND session_id = ?',
      args: [req.user!.id, String(req.params.sessionId)],
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/chat — SSE streaming Genie agent endpoint.
 * Streams: meta -> tool_start -> tool_result -> cart_update -> token -> order_update -> done
 */
chatRouter.post('/chat', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = chatRequestSchema.parse(req.body ?? {});
    const sessionId = parsed.session_id || 'default';
    const user = req.user!;

    const historyRows = await loadSessionHistory(user.id, sessionId);
    const history: ChatTurn[] = historyRows.map((h) => ({ role: h.role, content: h.content }));

    // Save user message immediately
    const db = getDb();
    const userMsgId = generateId('msg');
    await db.execute({
      sql: `INSERT INTO chat_messages (id, user_id, session_id, role, content, tool_trace_json, created_at)
            VALUES (?, ?, ?, 'user', ?, NULL, ?)`,
      args: [userMsgId, user.id, sessionId, parsed.message, new Date().toISOString()],
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (type: string, data: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const result = await runGenieAgent(user, parsed.message, history, (ev) => {
        sendEvent(ev.type, ev.data);
      });

      const assistantMsgId = generateId('msg');
      await db.execute({
        sql: `INSERT INTO chat_messages (id, user_id, session_id, role, content, tool_trace_json, created_at)
              VALUES (?, ?, ?, 'assistant', ?, ?, ?)`,
        args: [
          assistantMsgId,
          user.id,
          sessionId,
          result.reply,
          JSON.stringify(result.toolTrace),
          new Date().toISOString(),
        ],
      });
    } catch (agentErr) {
      const msg = agentErr instanceof Error ? agentErr.message : 'Agent execution error';
      sendEvent('error', { message: msg });
    } finally {
      if (!res.writableEnded) res.end();
    }
  } catch (err) {
    next(err);
  }
});
