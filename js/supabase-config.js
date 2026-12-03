/* ═══════════════════════════════════════════════════════════════════════
   SOBRAL, LUGAR DE MEMÓRIA — Configuração e Cliente Leve do Supabase
   · Usa exclusivamente a chave PUBLISHABLE (pública e segura para GitHub Pages)
   · A chave secret NUNCA deve ser colocada aqui no frontend
   · Substitua SUPABASE_URL pela "Project URL" do seu Supabase
     (Dashboard -> Project Settings -> Data API / API Keys -> Project URL)
   ═══════════════════════════════════════════════════════════════════════ */

(function (global) {
  'use strict';

  const CONFIG = {
    SUPABASE_URL: 'https://lglmiuixyixdieehxgiq.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_oBz8SxiWxF7TXnb78Bf-FQ_b8sP6vvl',
    WHATSAPP_NUMBER: '5588999330404'
  };

  const PLACES_CATALOG = [
    { slug: 'praca-do-patrocinio',     name: 'Praça do Patrocínio',                                       shortName: 'Praça do Patrocínio', category: 'principal', path: 'lugares/praca-do-patrocinio/index.html' },
    { slug: 'praca-quirino-rodrigues', name: 'Praça do Abrigo (Praça Quirino Rodrigues)',                 shortName: 'Praça do Abrigo',     category: 'principal', path: 'lugares/praca-quirino-rodrigues/index.html' },
    { slug: 'boulevard-do-arco',       name: 'Boulevard do Arco',                                         shortName: 'Boulevard do Arco',   category: 'principal', path: 'lugares/boulevard-do-arco/index.html' },
    { slug: 'coluna-da-hora',          name: 'Praça da Coluna da Hora, Beco do Cotovelo & Colégio Santana', shortName: 'Coluna da Hora & Beco', category: 'principal', path: 'lugares/coluna-da-hora/index.html' },
    { slug: 'rio-acarau',              name: 'Rio Acaraú & As Prainhas',                                  shortName: 'Rio Acaraú',          category: 'principal', path: 'lugares/rio-acarau/index.html' },
    { slug: 'cine-alvorada',           name: 'Cine Alvorada & Cine Rangel',                               shortName: 'Cinemas de rua',      category: 'principal', path: 'lugares/cine-alvorada/index.html' },
    { slug: 'praca-da-se',             name: 'Praça da Sé & Centro Histórico',                            shortName: 'Praça da Sé',         category: 'principal', path: 'lugares/praca-da-se/index.html' },
    { slug: 'teatro-sao-joao',         name: 'Teatro São João',                                           shortName: 'Teatro São João',     category: 'em-breve',  path: null },
    { slug: 'estacao-ferroviaria',     name: 'Estação Ferroviária',                                       shortName: 'Estação Ferroviária', category: 'em-breve',  path: null },
    { slug: 'igreja-do-rosario',       name: 'Igreja do Rosário',                                         shortName: 'Igreja do Rosário',   category: 'em-breve',  path: null },
    { slug: 'museu-dom-jose',          name: 'Museu Dom José',                                            shortName: 'Museu Dom José',      category: 'em-breve',  path: null },
    { slug: 'museu-do-eclipse',        name: 'Museu do Eclipse',                                          shortName: 'Museu do Eclipse',    category: 'em-breve',  path: null },
    { slug: 'santa-casa',              name: 'Santa Casa de Misericórdia',                                shortName: 'Santa Casa',          category: 'em-breve',  path: null },
    { slug: 'estadio-do-junco',        name: 'Estádio do Junco',                                          shortName: 'Estádio do Junco',    category: 'em-breve',  path: null },
    { slug: 'camara-municipal',        name: 'Palácio João Barbosa (Câmara Municipal)',                   shortName: 'Câmara Municipal',    category: 'em-breve',  path: null },
    { slug: 'sobral-geral',            name: 'Sobral (Lembrança geral)',                                  shortName: 'Sobral em geral',     category: 'geral',     path: 'index.html' }
  ];

  const PLACE_MAP = Object.fromEntries(PLACES_CATALOG.map((p) => [p.slug, p]));

  function getBaseUrl() {
    let url = (CONFIG.SUPABASE_URL || '').trim();
    if (!url) {
      try {
        url = (localStorage.getItem('sobral-supabase-url-override') || '').trim();
      } catch (_) {}
    }
    return url.replace(/\/+$/, '');
  }

  function isConfigured() {
    const url = getBaseUrl();
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && Boolean(CONFIG.SUPABASE_PUBLISHABLE_KEY);
  }

  function getVisitorId() {
    const key = 'sobral-visitor-id';
    try {
      let id = localStorage.getItem(key);
      if (!id || id.length < 12) {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') {
          id = global.crypto.randomUUID();
        } else {
          id = 'v-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
        }
        localStorage.setItem(key, id);
      }
      return id;
    } catch (_) {
      return 'v-session-' + Date.now().toString(36);
    }
  }

  function buildHeaders(extra) {
    return Object.assign(
      {
        apikey: CONFIG.SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      extra || {}
    );
  }

  async function parseResponse(res) {
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = text;
      }
    }
    if (!res.ok) {
      const msg =
        (data && typeof data === 'object' && (data.message || data.error_description || data.hint || data.details)) ||
        `Erro HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  async function rpc(fnName, params) {
    const base = getBaseUrl();
    if (!base) {
      throw new Error('URL do Supabase ainda não configurada em js/supabase-config.js.');
    }
    const res = await fetch(`${base}/rest/v1/rpc/${encodeURIComponent(fnName)}`, {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify(params || {})
    });
    return parseResponse(res);
  }

  async function select(table, queryString) {
    const base = getBaseUrl();
    if (!base) {
      throw new Error('URL do Supabase ainda não configurada em js/supabase-config.js.');
    }
    const qs = queryString ? `?${queryString}` : '';
    const res = await fetch(`${base}/rest/v1/${encodeURIComponent(table)}${qs}`, {
      method: 'GET',
      headers: buildHeaders()
    });
    return parseResponse(res);
  }

  function resolvePlaceUrl(slug, basePrefix) {
    const item = PLACE_MAP[slug];
    if (!item || !item.path) return null;
    return `${basePrefix || ''}${item.path}`;
  }

  global.SobralDB = {
    config: CONFIG,
    places: PLACES_CATALOG,
    placeMap: PLACE_MAP,
    getBaseUrl,
    isConfigured,
    getVisitorId,
    rpc,
    select,
    resolvePlaceUrl
  };
})(window);
