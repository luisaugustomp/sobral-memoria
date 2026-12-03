/* ═══════════════════════════════════════════════════════════════════════
   SOBRAL, LUGAR DE MEMÓRIA — Motor de Interações & Comunidade (Supabase)
   · Curtidas reais ("Eu também lembro disso") por história e por memória
   · Mural vivo de memórias por lugar e mural unificado de toda Sobral
   · Conversa entre moradores (respostas encadeadas) + denúncia discreta
   · Comparador Antes & Depois, Lightbox, Letra acessível (A-/A+), Share
   · Fallback automático para modo local caso a URL do Supabase não esteja preenchida
   ═══════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const DB = window.SobralDB;
  const WHATSAPP_NUMBER = (DB && DB.config && DB.config.WHATSAPP_NUMBER) || '5588999330404';
  const PAGE_PREFIX = document.documentElement.getAttribute('data-root-prefix') || '';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced) {
    document.documentElement.classList.add('js-motion');
  }

  // ── Utilitários ──
  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function getInitials(name) {
    const parts = String(name || 'S').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'S';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatRelativeDate(isoStr) {
    if (!isoStr) return 'agora';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'agora mesmo';
    if (diffSec < 3600) {
      const m = Math.floor(diffSec / 60);
      return `há ${m} min`;
    }
    if (diffSec < 86400) {
      const h = Math.floor(diffSec / 3600);
      return `há ${h}h`;
    }
    if (diffSec < 86400 * 7) {
      const days = Math.floor(diffSec / 86400);
      return days === 1 ? 'ontem' : `há ${days} dias`;
    }
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function pluralize(count, singular, plural) {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function getSavedAuthor() {
    try {
      return JSON.parse(localStorage.getItem('sobral-author-profile') || '{}');
    } catch (_) {
      return {};
    }
  }

  function saveAuthor(name, info) {
    try {
      localStorage.setItem('sobral-author-profile', JSON.stringify({ name: name || '', info: info || '' }));
    } catch (_) {}
  }

  // ── Toast de feedback ──
  function showToast(message) {
    let el = document.getElementById('site-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'site-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.classList.remove('is-visible');
    }, 3400);
  }
  window.sobralToast = showToast;

  // ── Reveal fluido na rolagem ──
  const revealNodes = document.querySelectorAll('[data-reveal]');
  if (revealNodes.length > 0 && 'IntersectionObserver' in window && !prefersReduced) {
    const io = new IntersectionObserver(
      (entries) => {
        let batchIndex = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Math.min(batchIndex * 60, 240);
            batchIndex++;
            entry.target.style.transitionDelay = `${delay}ms`;
            entry.target.classList.add('is-shown');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    revealNodes.forEach((el) => io.observe(el));
  } else {
    revealNodes.forEach((el) => el.classList.add('is-shown'));
  }

  // ── Barra de progresso de leitura ──
  const progressBar = document.querySelector('.reading-progress');
  if (progressBar) {
    let ticking = false;
    const updateProgress = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      ticking = false;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          requestAnimationFrame(updateProgress);
          ticking = true;
        }
      },
      { passive: true }
    );
    updateProgress();
  }

  // ── Comparador Interativo ANTES & DEPOIS ──
  document.querySelectorAll('[data-compare]').forEach((stage) => {
    const viewport = stage.querySelector('.compare-viewport');
    const range = stage.querySelector('.compare-range');
    if (!viewport || !range) return;

    const setPos = (val) => {
      const clamped = Math.min(96, Math.max(4, Number(val)));
      viewport.style.setProperty('--compare-pos', `${clamped}%`);
    };

    setPos(range.value || 50);
    range.addEventListener('input', (e) => setPos(e.target.value));
  });

  // ── Menu Mobile ──
  const navToggle = document.querySelector('[data-nav-toggle]');
  const siteNav = document.querySelector('[data-site-nav]');
  if (navToggle && siteNav) {
    navToggle.addEventListener('click', () => {
      const open = siteNav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });
    siteNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        siteNav.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // ── Controle de tamanho do texto (A- / A+ / ciclo) ──
  const SCALE_KEY = 'sobral-story-scale';
  const MIN_SCALE = 0.92;
  const MAX_SCALE = 1.32;
  const STEP = 0.12;

  function getScale() {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-scale')) || 1;
  }

  function applyScale(value) {
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(value.toFixed(2))));
    document.documentElement.style.setProperty('--story-scale', String(clamped));
    try {
      localStorage.setItem(SCALE_KEY, String(clamped));
    } catch (_) {}
    return clamped;
  }

  try {
    const saved = parseFloat(localStorage.getItem(SCALE_KEY));
    if (!Number.isNaN(saved) && saved >= MIN_SCALE && saved <= MAX_SCALE) {
      document.documentElement.style.setProperty('--story-scale', String(saved));
    }
  } catch (_) {}

  document.querySelectorAll('[data-font-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = getScale();
      const action = btn.getAttribute('data-font-action');
      let next = current;
      if (action === 'increase') next = applyScale(current + STEP);
      if (action === 'decrease') next = applyScale(current - STEP);
      if (action === 'cycle') {
        next = current >= 1.24 ? applyScale(1) : applyScale(current + STEP);
      }
      showToast(`Tamanho da letra: ${Math.round(next * 100)}%`);
    });
  });

  // ── Compartilhar página no WhatsApp, nativo e envio opcional de foto antiga ──
  document.querySelectorAll('[data-whatsapp-share]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const placeName = btn.getAttribute('data-place-name') || document.title;
      const url = window.location.href;
      const msg = `Olha que bonito esse relato sobre ${placeName}, aqui em Sobral! Vale demais ler e deixar sua lembrança lá também: ${url}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });

  document.querySelectorAll('[data-whatsapp-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const placeLabel = btn.getAttribute('data-whatsapp-photo') || 'Sobral';
      const msg = `Olá! Tenho uma foto antiga ou áudio sobre *${placeLabel}* para compartilhar com o projeto *Sobral, Lugar de Memória*.`;
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });

  document.querySelectorAll('[data-share-place]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const title = btn.getAttribute('data-share-title') || document.title;
      const text = btn.getAttribute('data-share-text') || 'Olha que história bonita da nossa Sobral!';
      const url = window.location.href;

      if (navigator.share) {
        try {
          await navigator.share({ title, text, url });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      try {
        await navigator.clipboard.writeText(url);
        showToast('Link copiado! Agora é só mandar no Zap.');
      } catch (_) {
        showToast('Copie o link na barra do navegador para compartilhar.');
      }
    });
  });

  // ── Cards "Próximas paradas" clicáveis -> pré-selecionam lugar no mural e filtram conversa ──
  document.querySelectorAll('[data-prefill-place]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      const slug = trigger.getAttribute('data-prefill-place');
      const label = trigger.getAttribute('data-prefill-label') || 'esse lugar';
      const select = document.querySelector('#participar select[name="lugar"]');
      const textarea = document.querySelector('#participar textarea[name="lembranca"]');
      const target = document.getElementById('participar');
      if (target) {
        e.preventDefault();
        if (select && slug) {
          select.value = slug;
          select.dispatchEvent(new Event('change'));
        }
        window.dispatchEvent(new CustomEvent('sobral:filter-place', { detail: { slug } }));
        target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        setTimeout(() => textarea?.focus(), 420);
        showToast(`Conta pra gente sua lembrança sobre ${label}!`);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // MOTOR DE COMUNIDADE (SUPABASE + FALLBACK LOCAL RESILIENTE)
  // ═══════════════════════════════════════════════════════════════════════

  const communityState = {
    online: Boolean(DB && DB.isConfigured()),
    visitorId: DB ? DB.getVisitorId() : 'local-visitor',
    placesBySlug: {},
    likedStories: new Set(),
    likedMemories: new Set(),
    reportedMemories: new Set(),
    settings: {
      require_moderation: 'false',
      allow_new_memories: 'true',
      allow_replies: 'true',
      site_notice: ''
    },
    totals: { story_likes: 0, memories: 0, replies: 0 }
  };

  try {
    const savedReported = JSON.parse(localStorage.getItem('sobral-reported-memories') || '[]');
    savedReported.forEach((id) => communityState.reportedMemories.add(id));
  } catch (_) {}

  // ── Fallback local (usado apenas antes de colar a URL do Supabase) ──
  const LocalStore = {
    getStoryLikes(slug) {
      try {
        const map = JSON.parse(localStorage.getItem('sobral-local-story-likes') || '{}');
        return map[slug] || { liked: false, count: 0 };
      } catch (_) {
        return { liked: false, count: 0 };
      }
    },
    toggleStoryLike(slug) {
      const map = JSON.parse(localStorage.getItem('sobral-local-story-likes') || '{}');
      const cur = map[slug] || { liked: false, count: 0 };
      cur.liked = !cur.liked;
      cur.count = Math.max(0, cur.count + (cur.liked ? 1 : -1));
      map[slug] = cur;
      localStorage.setItem('sobral-local-story-likes', JSON.stringify(map));
      return { liked: cur.liked, likes_count: cur.count };
    },
    getMemories() {
      try {
        return JSON.parse(localStorage.getItem('sobral-local-memories-v2') || '[]');
      } catch (_) {
        return [];
      }
    },
    saveMemories(list) {
      try {
        localStorage.setItem('sobral-local-memories-v2', JSON.stringify(list.slice(0, 120)));
      } catch (_) {}
    }
  };

  // ── Renderização do aviso editorial opcional (controlado no Admin) ──
  function renderSiteNotice(message) {
    const clean = String(message || '').trim();
    if (!clean) return;
    try {
      if (sessionStorage.getItem('sobral-notice-dismissed') === clean) return;
    } catch (_) {}

    const header = document.querySelector('.site-header, .place-topbar');
    if (!header || document.getElementById('site-notice-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'site-notice-bar';
    bar.className = 'site-notice-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Aviso do projeto');
    bar.innerHTML = `
      <div class="wrap site-notice-inner">
        <span><i class="fa-solid fa-bullhorn" aria-hidden="true"></i> ${escapeHtml(clean)}</span>
        <button type="button" class="site-notice-close" aria-label="Fechar aviso"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </div>
    `;
    header.insertAdjacentElement('afterend', bar);
    bar.querySelector('.site-notice-close')?.addEventListener('click', () => {
      bar.remove();
      try {
        sessionStorage.setItem('sobral-notice-dismissed', clean);
      } catch (_) {}
    });
  }

  // ── Atualiza contadores de curtidas e memórias em cards e botões ──
  function renderStoryLikeButton(btn, slug, liked, count) {
    btn.classList.toggle('is-active', Boolean(liked));
    btn.setAttribute('aria-pressed', String(Boolean(liked)));
    const labelSpan = btn.querySelector('[data-empathy-label]');
    const countSpan = btn.querySelector('[data-empathy-count]');
    if (labelSpan) {
      labelSpan.textContent = liked ? 'Você também lembra disso!' : 'Eu também lembro disso';
    }
    if (countSpan) {
      countSpan.textContent = String(count || 0);
      countSpan.classList.toggle('has-count', (count || 0) > 0);
    }
  }

  function hydrateStatsUI() {
    // 1. Botões "Eu também lembro disso" nas páginas de história
    document.querySelectorAll('[data-empathy-key]').forEach((btn) => {
      const slug = btn.getAttribute('data-empathy-key');
      const info = communityState.placesBySlug[slug];
      const liked = communityState.likedStories.has(slug);
      const count = info ? info.likes_count : LocalStore.getStoryLikes(slug).count;
      renderStoryLikeButton(btn, slug, liked, count);
    });

    // 2. Selos vivos nos cards de cada lugar na capa
    document.querySelectorAll('[data-place-stats]').forEach((el) => {
      const slug = el.getAttribute('data-place-stats');
      const info = communityState.placesBySlug[slug];
      if (!info) return;
      const likes = info.likes_count || 0;
      const mems = info.memories_count || 0;
      el.innerHTML = `
        <span class="card-stat" title="Pessoas que também lembram"><i class="fa-solid fa-heart" aria-hidden="true"></i> ${likes}</span>
        <span class="card-stat" title="Memórias compartilhadas"><i class="fa-solid fa-comments" aria-hidden="true"></i> ${mems}</span>
      `;
      el.classList.add('is-loaded');
    });

    // 2b. Contadores de memórias nos cards de "Próximas paradas"
    document.querySelectorAll('[data-upcoming-count]').forEach((el) => {
      const slug = el.getAttribute('data-upcoming-count');
      const info = communityState.placesBySlug[slug];
      const count = info ? info.memories_count || 0 : 0;
      if (count > 0) {
        el.innerHTML = `<i class="fa-solid fa-comments" aria-hidden="true"></i> ${pluralize(count, 'memória', 'memórias')} · Participar`;
      }
    });

    // 3. Totais da comunidade na capa (só exibe a barra quando houver interações)
    const elLikes = document.querySelector('[data-stat-total="likes"]');
    const elMems = document.querySelector('[data-stat-total="memories"]');
    const elReplies = document.querySelector('[data-stat-total="replies"]');
    const totalSum =
      (communityState.totals.story_likes || 0) +
      (communityState.totals.memories || 0) +
      (communityState.totals.replies || 0);
    if (elLikes) elLikes.textContent = String(communityState.totals.story_likes || 0);
    if (elMems) elMems.textContent = String(communityState.totals.memories || 0);
    if (elReplies) elReplies.textContent = String(communityState.totals.replies || 0);
    document.querySelectorAll('.community-counters').forEach((box) => {
      box.classList.toggle('is-empty', totalSum === 0);
    });

    // 4. Aviso opcional do topo
    if (communityState.settings.site_notice) {
      renderSiteNotice(communityState.settings.site_notice);
    }
  }

  // ── Clique no botão "Eu também lembro disso" ──
  document.querySelectorAll('[data-empathy-key]').forEach((btn) => {
    const slug = btn.getAttribute('data-empathy-key');

    // Garante que exista um span contador dentro do botão
    if (!btn.querySelector('[data-empathy-count]')) {
      const badge = document.createElement('span');
      badge.className = 'empathy-count';
      badge.setAttribute('data-empathy-count', '');
      badge.textContent = '0';
      btn.appendChild(badge);
    }

    // Estado inicial imediato (caso offline/local)
    if (!communityState.online) {
      const local = LocalStore.getStoryLikes(slug);
      if (local.liked) communityState.likedStories.add(slug);
      renderStoryLikeButton(btn, slug, local.liked, local.count);
    }

    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      btn.disabled = true;

      const wasLiked = communityState.likedStories.has(slug);
      const currentCount =
        (communityState.placesBySlug[slug] && communityState.placesBySlug[slug].likes_count) ||
        parseInt(btn.querySelector('[data-empathy-count]')?.textContent || '0', 10) ||
        0;

      // Atualização otimista
      const optimisticLiked = !wasLiked;
      const optimisticCount = Math.max(0, currentCount + (optimisticLiked ? 1 : -1));
      if (optimisticLiked) communityState.likedStories.add(slug);
      else communityState.likedStories.delete(slug);
      if (communityState.placesBySlug[slug]) {
        communityState.placesBySlug[slug].likes_count = optimisticCount;
      }
      renderStoryLikeButton(btn, slug, optimisticLiked, optimisticCount);

      try {
        if (communityState.online) {
          const res = await DB.rpc('toggle_story_like', {
            p_place_slug: slug,
            p_visitor_id: communityState.visitorId
          });
          if (res.liked) communityState.likedStories.add(slug);
          else communityState.likedStories.delete(slug);
          if (communityState.placesBySlug[slug]) {
            communityState.placesBySlug[slug].likes_count = res.likes_count;
          }
          renderStoryLikeButton(btn, slug, res.liked, res.likes_count);
          showToast(
            res.liked
              ? `Que bom! Agora ${pluralize(res.likes_count, 'pessoa lembra', 'pessoas lembram')} dessa história.`
              : 'Marcação removida.'
          );
        } else {
          const localRes = LocalStore.toggleStoryLike(slug);
          renderStoryLikeButton(btn, slug, localRes.liked, localRes.likes_count);
          showToast(localRes.liked ? 'Que bom que essa história também vive em você!' : 'Marcação removida.');
        }
      } catch (err) {
        // Reverte se der erro de rede
        if (wasLiked) communityState.likedStories.add(slug);
        else communityState.likedStories.delete(slug);
        if (communityState.placesBySlug[slug]) {
          communityState.placesBySlug[slug].likes_count = currentCount;
        }
        renderStoryLikeButton(btn, slug, wasLiked, currentCount);
        showToast('Não foi possível salvar agora. Tente novamente em instantes.');
      } finally {
        btn.disabled = false;
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // MURAL INTERATIVO DE MEMÓRIAS E COMENTÁRIOS
  // ═══════════════════════════════════════════════════════════════════════

  function initCommunityWall(wallRoot) {
    const scope = wallRoot.getAttribute('data-community-scope') || 'place'; // 'all' ou 'place'
    const fixedSlug = wallRoot.getAttribute('data-place-slug') || 'sobral-geral';
    const form = wallRoot.querySelector('[data-memory-form]');
    const feedEl = wallRoot.querySelector('[data-memories-feed]');
    const countEl = wallRoot.querySelector('[data-memories-count]');
    const filterBar = wallRoot.querySelector('[data-place-filters]');
    const sortSelect = wallRoot.querySelector('[data-memories-sort]');
    const searchInput = wallRoot.querySelector('[data-memories-search]');
    const loadMoreBtn = wallRoot.querySelector('[data-memories-more]');
    const feedbackEl = form?.querySelector('[data-form-feedback]');

    const state = {
      memories: [],
      repliesByMemory: {},
      filterPlace: 'all',
      sortBy: 'recent',
      search: '',
      visibleLimit: scope === 'all' ? 12 : 10,
      loading: true
    };

    // Pré-preenche nome/info salvos no navegador pra facilitar
    const savedProfile = getSavedAuthor();
    if (form && savedProfile.name) {
      const nameInput = form.querySelector('[name="nome"]');
      const infoInput = form.querySelector('[name="idade"]');
      if (nameInput && !nameInput.value) nameInput.value = savedProfile.name;
      if (infoInput && !infoInput.value && savedProfile.info) infoInput.value = savedProfile.info;
    }

    async function fetchWallData() {
      state.loading = true;
      renderFeed();

      if (!communityState.online) {
        const allLocal = LocalStore.getMemories();
        state.memories =
          scope === 'all'
            ? allLocal
            : allLocal.filter((m) => m.place_slug === fixedSlug);
        state.repliesByMemory = {};
        state.memories.forEach((m) => {
          state.repliesByMemory[m.id] = m.replies || [];
        });
        state.loading = false;
        renderFeed();
        return;
      }

      try {
        const memQuery =
          scope === 'all'
            ? 'select=id,place_slug,author_name,author_info,era_tag,content,likes_count,is_featured,created_at&status=eq.approved&order=is_featured.desc,created_at.desc&limit=200'
            : `select=id,place_slug,author_name,author_info,era_tag,content,likes_count,is_featured,created_at&status=eq.approved&place_slug=eq.${encodeURIComponent(fixedSlug)}&order=is_featured.desc,created_at.desc&limit=150`;

        const memories = await DB.select('memories', memQuery);
        state.memories = Array.isArray(memories) ? memories : [];

        // Busca respostas das memórias exibidas
        state.repliesByMemory = {};
        if (state.memories.length > 0) {
          const ids = state.memories.map((m) => m.id).join(',');
          const replies = await DB.select(
            'memory_replies',
            `select=id,memory_id,author_name,author_info,content,is_team_reply,created_at&status=eq.approved&memory_id=in.(${ids})&order=created_at.asc&limit=500`
          );
          if (Array.isArray(replies)) {
            replies.forEach((r) => {
              if (!state.repliesByMemory[r.memory_id]) state.repliesByMemory[r.memory_id] = [];
              state.repliesByMemory[r.memory_id].push(r);
            });
          }
        }
      } catch (err) {
        state.memories = [];
        if (feedEl) {
          feedEl.innerHTML = `
            <div class="wall-empty">
              <i class="fa-solid fa-cloud-bolt" aria-hidden="true"></i>
              <p>Não conseguimos carregar as memórias agora. Verifique sua conexão e recarregue a página.</p>
            </div>
          `;
        }
        state.loading = false;
        return;
      }

      state.loading = false;
      renderFeed();
    }

    function getFilteredMemories() {
      let list = state.memories.slice();

      if (scope === 'all' && state.filterPlace !== 'all') {
        if (state.filterPlace === 'outros') {
          const mainSlugs = new Set([
            'praca-do-patrocinio',
            'praca-quirino-rodrigues',
            'boulevard-do-arco',
            'coluna-da-hora',
            'rio-acarau',
            'cine-alvorada',
            'praca-da-se'
          ]);
          list = list.filter((m) => !mainSlugs.has(m.place_slug));
        } else {
          list = list.filter((m) => m.place_slug === state.filterPlace);
        }
      }

      if (state.search.trim()) {
        const q = state.search.trim().toLowerCase();
        list = list.filter((m) => {
          const placeName = (DB?.placeMap[m.place_slug]?.name || '').toLowerCase();
          return (
            (m.content || '').toLowerCase().includes(q) ||
            (m.author_name || '').toLowerCase().includes(q) ||
            (m.author_info || '').toLowerCase().includes(q) ||
            (m.era_tag || '').toLowerCase().includes(q) ||
            placeName.includes(q)
          );
        });
      }

      list.sort((a, b) => {
        if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
        if (state.sortBy === 'likes') {
          const diff = (b.likes_count || 0) - (a.likes_count || 0);
          if (diff !== 0) return diff;
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      return list;
    }

    function renderReplyHtml(r) {
      const teamClass = r.is_team_reply ? ' is-team' : '';
      const teamBadge = r.is_team_reply
        ? '<span class="reply-team-badge"><i class="fa-solid fa-certificate" aria-hidden="true"></i> Equipe</span>'
        : '';
      return `
        <div class="memory-reply${teamClass}">
          <div class="memory-reply-head">
            <span class="memory-reply-author">${escapeHtml(r.author_name)}</span>
            ${teamBadge}
            ${r.author_info ? `<span class="memory-reply-info">· ${escapeHtml(r.author_info)}</span>` : ''}
            <span class="memory-reply-time">${escapeHtml(formatRelativeDate(r.created_at))}</span>
          </div>
          <p class="memory-reply-text">${escapeHtml(r.content)}</p>
        </div>
      `;
    }

    function renderMemoryCard(m) {
      const placeInfo = (DB && DB.placeMap[m.place_slug]) || {
        shortName: 'Sobral',
        name: 'Sobral',
        path: null
      };
      const placeUrl = DB ? DB.resolvePlaceUrl(m.place_slug, PAGE_PREFIX) : null;
      const replies = state.repliesByMemory[m.id] || [];
      const liked = communityState.likedMemories.has(m.id);
      const reported = communityState.reportedMemories.has(m.id);
      const repliesAllowed = communityState.settings.allow_replies !== 'false';

      const placeChipHtml =
        scope === 'all'
          ? placeUrl && m.place_slug !== 'sobral-geral'
            ? `<a class="memory-place-chip" href="${escapeHtml(placeUrl)}"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHtml(placeInfo.shortName)}</a>`
            : `<span class="memory-place-chip"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHtml(placeInfo.shortName)}</span>`
          : '';

      const featuredHtml = m.is_featured
        ? '<span class="memory-featured-badge"><i class="fa-solid fa-star" aria-hidden="true"></i> Destaque</span>'
        : '';

      const eraHtml = m.era_tag
        ? `<span class="memory-era-chip">${escapeHtml(m.era_tag)}</span>`
        : '';

      const repliesHtml =
        replies.length > 0
          ? `<div class="memory-replies-list">${replies.map(renderReplyHtml).join('')}</div>`
          : '';

      const replyBtnLabel =
        replies.length > 0
          ? `Conversar (${replies.length})`
          : 'Responder';

      return `
        <article class="memory-card${m.is_featured ? ' is-featured' : ''}" data-memory-id="${escapeHtml(m.id)}">
          <div class="memory-card-top">
            <div class="memory-author">
              <div class="memory-avatar" aria-hidden="true">${escapeHtml(getInitials(m.author_name))}</div>
              <div>
                <div class="memory-author-line">
                  <strong class="memory-author-name">${escapeHtml(m.author_name)}</strong>
                  ${featuredHtml}
                </div>
                <div class="memory-author-meta">
                  ${m.author_info ? `<span>${escapeHtml(m.author_info)}</span><span>·</span>` : ''}
                  <time datetime="${escapeHtml(m.created_at)}">${escapeHtml(formatRelativeDate(m.created_at))}</time>
                </div>
              </div>
            </div>
            <div class="memory-badges">
              ${placeChipHtml}
              ${eraHtml}
            </div>
          </div>

          <p class="memory-card-content">“${escapeHtml(m.content)}”</p>

          <div class="memory-card-actions">
            <button type="button" class="memory-action-btn memory-like-btn${liked ? ' is-liked' : ''}" data-like-memory="${escapeHtml(m.id)}" aria-pressed="${liked}">
              <i class="fa-solid fa-heart" aria-hidden="true"></i>
              <span>Lembro disso</span>
              <strong class="memory-like-num">${m.likes_count || 0}</strong>
            </button>

            ${
              repliesAllowed
                ? `<button type="button" class="memory-action-btn" data-toggle-reply="${escapeHtml(m.id)}" aria-expanded="false">
                    <i class="fa-regular fa-comment-dots" aria-hidden="true"></i>
                    <span>${replyBtnLabel}</span>
                  </button>`
                : ''
            }

            <button type="button" class="memory-report-btn${reported ? ' is-reported' : ''}" data-report-memory="${escapeHtml(m.id)}" title="Sinalizar conteúdo impróprio para a equipe" ${reported ? 'disabled' : ''}>
              <i class="fa-regular fa-flag" aria-hidden="true"></i>
              <span>${reported ? 'Sinalizado' : 'Reportar'}</span>
            </button>
          </div>

          ${repliesHtml}

          ${
            repliesAllowed
              ? `<form class="reply-form" data-reply-form="${escapeHtml(m.id)}" hidden>
                  <div class="reply-form-row">
                    <input type="text" name="nome" placeholder="Seu nome" maxlength="60" required value="${escapeHtml(getSavedAuthor().name || '')}" />
                    <input type="text" name="idade" placeholder="Bairro ou idade (opcional)" maxlength="60" value="${escapeHtml(getSavedAuthor().info || '')}" />
                  </div>
                  <div class="reply-form-send">
                    <textarea name="resposta" rows="2" placeholder="Responda pra ${escapeHtml(m.author_name)} — você também viveu isso?" maxlength="600" required></textarea>
                    <button type="submit" class="btn btn-ocean btn-sm">Enviar resposta</button>
                  </div>
                </form>`
              : ''
          }
        </article>
      `;
    }

    function renderFeed() {
      if (!feedEl) return;

      if (state.loading) {
        feedEl.innerHTML = `
          <div class="wall-loading">
            <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
            <span>Carregando as memórias da nossa gente...</span>
          </div>
        `;
        if (loadMoreBtn) loadMoreBtn.hidden = true;
        return;
      }

      const filtered = getFilteredMemories();
      if (countEl) {
        countEl.textContent = pluralize(filtered.length, 'memória compartilhada', 'memórias compartilhadas');
      }

      if (filtered.length === 0) {
        const emptyMsg =
          state.search.trim() || state.filterPlace !== 'all'
            ? 'Nenhuma memória encontrada com esse filtro ainda. Que tal inaugurar essa conversa?'
            : 'Ainda não há memórias publicadas por aqui. Seja a primeira pessoa a puxar essa conversa!';
        feedEl.innerHTML = `
          <div class="wall-empty">
            <i class="fa-regular fa-comments" aria-hidden="true"></i>
            <p>${emptyMsg}</p>
          </div>
        `;
        if (loadMoreBtn) loadMoreBtn.hidden = true;
        return;
      }

      const visible = filtered.slice(0, state.visibleLimit);
      feedEl.innerHTML = visible.map(renderMemoryCard).join('');

      if (loadMoreBtn) {
        const remaining = filtered.length - visible.length;
        loadMoreBtn.hidden = remaining <= 0;
        if (remaining > 0) {
          loadMoreBtn.textContent = `Ver mais memórias (${remaining} restantes)`;
        }
      }
    }

    // Delegação de eventos no feed (curtir memória, abrir resposta, enviar resposta, reportar)
    if (feedEl) {
      feedEl.addEventListener('click', async (e) => {
        // 1. Curtir memória
        const likeBtn = e.target.closest('[data-like-memory]');
        if (likeBtn) {
          const memId = likeBtn.getAttribute('data-like-memory');
          const mem = state.memories.find((x) => x.id === memId);
          if (!mem || likeBtn.disabled) return;
          likeBtn.disabled = true;

          const wasLiked = communityState.likedMemories.has(memId);
          const prevCount = mem.likes_count || 0;
          const nextLiked = !wasLiked;
          const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

          if (nextLiked) communityState.likedMemories.add(memId);
          else communityState.likedMemories.delete(memId);
          mem.likes_count = nextCount;
          likeBtn.classList.toggle('is-liked', nextLiked);
          likeBtn.setAttribute('aria-pressed', String(nextLiked));
          const numEl = likeBtn.querySelector('.memory-like-num');
          if (numEl) numEl.textContent = String(nextCount);

          try {
            if (communityState.online) {
              const res = await DB.rpc('toggle_memory_like', {
                p_memory_id: memId,
                p_visitor_id: communityState.visitorId
              });
              mem.likes_count = res.likes_count;
              if (res.liked) communityState.likedMemories.add(memId);
              else communityState.likedMemories.delete(memId);
              likeBtn.classList.toggle('is-liked', res.liked);
              if (numEl) numEl.textContent = String(res.likes_count);
            } else {
              const all = LocalStore.getMemories();
              const target = all.find((x) => x.id === memId);
              if (target) {
                target.likes_count = nextCount;
                LocalStore.saveMemories(all);
              }
            }
          } catch (_) {
            if (wasLiked) communityState.likedMemories.add(memId);
            else communityState.likedMemories.delete(memId);
            mem.likes_count = prevCount;
            likeBtn.classList.toggle('is-liked', wasLiked);
            if (numEl) numEl.textContent = String(prevCount);
            showToast('Não foi possível curtir agora. Tente novamente.');
          } finally {
            likeBtn.disabled = false;
          }
          return;
        }

        // 2. Abrir / fechar caixa de resposta
        const toggleBtn = e.target.closest('[data-toggle-reply]');
        if (toggleBtn) {
          const memId = toggleBtn.getAttribute('data-toggle-reply');
          const replyForm = feedEl.querySelector(`[data-reply-form="${memId}"]`);
          if (!replyForm) return;
          const willOpen = replyForm.hidden;
          replyForm.hidden = !willOpen;
          toggleBtn.setAttribute('aria-expanded', String(willOpen));
          if (willOpen) {
            const ta = replyForm.querySelector('textarea');
            ta?.focus();
          }
          return;
        }

        // 3. Denunciar conteúdo impróprio
        const reportBtn = e.target.closest('[data-report-memory]');
        if (reportBtn && !reportBtn.disabled) {
          const memId = reportBtn.getAttribute('data-report-memory');
          if (!window.confirm('Deseja sinalizar esta mensagem para revisão da equipe do projeto?')) {
            return;
          }
          reportBtn.disabled = true;
          try {
            if (communityState.online) {
              await DB.rpc('report_memory', { p_memory_id: memId });
            }
            communityState.reportedMemories.add(memId);
            try {
              localStorage.setItem(
                'sobral-reported-memories',
                JSON.stringify(Array.from(communityState.reportedMemories))
              );
            } catch (_) {}
            reportBtn.classList.add('is-reported');
            reportBtn.innerHTML = '<i class="fa-regular fa-flag" aria-hidden="true"></i> <span>Sinalizado</span>';
            showToast('Obrigado! A equipe vai revisar essa mensagem.');
          } catch (_) {
            reportBtn.disabled = false;
            showToast('Não foi possível sinalizar agora.');
          }
        }
      });

      // Envio de resposta inline
      feedEl.addEventListener('submit', async (e) => {
        const replyForm = e.target.closest('[data-reply-form]');
        if (!replyForm) return;
        e.preventDefault();

        const memId = replyForm.getAttribute('data-reply-form');
        const nameInput = replyForm.querySelector('[name="nome"]');
        const infoInput = replyForm.querySelector('[name="idade"]');
        const textInput = replyForm.querySelector('[name="resposta"]');
        const submitBtn = replyForm.querySelector('button[type="submit"]');

        const authorName = (nameInput?.value || '').trim();
        const authorInfo = (infoInput?.value || '').trim();
        const content = (textInput?.value || '').trim();

        if (!authorName || content.length < 2) {
          showToast('Preencha seu nome e sua resposta.');
          return;
        }

        saveAuthor(authorName, authorInfo);
        if (submitBtn) submitBtn.disabled = true;

        try {
          let created;
          if (communityState.online) {
            created = await DB.rpc('submit_reply', {
              p_memory_id: memId,
              p_author_name: authorName,
              p_author_info: authorInfo,
              p_content: content,
              p_visitor_id: communityState.visitorId
            });
          } else {
            created = {
              id: 'local-r-' + Date.now(),
              memory_id: memId,
              author_name: authorName,
              author_info: authorInfo,
              content,
              is_team_reply: false,
              status: 'approved',
              created_at: new Date().toISOString()
            };
            const all = LocalStore.getMemories();
            const target = all.find((x) => x.id === memId);
            if (target) {
              target.replies = target.replies || [];
              target.replies.push(created);
              LocalStore.saveMemories(all);
            }
          }

          if (created.status === 'approved') {
            if (!state.repliesByMemory[memId]) state.repliesByMemory[memId] = [];
            state.repliesByMemory[memId].push(created);
            communityState.totals.replies = (communityState.totals.replies || 0) + 1;
            hydrateStatsUI();
            showToast('Resposta publicada na conversa!');
          } else {
            showToast('Sua resposta foi enviada para revisão da equipe.');
          }
          renderFeed();
        } catch (err) {
          showToast(err.message || 'Não foi possível enviar a resposta agora.');
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    // Filtros, ordenação, busca e paginação
    if (filterBar) {
      filterBar.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-filter-place]');
        if (!pill) return;
        state.filterPlace = pill.getAttribute('data-filter-place');
        state.visibleLimit = 12;
        filterBar.querySelectorAll('[data-filter-place]').forEach((b) => {
          b.classList.toggle('is-active', b === pill);
          b.setAttribute('aria-pressed', String(b === pill));
        });
        renderFeed();
      });
    }

      if (filterBar) {
        window.addEventListener('sobral:filter-place', (ev) => {
          const targetSlug = ev.detail && ev.detail.slug;
          if (!targetSlug || scope !== 'all') return;
          state.filterPlace = targetSlug;
          state.visibleLimit = 12;
          let matchedPill = null;
          filterBar.querySelectorAll('[data-filter-place]').forEach((b) => {
            const isMatch = b.getAttribute('data-filter-place') === targetSlug;
            b.classList.toggle('is-active', isMatch);
            b.setAttribute('aria-pressed', String(isMatch));
            if (isMatch) matchedPill = b;
          });
          // Remove chip temporário anterior, se houver
          filterBar.querySelector('[data-temp-filter]')?.remove();
          if (!matchedPill) {
            const placeName = (DB && DB.placeMap[targetSlug] && DB.placeMap[targetSlug].shortName) || targetSlug;
            const tempBtn = document.createElement('button');
            tempBtn.type = 'button';
            tempBtn.className = 'filter-pill is-active';
            tempBtn.setAttribute('data-filter-place', targetSlug);
            tempBtn.setAttribute('data-temp-filter', '1');
            tempBtn.setAttribute('aria-pressed', 'true');
            tempBtn.textContent = placeName;
            filterBar.appendChild(tempBtn);
          }
          renderFeed();
        });
      }

      if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        state.sortBy = sortSelect.value;
        renderFeed();
      });
    }

    if (searchInput) {
      let debounce;
      searchInput.addEventListener('input', () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          state.search = searchInput.value;
          state.visibleLimit = 12;
          renderFeed();
        }, 160);
      });
    }

    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => {
        state.visibleLimit += 12;
        renderFeed();
      });
    }

    // Envio de nova memória no formulário
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nameInput = form.querySelector('[name="nome"]');
        const infoInput = form.querySelector('[name="idade"]');
        const eraSelect = form.querySelector('[name="epoca"]');
        const placeSelect = form.querySelector('[name="lugar"]');
        const textInput = form.querySelector('[name="lembranca"]');
        const submitBtn = form.querySelector('button[type="submit"]');

        const authorName = (nameInput?.value || '').trim();
        const authorInfo = (infoInput?.value || '').trim();
        const eraTag = (eraSelect?.value || '').trim();
        const placeSlug = (placeSelect?.value || fixedSlug || 'sobral-geral').trim();
        const content = (textInput?.value || '').trim();

        if (!authorName) {
          showToast('Escreva seu nome ou apelido.');
          nameInput?.focus();
          return;
        }
        if (content.length < 3) {
          showToast('Escreva um pedacinho da sua lembrança antes de publicar.');
          textInput?.focus();
          return;
        }

        saveAuthor(authorName, authorInfo);
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.dataset.origHtml = submitBtn.innerHTML;
          submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Publicando...';
        }

        try {
          let created;
          if (communityState.online) {
            created = await DB.rpc('submit_memory', {
              p_place_slug: placeSlug,
              p_author_name: authorName,
              p_author_info: authorInfo,
              p_era_tag: eraTag,
              p_content: content,
              p_visitor_id: communityState.visitorId
            });
          } else {
            created = {
              id: 'local-m-' + Date.now(),
              place_slug: placeSlug,
              author_name: authorName,
              author_info: authorInfo,
              era_tag: eraTag,
              content,
              likes_count: 0,
              status: 'approved',
              is_featured: false,
              created_at: new Date().toISOString(),
              replies: []
            };
            const all = LocalStore.getMemories();
            all.unshift(created);
            LocalStore.saveMemories(all);
          }

          textInput.value = '';
          if (eraSelect) eraSelect.value = '';

          if (created.status === 'approved') {
            state.memories.unshift(created);
            state.repliesByMemory[created.id] = [];
            if (communityState.placesBySlug[placeSlug]) {
              communityState.placesBySlug[placeSlug].memories_count =
                (communityState.placesBySlug[placeSlug].memories_count || 0) + 1;
            }
            communityState.totals.memories = (communityState.totals.memories || 0) + 1;
            hydrateStatsUI();

            // Se estava filtrando outro lugar, muda para "Todos" para a pessoa ver sua memória na hora
            if (scope === 'all' && state.filterPlace !== 'all' && state.filterPlace !== placeSlug) {
              state.filterPlace = 'all';
              filterBar?.querySelectorAll('[data-filter-place]').forEach((b) => {
                const isAll = b.getAttribute('data-filter-place') === 'all';
                b.classList.toggle('is-active', isAll);
                b.setAttribute('aria-pressed', String(isAll));
              });
            }

            renderFeed();

            if (feedbackEl) {
              feedbackEl.className = 'form-feedback is-success';
              feedbackEl.innerHTML = communityState.online
                ? '<i class="fa-solid fa-circle-check" aria-hidden="true"></i> <strong>Memória publicada!</strong> Obrigado por enriquecer a história de Sobral. Outros moradores já podem ler, curtir e responder.'
                : '<i class="fa-solid fa-circle-check" aria-hidden="true"></i> <strong>Salva neste aparelho!</strong> Assim que o banco Supabase for conectado, todas as memórias ficam visíveis para toda a cidade.';
            }
            showToast('Sua memória já está no mural!');
          } else {
            if (feedbackEl) {
              feedbackEl.className = 'form-feedback is-success';
              feedbackEl.innerHTML =
                '<i class="fa-solid fa-clock" aria-hidden="true"></i> <strong>Recebida com carinho!</strong> Sua lembrança entrou na fila de revisão e logo será publicada no mural.';
            }
            showToast('Memória enviada para revisão da equipe!');
          }
        } catch (err) {
          if (feedbackEl) {
            feedbackEl.className = 'form-feedback is-error';
            feedbackEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ${escapeHtml(err.message || 'Não foi possível publicar agora. Tente novamente.')}`;
          }
          showToast(err.message || 'Erro ao publicar memória.');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            if (submitBtn.dataset.origHtml) submitBtn.innerHTML = submitBtn.dataset.origHtml;
          }
        }
      });
    }

    fetchWallData();
  }

  // Inicializa overview do Supabase e murais da página
  async function bootCommunity() {
    if (communityState.online) {
      try {
        const overview = await DB.rpc('get_public_overview', {
          p_visitor_id: communityState.visitorId
        });
        if (overview && Array.isArray(overview.places)) {
          overview.places.forEach((p) => {
            communityState.placesBySlug[p.slug] = p;
          });
        }
        if (overview && Array.isArray(overview.liked_stories)) {
          overview.liked_stories.forEach((s) => communityState.likedStories.add(s));
        }
        if (overview && Array.isArray(overview.liked_memories)) {
          overview.liked_memories.forEach((id) => communityState.likedMemories.add(id));
        }
        if (overview && overview.settings) {
          Object.assign(communityState.settings, overview.settings);
        }
        if (overview && overview.totals) {
          communityState.totals = overview.totals;
        }
        hydrateStatsUI();
      } catch (_) {
        // Falha silenciosa — não quebra a leitura das histórias!
      }
    } else {
      // Modo offline/local: preenche contadores locais
      const localMems = LocalStore.getMemories();
      (DB?.places || []).forEach((p) => {
        const st = LocalStore.getStoryLikes(p.slug);
        if (st.liked) communityState.likedStories.add(p.slug);
        communityState.placesBySlug[p.slug] = {
          slug: p.slug,
          likes_count: st.count,
          memories_count: localMems.filter((m) => m.place_slug === p.slug).length
        };
      });
      communityState.totals.memories = localMems.length;
      hydrateStatsUI();
    }

    document.querySelectorAll('[data-community-wall]').forEach(initCommunityWall);
  }

  bootCommunity();

  // ── Lightbox fluido para ampliar fotografias ──
  const zoomTriggers = document.querySelectorAll('[data-lightbox-src]');
  if (zoomTriggers.length > 0) {
    const modal = document.createElement('div');
    modal.className = 'lightbox';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Foto ampliada');
    modal.innerHTML = `
      <button type="button" class="lightbox-close" aria-label="Fechar ampliação"><i class="fa-solid fa-xmark" aria-hidden="true"></i> Fechar</button>
      <div class="lightbox-inner">
        <img src="" alt="" />
        <p class="lightbox-caption"></p>
      </div>
    `;
    document.body.appendChild(modal);

    const modalImg = modal.querySelector('img');
    const modalCap = modal.querySelector('.lightbox-caption');
    const closeBtn = modal.querySelector('.lightbox-close');
    let lastFocused = null;

    function closeLightbox() {
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
      if (lastFocused) lastFocused.focus();
    }

    zoomTriggers.forEach((trigger) => {
      trigger.setAttribute('tabindex', '0');
      trigger.setAttribute('role', 'button');
      const openHandler = () => {
        lastFocused = document.activeElement;
        modalImg.src = trigger.getAttribute('data-lightbox-src');
        modalImg.alt = trigger.getAttribute('data-lightbox-alt') || '';
        modalCap.textContent = trigger.getAttribute('data-lightbox-caption') || '';
        modal.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        closeBtn.focus();
      };
      trigger.addEventListener('click', openHandler);
      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openHandler();
        }
      });
    });

    closeBtn.addEventListener('click', closeLightbox);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeLightbox();
      }
    });
  }
})();
