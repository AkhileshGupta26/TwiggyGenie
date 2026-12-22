import type { Request, Response, NextFunction } from 'express';
import { getUserByBearerToken } from '../services/commerce.js';
import type { UserProfile } from '../types.js';

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
      bearerToken?: string;
    }
  }
}

export function extractToken(req: Request, allowQueryToken = false): string | null {
  const header = req.headers.authorization;
  if (header) {
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }
  if (allowQueryToken && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

export function requireAuth(allowQueryToken = false) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractToken(req, allowQueryToken);
      if (!token) {
        res.status(401).json({ error: true, code: 'UNAUTHORIZED', message: 'Missing Authorization: Bearer <token> header.' });
        return;
      }
      const user = await getUserByBearerToken(token);
      if (!user) {
        res.status(401).json({ error: true, code: 'UNAUTHORIZED', message: 'Invalid or expired bearer token.' });
        return;
      }
      req.user = user;
      req.bearerToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };
}
