/* ═══════════════════════════════════════════════════════════════════════
   SOBRAL, LUGAR DE MEMÓRIA — Interações, Animações & Envio para E-mail
   · Envio real de todas as memórias para luisaugusto12345@hotmail.com (FormSubmit)
   · Comparador interativo Antes & Depois (toque + mouse + teclado)
   · Barra de progresso de leitura + Reveal suave + Lightbox + WhatsApp
   ═══════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const DESTINATION_EMAIL = 'luisaugusto12345@hotmail.com';
  const FORMSUBMIT_ENDPOINT = `https://formsubmit.co/ajax/${DESTINATION_EMAIL}`;

  // Ativa animações progressivas apenas quando JS está ativo e sem preferência de redução
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced) {
    document.documentElement.classList.add('js-motion');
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
    }, 3200);
  }
  window.sobralToast = showToast;

  // ── Reveal fluido na rolagem (com atraso suave em cartões irmãos) ──
  const revealNodes = document.querySelectorAll('[data-reveal]');
  if (revealNodes.length > 0 && 'IntersectionObserver' in window && !prefersReduced) {
    const io = new IntersectionObserver(
      (entries) => {
        let batchIndex = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Math.min(batchIndex * 65, 260);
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

  // ── Barra de progresso de leitura nas páginas de histórias ──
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

  // ── Controle de tamanho do texto (A- / A+ / ciclo no mobile dock) ──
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

  // ── Compartilhar no WhatsApp e nativo ──
  document.querySelectorAll('[data-whatsapp-share]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const placeName = btn.getAttribute('data-place-name') || document.title;
      const url = window.location.href;
      const msg = `Olha que bonito esse relato sobre ${placeName}, aqui em Sobral! Vale demais ler: ${url}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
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

  // ── Reação afetiva ("Eu também lembro disso") ──
  document.querySelectorAll('[data-empathy-key]').forEach((btn) => {
    const key = 'sobral-empathy-' + btn.getAttribute('data-empathy-key');
    const labelSpan = btn.querySelector('[data-empathy-label]');
    const updateUI = (active) => {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      if (labelSpan) {
        labelSpan.textContent = active ? 'Memória guardada no coração!' : 'Eu também lembro disso';
      }
    };
    let active = false;
    try {
      active = localStorage.getItem(key) === '1';
    } catch (_) {}
    updateUI(active);

    btn.addEventListener('click', () => {
      active = !active;
      try {
        localStorage.setItem(key, active ? '1' : '0');
      } catch (_) {}
      updateUI(active);
      showToast(active ? 'Que bom que essa história também vive em você!' : 'Marcação removida.');
    });
  });

  // ── Formulário + Mural com envio real para luisaugusto12345@hotmail.com ──
  document.querySelectorAll('[data-memory-wall]').forEach((form) => {
    const wallId = form.getAttribute('data-memory-wall');
    const wallKey = 'sobral-wall-' + wallId;
    const placeLabel = form.getAttribute('data-place-label') || 'Sobral';
    const listEl = document.querySelector(`[data-memory-list="${wallId}"]`);
    const feedbackEl = form.querySelector('[data-form-feedback]');
    const submitBtn = form.querySelector('button[type="submit"]');

    function loadItems() {
      try {
        return JSON.parse(localStorage.getItem(wallKey) || '[]');
      } catch (_) {
        return [];
      }
    }

    function escapeHtml(str) {
      return str.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function renderList() {
      if (!listEl) return;
      const items = loadItems();
      listEl.innerHTML = '';
      if (items.length === 0) return;

      items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'visitor-memory-item';
        const zapMsg = `Minha lembrança sobre ${placeLabel} (Sobral, Lugar de Memória) — ${item.name}: "${item.text}" ${window.location.href}`;
        card.innerHTML = `
          <p class="visitor-memory-text">“${escapeHtml(item.text)}”</p>
          <div class="visitor-memory-meta">
            <span><i class="fa-solid fa-heart" aria-hidden="true"></i> ${escapeHtml(item.name)}${item.age ? ' · ' + escapeHtml(item.age) : ''} · ${escapeHtml(item.date)}</span>
            <a href="https://wa.me/?text=${encodeURIComponent(zapMsg)}" target="_blank" rel="noopener">Mandar no Zap</a>
          </div>
        `;
        listEl.appendChild(card);
      });
    }

    renderList();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameInput = form.querySelector('[name="nome"]');
      const ageInput = form.querySelector('[name="idade"]');
      const contactInput = form.querySelector('[name="contato"]');
      const textInput = form.querySelector('[name="lembranca"]');
      const honeyInput = form.querySelector('[name="_honey"]');

      if (honeyInput && honeyInput.value) return; // anti-spam

      const name = (nameInput?.value || '').trim() || 'Vizinho(a) sobralense';
      const age = (ageInput?.value || '').trim();
      const contact = (contactInput?.value || '').trim();
      const text = (textInput?.value || '').trim();

      if (!text) {
        showToast('Escreva um pedacinho da sua lembrança antes de enviar.');
        textInput?.focus();
        return;
      }

      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Enviando sua lembrança...';
      }

      const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

      // Salva localmente para que o visitante veja sua história na hora
      const items = loadItems();
      items.unshift({ name, age, text, date: today });
      try {
        localStorage.setItem(wallKey, JSON.stringify(items.slice(0, 12)));
      } catch (_) {}
      renderList();

      // Envia por e-mail para luisaugusto12345@hotmail.com via FormSubmit
      const payload = {
        _subject: `Nova memória de Sobral — ${placeLabel}`,
        _template: 'table',
        _captcha: 'false',
        Lugar: placeLabel,
        Nome: name,
        'Idade ou relação com o lugar': age || 'Não informada',
        'Contato opcional': contact || 'Não informado',
        Lembrança: text,
        Página: window.location.href,
        Data: today
      };

      try {
        const res = await fetch(FORMSUBMIT_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error('Falha no envio');

        textInput.value = '';
        if (feedbackEl) {
          feedbackEl.className = 'form-feedback is-success';
          feedbackEl.innerHTML =
            '<i class="fa-solid fa-circle-check" aria-hidden="true"></i> <strong>Recebemos sua lembrança!</strong> Ela foi enviada para nossa equipe revisar e incluir no site de Sobral. Muito obrigado por fazer parte!';
        }
        showToast('Lembrança enviada com carinho!');
      } catch (_) {
        const mailBody = `Lugar: ${placeLabel}\nNome: ${name}\nIdade/Relação: ${age || '-'}\nContato: ${contact || '-'}\n\nLembrança:\n${text}`;
        const mailtoHref = `mailto:${DESTINATION_EMAIL}?subject=${encodeURIComponent('Nova memória de Sobral — ' + placeLabel)}&body=${encodeURIComponent(mailBody)}`;
        if (feedbackEl) {
          feedbackEl.className = 'form-feedback is-offline';
          feedbackEl.innerHTML =
            `<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Sua lembrança ficou guardada aqui no seu celular! Se o envio automático falhou (por exemplo, sem internet), <a href="${mailtoHref}">toque aqui para enviar direto por e-mail</a>.`;
        }
        showToast('Guardada aqui! Use o link para enviar por e-mail se estiver offline.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });
  });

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
