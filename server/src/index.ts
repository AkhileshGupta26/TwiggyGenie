import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { config, PROJECT_ROOT } from './config.js';
import { initDb } from './db.js';
import { mcpRouter } from './mcp/router.js';
import { authRouter } from './routes/auth.js';
import { commerceRouter } from './routes/commerce.js';
import { chatRouter } from './routes/chat.js';
import { groupRouter } from './routes/group.js';
import { startOrderSimulator } from './services/orderSimulator.js';
import { CommerceError } from './types.js';

export function createApp() {
  const app = express();

  // Lightweight security headers (no extra dependency needed)
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    next();
  });

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (config.corsOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
          return cb(null, true);
        }
        // Allow MCP clients & public live origin
        if (origin === config.publicBaseUrl) return cb(null, true);
        return cb(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'twiggy-genie',
      mcp_endpoint: '/mcp',
      llm_provider: config.llm.provider || 'offline-rules',
      llm_model: config.llm.model || 'deterministic-v1',
      timestamp: new Date().toISOString(),
    });
  });

  // Remote Streamable HTTP MCP Server
  app.use('/mcp', mcpRouter);

  // REST Commerce, Auth, Chat & Group Order APIs
  app.use('/api', authRouter);
  app.use('/api', commerceRouter);
  app.use('/api', chatRouter);
  app.use('/api', groupRouter);

  // Serve built React frontend in single-service production deploys
  const clientDist = path.join(PROJECT_ROOT, 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/mcp')) {
        return next();
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Unified JSON error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof CommerceError) {
      res.status(err.status).json({
        error: true,
        code: err.code,
        message: err.message,
        details: err.details ?? {},
      });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({
        error: true,
        code: 'VALIDATION_ERROR',
        message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
      });
      return;
    }
    console.error('[server] unhandled error:', err);
    res.status(500).json({
      error: true,
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Internal server error',
    });
  });

  return app;
}

async function main() {
  await initDb();
  startOrderSimulator();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`🍛 Twiggy Genie server listening on http://localhost:${config.port}`);
    console.log(`🔌 MCP Streamable HTTP endpoint: http://localhost:${config.port}/mcp`);
    console.log(
      `🤖 Agent mode: ${config.llm.provider ? `${config.llm.provider} (${config.llm.model})` : 'offline rule-based fallback (set GEMINI_API_KEY/GROQ_API_KEY/OPENAI_API_KEY for full LLM)'}`
    );
  });
}

// Only auto-start when executed directly (not imported by tests)
const isDirectRun = process.argv[1]?.includes('index.');
if (isDirectRun) {
  main().catch((err) => {
    console.error('Fatal startup error:', err);
    process.exit(1);
  });
}
