import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env when running from server/ or dist/
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const CITY_COORDS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultAddress: 'MG Road, Indiranagar, Bengaluru' },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultAddress: 'Bandra West, Mumbai' },
  Delhi: { lat: 28.6139, lng: 77.209, defaultAddress: 'Connaught Place, New Delhi' },
  Hyderabad: { lat: 17.385, lng: 78.4867, defaultAddress: 'Banjara Hills, Hyderabad' },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: 'Koregaon Park, Pune' },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultAddress: 'T. Nagar, Chennai' },
};

export type LlmProvider = 'gemini' | 'openai' | 'groq' | 'openrouter';

function detectProvider(): LlmProvider | null {
  const explicit = (process.env.LLM_PROVIDER || '').toLowerCase().trim();
  if (explicit === 'gemini' || explicit === 'openai' || explicit === 'groq' || explicit === 'openrouter') {
    return explicit;
  }
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.GROQ_API_KEY) return 'groq';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  return null;
}

function defaultModelFor(provider: LlmProvider | null): string {
  if (process.env.LLM_MODEL) return process.env.LLM_MODEL;
  switch (provider) {
    case 'gemini':
      return 'gemini-3.5-flash-lite';
    case 'groq':
      return 'llama-3.3-70b-versatile';
    case 'openai':
      return 'gpt-4o-mini';
    case 'openrouter':
      return 'google/gemini-2.5-flash';
    default:
      return '';
  }
}

const provider = detectProvider();

// Resolve project root reliably from both src/ and dist/
export const PROJECT_ROOT = path.resolve(__dirname, '../..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');

export const config = {
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/+$/, ''),
  databaseUrl: process.env.DATABASE_URL || `file:${path.join(DATA_DIR, 'twiggy.db').replace(/\\/g, '/')}`,
  tursoAuthToken: process.env.TURSO_AUTH_TOKEN || undefined,
  tokenSecret: process.env.TOKEN_SECRET || 'dev-twiggy-genie-secret-change-in-production',
  confirmationTtlMs: Number(process.env.CONFIRMATION_TTL_MINUTES || 10) * 60 * 1000,
  highValueThresholdInr: 2000,
  orderSimIntervalMs: Number(process.env.ORDER_SIM_INTERVAL_MS || 12000),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3001')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  llm: {
    provider,
    model: defaultModelFor(provider),
    geminiKey: process.env.GEMINI_API_KEY || '',
    openaiKey: process.env.OPENAI_API_KEY || '',
    groqKey: process.env.GROQ_API_KEY || '',
    openrouterKey: process.env.OPENROUTER_API_KEY || '',
  },
};

export function normalizeCity(city?: string | null): string {
  if (!city) return 'Bengaluru';
  const trimmed = city.trim().toLowerCase();
  const aliases: Record<string, string> = {
    bangalore: 'Bengaluru',
    bengaluru: 'Bengaluru',
    blr: 'Bengaluru',
    mumbai: 'Mumbai',
    bombay: 'Mumbai',
    delhi: 'Delhi',
    'new delhi': 'Delhi',
    ncr: 'Delhi',
    hyderabad: 'Hyderabad',
    hyd: 'Hyderabad',
    pune: 'Pune',
    chennai: 'Chennai',
    madras: 'Chennai',
  };
  return aliases[trimmed] || Object.keys(CITY_COORDS).find((c) => c.toLowerCase() === trimmed) || city.trim();
}

export function getCityCoords(city?: string | null): { lat: number; lng: number; defaultAddress: string } {
  const normalized = normalizeCity(city);
  return CITY_COORDS[normalized] || CITY_COORDS.Bengaluru;
}
