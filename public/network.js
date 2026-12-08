/* Loaded before the game's inline script. No secrets belong in this file. */
(() => {
  let cached = null, pending = null, scriptPromise = null;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const timer = setTimeout(() => reject(new Error('Vérification inaccessible. Vérifie ta connexion.')), 20000);
      window.wdbTurnstileLoaded = () => { clearTimeout(timer); resolve(); };
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=wdbTurnstileLoaded';
      s.async = true;
      s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('Vérification inaccessible.')); };
      document.head.appendChild(s);
    }).catch(e => { scriptPromise = null; throw e; });
    return scriptPromise;
  }
  async function getCredentials() {
    const configResponse = await fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!configResponse.ok) throw new Error('Configuration réseau indisponible.');
    const config = await configResponse.json();
    if (!config.sitekey) throw new Error('Le multijoueur attend la configuration Cloudflare.');
    await loadTurnstile();
    const token = await new Promise((resolve, reject) => {
      const dialog = document.createElement('dialog');
      dialog.style.cssText = 'background:#25170e;color:#ffe4ae;border:2px solid #d5a545;border-radius:12px;padding:24px;max-width:95vw;z-index:2147483647';
      dialog.innerHTML = '<p>Connexion au multijoueur…</p><div class="wdb-check"></div><button type="button">Annuler</button>';
      document.body.appendChild(dialog);
      dialog.showModal();
      let widget, finished = false;
      const finish = (error, value) => {
        if (finished) return;
        finished = true; clearTimeout(timer);
        if (widget !== undefined) window.turnstile.remove(widget);
        dialog.remove();
        error ? reject(error) : resolve(value);
      };
      const timer = setTimeout(() => finish(new Error('Vérification expirée. Réessaie.')), 180000);
      dialog.querySelector('button').onclick = () => finish(new Error('Connexion annulée.'));
      dialog.addEventListener('cancel', e => { e.preventDefault(); finish(new Error('Connexion annulée.')); });
      try {
        widget = window.turnstile.render(dialog.querySelector('.wdb-check'), {
          sitekey: config.sitekey, theme: 'dark', action: 'multiplayer',
          callback: value => finish(null, value),
          'error-callback': () => { finish(new Error('Vérification impossible. Réessaie.')); return true; },
          'expired-callback': () => finish(new Error('Vérification expirée. Réessaie.'))
        });
      } catch { finish(new Error('Vérification impossible. Réessaie.')); }
    });
    const response = await fetch('/api/turn', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }), cache: 'no-store', signal: AbortSignal.timeout(30000)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Connexion réseau impossible.');
    if (!Array.isArray(data.iceServers) || !Number.isFinite(data.expiresAt)) throw new Error('Réponse réseau invalide.');
    cached = data;
    return data.iceServers;
  }
  window.CloudflareNetwork = {
    async iceServers() {
      // Fetch fresh credentials before a new game if fewer than 3 hours remain.
      if (cached && cached.expiresAt > Date.now() + 3 * 3600000) return cached.iceServers;
      if (!pending) pending = getCredentials().finally(() => { pending = null; });
      return pending;
    }
  };
})();
