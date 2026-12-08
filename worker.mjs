const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/config') {
      return json({ sitekey: env.TURNSTILE_SITE_KEY || '' });
    }
    if (url.pathname !== '/api/turn') {
      if (url.pathname.startsWith('/api/')) return json({ error: 'Route inconnue.' }, 404);
      return env.ASSETS.fetch(request);
    }
    if (request.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);
    if (request.headers.get('Origin') !== url.origin) return json({ error: 'Origine refusée.' }, 403);
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN || !env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) {
      return json({ error: 'Le multijoueur attend la configuration Cloudflare.' }, 503);
    }
    try {
      const reader = request.body?.getReader();
      if (!reader) return json({ error: 'Requête vide.' }, 400);
      let raw = '', size = 0;
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); return json({ error: 'Requête trop grande.' }, 413); }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
      let body;
      try { body = JSON.parse(raw); } catch { return json({ error: 'Requête invalide.' }, 400); }
      if (typeof body?.token !== 'string' || !body.token || body.token.length > 2048) {
        return json({ error: 'Vérification manquante.' }, 400);
      }
      const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: body.token,
          remoteip: request.headers.get('CF-Connecting-IP') || undefined }),
        signal: AbortSignal.timeout(10000)
      });
      if (!verification.ok) return json({ error: 'Vérification indisponible. Réessaie.' }, 502);
      const verified = await verification.json();
      if (!verified.success || verified.hostname !== url.hostname || verified.action !== 'multiplayer') {
        return json({ error: 'Vérification refusée. Réessaie.' }, 403);
      }
      const ttl = 14400;
      const issuedAt = Date.now();
      const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl }), signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return json({ error: 'Relais TURN indisponible. Vérifie sa configuration.' }, 502);
      const data = await response.json();
      if (!Array.isArray(data.iceServers) || !data.iceServers.some(s => {
        const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
        return s.username && s.credential && urls.some(u => typeof u === 'string' && /^turns?:/.test(u));
      })) return json({ error: 'Réponse TURN invalide.' }, 502);
      return json({ iceServers: data.iceServers, expiresAt: issuedAt + ttl * 1000 });
    } catch {
      return json({ error: 'Service réseau indisponible. Réessaie.' }, 502);
    }
  }
};
