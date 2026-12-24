declare const process: { env: Record<string, string | undefined> };

interface VercelRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  setHeader(name: string, value: string | number | readonly string[]): void;
  send(body: string | Uint8Array): void;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  const supabaseUrl = process.env.SUPABASE_URL;
  if (!supabaseUrl) {
    res.status(503).send(JSON.stringify({ error: 'O backend ainda não foi configurado.' }));
    return;
  }

  const pathValue = req.query.path;
  const path = Array.isArray(pathValue) ? pathValue.join('/') : (pathValue ?? '');
  const query = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const baseUrl = supabaseUrl.endsWith('/') ? supabaseUrl.slice(0, -1) : supabaseUrl;
  const upstreamUrl = `${baseUrl}/functions/v1/mesa-api/${path}${query}`;
  const headers = new Headers();

  for (const key of ['content-type', 'cookie', 'x-share-token', 'x-forwarded-for', 'origin']) {
    const value = req.headers[key];
    if (typeof value === 'string') headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(','));
  }
  headers.set('content-type', 'application/json');

  let payload: BodyInit | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (typeof req.body === 'string') payload = req.body;
    else if (req.body !== undefined) payload = JSON.stringify(req.body);
  }

  try {
    const upstream = await fetch(upstreamUrl, { method: req.method ?? 'GET', headers, body: payload });
    const contentType = upstream.headers.get('content-type');
    const setCookie = upstream.headers.get('set-cookie');
    if (contentType) res.setHeader('content-type', contentType);
    if (setCookie) res.setHeader('set-cookie', setCookie);
    res.setHeader('cache-control', 'no-store');
    res.status(upstream.status).send(new Uint8Array(await upstream.arrayBuffer()));
  } catch {
    res.status(502).send(JSON.stringify({ error: 'Não foi possível acessar o serviço da mesa.' }));
  }
}
