import { Router, type Request, type Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { getUserByBearerToken } from '../services/commerce.js';
import { createTwiggyMcpServer } from './server.js';

export const mcpRouter = Router();

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Remote Streamable HTTP MCP endpoint at /mcp.
 * Stateless per-request transport:
 *  - Every request MUST carry a valid per-user Bearer token.
 *  - Each request spawns an isolated McpServer bound strictly to that user.
 *  - Compatible with Claude Desktop, Cursor, MCP Inspector, and automated SDK clients.
 */
mcpRouter.post('/', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="twiggy-mcp"');
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: missing Authorization: Bearer <token> header. Get a token via POST /api/eval/token or /api/auth/login.',
      },
      id: null,
    });
    return;
  }

  const user = await getUserByBearerToken(token);
  if (!user) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="twiggy-mcp", error="invalid_token"');
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: invalid or expired bearer token.',
      },
      id: null,
    });
    return;
  }

  const server = createTwiggyMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[mcp] request error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error' },
        id: null,
      });
    }
  }
});

// Stateless Streamable HTTP does not keep persistent GET SSE or DELETE session streams
mcpRouter.get('/', (_req: Request, res: Response) => {
  res.setHeader('Allow', 'POST');
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. Use POST /mcp with Streamable HTTP and Authorization: Bearer <token>.' },
    id: null,
  });
});

mcpRouter.delete('/', (_req: Request, res: Response) => {
  res.setHeader('Allow', 'POST');
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Stateless MCP endpoint; sessions are not persisted server-side.' },
    id: null,
  });
});
