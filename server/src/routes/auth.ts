import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import {
  createEvalUser,
  loginUser,
  registerUser,
  revokeToken,
  updateUserProfile,
} from '../services/commerce.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const evalTokenSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  budget: z.number().positive().optional(),
  name: z.string().optional(),
  address: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(80),
  city: z.string().optional(),
  address: z.string().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const profilePatchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  city: z.string().optional(),
  address: z.string().max(300).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().max(100000).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

/**
 * REQUIRED CONTRACT:
 * POST /api/eval/token
 * Creates a fresh user with the supplied profile and returns { "token": "..." }
 * usable as the MCP Bearer token on /mcp and REST endpoints.
 */
authRouter.post('/eval/token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = evalTokenSchema.parse(req.body ?? {});
    const { user, token } = await createEvalUser(parsed);
    res.status(201).json({
      token,
      user_id: user.id,
      profile: {
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
        address: user.address,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.parse(req.body ?? {});
    const result = await registerUser(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.parse(req.body ?? {});
    const result = await loginUser(parsed.email, parsed.password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/logout', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.bearerToken) await revokeToken(req.bearerToken);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/auth/me', requireAuth(), (req: Request, res: Response) => {
  res.json({ user: req.user, token: req.bearerToken });
});

authRouter.get('/profile', requireAuth(), (req: Request, res: Response) => {
  res.json({ user: req.user });
});

async function handleProfileUpdate(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = profilePatchSchema.parse(req.body ?? {});
    const updated = await updateUserProfile(req.user!.id, parsed);
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
}

authRouter.patch('/auth/profile', requireAuth(), handleProfileUpdate);
authRouter.put('/auth/profile', requireAuth(), handleProfileUpdate);
authRouter.patch('/profile', requireAuth(), handleProfileUpdate);
authRouter.put('/profile', requireAuth(), handleProfileUpdate);
