// Gera um par de chaves VAPID (Web Push) e um segredo para o disparo do banco.
//   node scripts/generate-vapid-keys.mjs
// Não grava nada: mostra os valores para você colar onde indicado (ver DEVELOPMENT.md).
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });

const b64url = (buffer) => Buffer.from(buffer).toString('base64url');
const fromB64url = (value) => Buffer.from(value, 'base64url');

// Chave pública no formato do Web Push: ponto não comprimido (0x04 || x || y).
const vapidPublic = b64url(Buffer.concat([Buffer.from([4]), fromB64url(pub.x), fromB64url(pub.y)]));
const vapidPrivate = priv.d;
const dispatchSecret = randomBytes(32).toString('base64url');

console.log(`# App (.env.local e Vercel)
VITE_VAPID_PUBLIC_KEY=${vapidPublic}

# Edge Function send-push (supabase/functions/.env no local; "supabase secrets set" em produção)
VAPID_PUBLIC_KEY=${vapidPublic}
VAPID_PRIVATE_KEY=${vapidPrivate}
VAPID_SUBJECT=https://planner.d9digital.com
PUSH_DISPATCH_SECRET=${dispatchSecret}

# Vault do banco (mesmo segredo acima)
push_dispatch_secret=${dispatchSecret}`);
