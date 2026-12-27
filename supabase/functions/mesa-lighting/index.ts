import { withSupabase } from 'npm:@supabase/server@1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
function defaultProjectKey(keysVariable: string, legacyVariable: string): string {
  const raw = Deno.env.get(keysVariable);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.default === 'string') return parsed.default;
    } catch { /* Compatibility with the legacy key during migration. */ }
  }
  return Deno.env.get(legacyVariable) ?? '';
}
const SERVICE_KEY = defaultProjectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
let admin: any;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function fail(message: string, status = 400, code?: string): Response {
  return json({ error: message, ...(code ? { code } : {}) }, status);
}
function readCookie(request: Request, name: string): string {
  for (const item of (request.headers.get('cookie') ?? '').split(';')) {
    const index = item.indexOf('=');
    if (index >= 0 && item.slice(0, index).trim() === name) {
      try { return decodeURIComponent(item.slice(index + 1).trim()); } catch { return ''; }
    }
  }
  return '';
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function groupSession(request: Request): Promise<boolean> {
  const raw = readCookie(request, 'mesa_access');
  if (!raw) return false;
  const { data, error } = await admin.from('group_sessions').select('expires_at').eq('token_hash', await sha256(raw)).maybeSingle();
  return !error && Boolean(data && new Date(data.expires_at).getTime() > Date.now());
}
async function shareSession(token: string): Promise<{ id: string } | null> {
  if (token.length < 32 || token.length > 100) return null;
  const { data, error } = await admin.from('sessions').select('id').eq('share_token_hash', await sha256(token)).maybeSingle();
  if (error) throw error;
  return data;
}
async function broadcast(topic: string, revision: number): Promise<void> {
  const endpoint = SUPABASE_URL.replace(/\/$/, '') + '/realtime/v1/api/broadcast/' +
    encodeURIComponent('mesa:' + topic) + '/events/state.changed';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision }),
    });
    if (!response.ok) console.error('Lighting realtime broadcast rejected:', response.status, await response.text());
  } catch (error) {
    console.error('Lighting realtime broadcast unavailable:', error);
  }
}
async function route(request: Request): Promise<Response> {
  if (request.method !== 'PATCH' && request.method !== 'GET') return fail('Método não permitido.', 405);
  const mapId = new URL(request.url).pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(mapId)) return fail('Mapa não encontrado.', 404);
  const { data: map, error: mapError } = await admin.from('maps')
    .select('id,session_id,realtime_topic,lighting_color,lighting_intensity')
    .eq('id', mapId).maybeSingle();
  if (mapError) throw mapError;
  if (!map) return fail('Mapa não encontrado.', 404);
  let authorized = await groupSession(request);
  if (!authorized) {
    const session = await shareSession(request.headers.get('x-share-token') ?? '');
    authorized = Boolean(session && session.id === map.session_id);
  }
  if (!authorized) return fail('Você não tem acesso a esta mesa.', 403, 'forbidden');
  if (request.method === 'GET') {
    return json({ lightingColor: map.lighting_color ?? '#ffffff', lightingIntensity: Number(map.lighting_intensity ?? 0) });
  }

  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return fail('Corpo da solicitação inválido.'); }
  const color = typeof input.lightingColor === 'string' ? input.lightingColor.trim() : '';
  const intensity = typeof input.lightingIntensity === 'number' ? input.lightingIntensity : Number(input.lightingIntensity);
  if (!/^#[0-9a-f]{6}$/i.test(color) || !Number.isInteger(intensity) || intensity < 0 || intensity > 100) return fail('Confira a cor HEX e a intensidade da iluminação.');

  const { data: updated, error: updateError } = await admin.from('maps')
    .update({ lighting_color: color.toLowerCase(), lighting_intensity: intensity })
    .eq('id', mapId).select('id').maybeSingle();
  if (updateError) throw updateError;
  if (!updated) return fail('Mapa não encontrado.', 404);
  const { data: state, error: stateError } = await admin.from('maps').select('revision,realtime_topic').eq('id', mapId).single();
  if (stateError) throw stateError;
  await broadcast(state.realtime_topic, Number(state.revision));
  return json({ ok: true, revision: Number(state.revision) });
}

Deno.serve(withSupabase({ auth: 'none' }, async (request, context) => {
  admin = context.supabaseAdmin;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  try { return await route(request); }
  catch (error) {
    console.error('mesa-lighting:', error);
    return fail('Não foi possível salvar a iluminação. Tente novamente.', 500, 'internal_error');
  }
}));
