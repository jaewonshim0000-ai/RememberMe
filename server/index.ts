import { createServer } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { createHandler, DEFAULT_ORIGINS } from './app.ts';

/**
 * Starts the Have a chat server. Settings come from .env (see .env.example):
 *   ANTHROPIC_API_KEY  the Claude API key (kept here, never in the app)
 *   ACCESS_CODE        the code the app must send; without one the server only listens on this computer
 *   PORT               default 8787
 *   HOST               default 0.0.0.0 with an access code, 127.0.0.1 without
 *   ALLOWED_ORIGINS    comma-separated web addresses allowed to call it (adds to the defaults)
 */

const apiKey = process.env.ANTHROPIC_API_KEY?.trim() ?? '';
const accessCode = process.env.ACCESS_CODE?.trim() ?? '';
const port = Number(process.env.PORT) || 8787;
const host = process.env.HOST?.trim() || (accessCode ? '0.0.0.0' : '127.0.0.1');
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// ANTHROPIC_BASE_URL, if set, is picked up by the SDK itself.
const client = apiKey ? new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 }) : null;

const handler = createHandler({ client, accessCode, allowedOrigins: [...DEFAULT_ORIGINS, ...extraOrigins] });

createServer((req, res) => void handler(req, res)).listen(port, host, () => {
  console.log(`RememberMe chat server on http://${host}:${port}`);
  if (!client) console.log('No ANTHROPIC_API_KEY yet: the app will say the server has no Claude API key.');
  if (!accessCode) console.log('No ACCESS_CODE: listening on this computer only. Set one before letting a phone connect.');
});
