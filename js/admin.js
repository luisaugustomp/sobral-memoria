/* ═══════════════════════════════════════════════════════════════════════
   SOBRAL, LUGAR DE MEMÓRIA — Painel Administrativo Seguro
   · Autenticação via RPC admin_login (bcrypt no Postgres, sem expor secret key)
   · Moderação, edição, destaque, resposta oficial, exclusão, curtidas,
     filtro de palavras, aviso no topo, troca de senha e exportação CSV/JSON
   ═══════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const DB = window.SobralDB;
  const TOKEN_KEY = 'sobral-admin-token';

  const loginView = document.getElementById('admin-login-view');
  const dashView = document.getElementById('admin-dashboard-view');
  const setupBox = document.getElementById('admin-setup-box');
  const setupInput = document.getElementById('setup-supabase-url');
  const saveUrlBtn = document.getElementById('btn-save-supabase-url');
  const loginForm = document.getElementById('admin-login-form');
  const loginFeedback = document.getElementById('admin-login-feedback');
  const refreshBtn = document.getElementById('btn-admin-refresh');
  const logoutBtn = document.getElementById('btn-admin-logout');

  const editModal = document.getElementById('admin-edit-modal');
  const editForm = document.getElementById('admin-edit-form');

  const state = {
    token: null,
    username: '',
    places: [],
    memories: [],
    replies: [],
    settings: {},
    statusFilter: 'all',
    placeFilter: 'all',
    search: ''
  };

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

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
    el._timer = setTimeout(() => el.classList.remove('is-visible'), 3400);
  }

  function getStoredToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || null;
    } catch (_) {
      return null;
    }
  }

  function storeToken(token, remember) {
    state.token = token;
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      if (remember) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function clearToken() {
    state.token = null;
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function placeNameBySlug(slug) {
    const found = state.places.find((p) => p.slug === slug) || DB?.placeMap[slug];
    return found ? found.name : slug;
  }

  function checkSetupVisibility() {
    const configured = DB && DB.isConfigured();
    if (setupBox) setupBox.hidden = configured;
    if (setupInput && DB) setupInput.value = DB.getBaseUrl();
  }

  saveUrlBtn?.addEventListener('click', () => {
    const val = (setupInput?.value || '').trim().replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(val)) {
      showToast('Cole uma URL válida no formato https://seu-projeto.supabase.co');
      return;
    }
    try {
      localStorage.setItem('sobral-supabase-url-override', val);
    } catch (_) {}
    checkSetupVisibility();
    showToast('URL salva localmente! Agora faça login.');
  });

  function showLoginView(msg) {
    loginView.hidden = false;
    dashView.hidden = true;
    refreshBtn.hidden = true;
    logoutBtn.hidden = true;
    checkSetupVisibility();
    if (msg && loginFeedback) {
      loginFeedback.className = 'form-feedback is-error';
      loginFeedback.textContent = msg;
    }
  }

  function showDashboardView() {
    loginView.hidden = true;
    dashView.hidden = false;
    refreshBtn.hidden = false;
    logoutBtn.hidden = false;
  }

  async function loadDashboard() {
    if (!state.token) {
      showLoginView();
      return;
    }
    try {
      const data = await DB.rpc('admin_dashboard', { p_token: state.token });
      state.username = data.username || 'admin';
      state.places = Array.isArray(data.places) ? data.places : [];
      state.memories = Array.isArray(data.memories) ? data.memories : [];
      state.replies = Array.isArray(data.replies) ? data.replies : [];
      state.settings = data.settings || {};

      document.getElementById('admin-username-label').textContent = state.username;
      showDashboardView();
      populatePlaceSelects();
      renderKPIs();
      renderMemories();
      renderPlacesPanel();
      renderSettingsForm();
    } catch (err) {
      clearToken();
      showLoginView(err.message || 'Sessão expirada. Entre novamente.');
    }
  }

  function populatePlaceSelects() {
    const filterSel = document.getElementById('admin-place-filter');
    const editSel = document.getElementById('edit-place');
    const prevFilter = filterSel?.value || 'all';

    if (filterSel) {
      filterSel.innerHTML =
        '<option value="all">Todos os lugares</option>' +
        state.places
          .map((p) => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)} (${p.memories_count})</option>`)
          .join('');
      filterSel.value = prevFilter;
    }
    if (editSel) {
      editSel.innerHTML = state.places
        .map((p) => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)}</option>`)
        .join('');
    }
  }

  function renderKPIs() {
    const totalLikes = state.places.reduce((acc, p) => acc + (p.likes_count || 0), 0);
    const approved = state.memories.filter((m) => m.status === 'approved').length;
    const attention = state.memories.filter((m) => m.status === 'pending' || (m.reports_count || 0) > 0).length;
    const replies = state.replies.length;

    document.getElementById('kpi-story-likes').textContent = String(totalLikes);
    document.getElementById('kpi-approved').textContent = String(approved);
    document.getElementById('kpi-attention').textContent = String(attention);
    document.getElementById('kpi-replies').textContent = String(replies);

    const attnCard = document.getElementById('kpi-attention-card');
    if (attnCard) attnCard.classList.toggle('has-alert', attention > 0);
  }

  function renderMemories() {
    const container = document.getElementById('admin-memories-list');
    if (!container) return;

    const repliesByMem = {};
    state.replies.forEach((r) => {
      if (!repliesByMem[r.memory_id]) repliesByMem[r.memory_id] = [];
      repliesByMem[r.memory_id].push(r);
    });

    let list = state.memories.slice();

    if (state.statusFilter === 'attention') {
      list = list.filter((m) => m.status === 'pending' || (m.reports_count || 0) > 0);
    } else if (state.statusFilter === 'featured') {
      list = list.filter((m) => m.is_featured);
    } else if (state.statusFilter !== 'all') {
      list = list.filter((m) => m.status === state.statusFilter);
    }

    if (state.placeFilter !== 'all') {
      list = list.filter((m) => m.place_slug === state.placeFilter);
    }

    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      list = list.filter(
        (m) =>
          (m.content || '').toLowerCase().includes(q) ||
          (m.author_name || '').toLowerCase().includes(q) ||
          (m.author_info || '').toLowerCase().includes(q)
      );
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div class="wall-empty wall-empty--illustrated">
          <img src="../media/ilustracao-memorias-sobral.webp" alt="" width="220" height="165" />
          <p><strong>Nenhuma memória encontrada com este filtro.</strong></p>
          <p class="wall-empty-sub">Assim que os moradores começarem a publicar relatos no site, eles aparecerão aqui para você aprovar, destacar, responder ou moderar.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((m) => {
        const memReplies = repliesByMem[m.id] || [];
        const statusLabel =
          m.status === 'approved' ? 'Publicada' : m.status === 'pending' ? 'Pendente' : 'Oculta';
        const statusClass =
          m.status === 'approved' ? 'is-ok' : m.status === 'pending' ? 'is-warn' : 'is-muted';

        const repliesHtml =
          memReplies.length > 0
            ? `<div class="admin-replies-box">
                <p class="admin-replies-title">Respostas (${memReplies.length})</p>
                ${memReplies
                  .map(
                    (r) => `
                  <div class="admin-reply-item${r.is_team_reply ? ' is-team' : ''}">
                    <div>
                      <strong>${escapeHtml(r.author_name)}</strong>
                      ${r.is_team_reply ? '<span class="reply-team-badge">Equipe</span>' : ''}
                      ${r.author_info ? `<span class="admin-meta-sep">· ${escapeHtml(r.author_info)}</span>` : ''}
                      <span class="admin-meta-sep">· ${escapeHtml(formatDateTime(r.created_at))}</span>
                      <p>${escapeHtml(r.content)}</p>
                    </div>
                    <button type="button" class="admin-icon-danger" data-del-reply="${escapeHtml(r.id)}" title="Apagar resposta">
                      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                    </button>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : '';

        return `
          <article class="admin-mem-card" data-mem-id="${escapeHtml(m.id)}">
            <div class="admin-mem-head">
              <div class="admin-mem-badges">
                <span class="admin-badge ${statusClass}">${statusLabel}</span>
                ${m.is_featured ? '<span class="admin-badge is-star"><i class="fa-solid fa-star" aria-hidden="true"></i> Fixada</span>' : ''}
                ${(m.reports_count || 0) > 0 ? `<span class="admin-badge is-danger"><i class="fa-solid fa-flag" aria-hidden="true"></i> ${m.reports_count} denúncia(s)</span>` : ''}
                <span class="admin-badge is-place">${escapeHtml(placeNameBySlug(m.place_slug))}</span>
                ${m.era_tag ? `<span class="admin-badge">${escapeHtml(m.era_tag)}</span>` : ''}
              </div>
              <span class="admin-mem-date">${escapeHtml(formatDateTime(m.created_at))} · ♥ ${m.likes_count || 0}</span>
            </div>

            <p class="admin-mem-author">
              <strong>${escapeHtml(m.author_name)}</strong>
              ${m.author_info ? `<span>· ${escapeHtml(m.author_info)}</span>` : ''}
            </p>
            <p class="admin-mem-text">“${escapeHtml(m.content)}”</p>

            <div class="admin-mem-actions">
              ${
                m.status !== 'approved'
                  ? `<button type="button" class="btn btn-whatsapp btn-sm" data-act="approve" data-id="${escapeHtml(m.id)}"><i class="fa-solid fa-check" aria-hidden="true"></i> Aprovar</button>`
                  : `<button type="button" class="btn btn-secondary btn-sm" data-act="hide" data-id="${escapeHtml(m.id)}"><i class="fa-solid fa-eye-slash" aria-hidden="true"></i> Ocultar</button>`
              }
              <button type="button" class="btn btn-soft btn-sm" data-act="feature" data-id="${escapeHtml(m.id)}">
                <i class="fa-solid fa-star" aria-hidden="true"></i> ${m.is_featured ? 'Desafixar' : 'Fixar no topo'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-act="edit" data-id="${escapeHtml(m.id)}">
                <i class="fa-solid fa-pen" aria-hidden="true"></i> Editar
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-act="team-reply" data-id="${escapeHtml(m.id)}">
                <i class="fa-solid fa-reply" aria-hidden="true"></i> Responder como Equipe
              </button>
              ${
                (m.reports_count || 0) > 0
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-act="clear-reports" data-id="${escapeHtml(m.id)}"><i class="fa-solid fa-broom" aria-hidden="true"></i> Limpar denúncias</button>`
                  : ''
              }
              <button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="${escapeHtml(m.id)}">
                <i class="fa-solid fa-trash-can" aria-hidden="true"></i> Apagar
              </button>
            </div>

            <form class="admin-team-reply-form" data-team-reply-form="${escapeHtml(m.id)}" hidden>
              <textarea name="content" rows="2" placeholder="Escreva uma resposta oficial da Equipe Sobral Memória..." maxlength="600" required></textarea>
              <button type="submit" class="btn btn-ocean btn-sm">Publicar resposta oficial</button>
            </form>

            ${repliesHtml}
          </article>
        `;
      })
      .join('');
  }

  function renderPlacesPanel() {
    const grid = document.getElementById('admin-places-table');
    if (!grid) return;

    grid.innerHTML = state.places
      .map(
        (p) => `
      <div class="admin-place-row">
        <div>
          <strong>${escapeHtml(p.name)}</strong>
          <span class="admin-place-meta">${p.approved_count} memórias publicadas · ${p.memories_count} no total</span>
        </div>
        <form class="admin-like-adjust" data-adjust-likes="${escapeHtml(p.slug)}">
          <label>
            <i class="fa-solid fa-heart" aria-hidden="true"></i>
            <input type="number" name="likes" min="0" max="999999" value="${p.likes_count || 0}" aria-label="Curtidas de ${escapeHtml(p.name)}" />
          </label>
          <button type="submit" class="btn btn-soft btn-sm">Salvar</button>
        </form>
      </div>
    `
      )
      .join('');
  }

  function renderSettingsForm() {
    const form = document.getElementById('admin-settings-form');
    if (!form) return;
    form.elements.require_moderation.checked = state.settings.require_moderation === 'true';
    form.elements.allow_new_memories.checked = state.settings.allow_new_memories !== 'false';
    form.elements.allow_replies.checked = state.settings.allow_replies !== 'false';
    form.elements.blocked_words.value = state.settings.blocked_words || '';
    form.elements.site_notice.value = state.settings.site_notice || '';
  }

  // ── Login & Logout ──
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!DB || !DB.isConfigured()) {
      loginFeedback.className = 'form-feedback is-error';
      loginFeedback.textContent = 'Configure primeiro a Project URL do Supabase acima.';
      return;
    }

    const username = loginForm.elements.username.value.trim();
    const password = loginForm.elements.password.value;
    const remember = document.getElementById('admin-remember')?.checked ?? true;
    const submitBtn = document.getElementById('btn-login-submit');

    submitBtn.disabled = true;
    loginFeedback.textContent = '';
    loginFeedback.className = 'form-feedback';

    try {
      const res = await DB.rpc('admin_login', {
        p_username: username,
        p_password: password
      });
      storeToken(res.token, remember);
      loginForm.elements.password.value = '';
      await loadDashboard();
      showToast(`Bem-vindo, ${res.username}!`);
    } catch (err) {
      loginFeedback.className = 'form-feedback is-error';
      loginFeedback.textContent = err.message || 'Usuário ou senha incorretos.';
    } finally {
      submitBtn.disabled = false;
    }
  });

  logoutBtn?.addEventListener('click', async () => {
    const token = state.token;
    clearToken();
    showLoginView();
    if (token && DB.isConfigured()) {
      try {
        await DB.rpc('admin_logout', { p_token: token });
      } catch (_) {}
    }
    showToast('Você saiu do painel.');
  });

  refreshBtn?.addEventListener('click', async () => {
    await loadDashboard();
    showToast('Dados atualizados!');
  });

  // ── Abas ──
  document.querySelectorAll('[data-admin-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-admin-tab');
      document.querySelectorAll('[data-admin-tab]').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-admin-panel]').forEach((p) => {
        p.hidden = p.getAttribute('data-admin-panel') !== target;
      });
    });
  });

  // ── Filtros de memórias ──
  document.getElementById('admin-status-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-status-filter]');
    if (!btn) return;
    state.statusFilter = btn.getAttribute('data-status-filter');
    document.querySelectorAll('[data-status-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderMemories();
  });

  document.getElementById('admin-place-filter')?.addEventListener('change', (e) => {
    state.placeFilter = e.target.value;
    renderMemories();
  });

  document.getElementById('admin-search')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    renderMemories();
  });

  // ── Ações nas memórias & respostas ──
  document.getElementById('admin-memories-list')?.addEventListener('click', async (e) => {
    const delReplyBtn = e.target.closest('[data-del-reply]');
    if (delReplyBtn) {
      const replyId = delReplyBtn.getAttribute('data-del-reply');
      if (!window.confirm('Apagar esta resposta permanentemente?')) return;
      try {
        await DB.rpc('admin_delete_reply', { p_token: state.token, p_id: replyId });
        state.replies = state.replies.filter((r) => r.id !== replyId);
        renderKPIs();
        renderMemories();
        showToast('Resposta apagada.');
      } catch (err) {
        showToast(err.message || 'Erro ao apagar resposta.');
      }
      return;
    }

    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;

    const act = actBtn.getAttribute('data-act');
    const id = actBtn.getAttribute('data-id');
    const mem = state.memories.find((m) => m.id === id);
    if (!mem) return;

    if (act === 'edit') {
      editForm.elements.id.value = mem.id;
      editForm.elements.author_name.value = mem.author_name || '';
      editForm.elements.author_info.value = mem.author_info || '';
      editForm.elements.place_slug.value = mem.place_slug || 'sobral-geral';
      editForm.elements.era_tag.value = mem.era_tag || '';
      editForm.elements.content.value = mem.content || '';
      editModal.hidden = false;
      editForm.elements.content.focus();
      return;
    }

    if (act === 'team-reply') {
      const form = document.querySelector(`[data-team-reply-form="${id}"]`);
      if (form) {
        form.hidden = !form.hidden;
        if (!form.hidden) form.querySelector('textarea')?.focus();
      }
      return;
    }

    if (act === 'delete') {
      if (!window.confirm(`Apagar permanentemente a memória de ${mem.author_name}? Essa ação não pode ser desfeita.`)) {
        return;
      }
      try {
        await DB.rpc('admin_delete_memory', { p_token: state.token, p_id: id });
        state.memories = state.memories.filter((m) => m.id !== id);
        state.replies = state.replies.filter((r) => r.memory_id !== id);
        renderKPIs();
        renderMemories();
        showToast('Memória apagada permanentemente.');
      } catch (err) {
        showToast(err.message || 'Erro ao apagar memória.');
      }
      return;
    }

    try {
      let updated;
      if (act === 'approve') {
        updated = await DB.rpc('admin_update_memory', {
          p_token: state.token,
          p_id: id,
          p_status: 'approved',
          p_clear_reports: true
        });
        showToast('Memória aprovada e publicada!');
      } else if (act === 'hide') {
        updated = await DB.rpc('admin_update_memory', {
          p_token: state.token,
          p_id: id,
          p_status: 'hidden'
        });
        showToast('Memória ocultada do site.');
      } else if (act === 'feature') {
        updated = await DB.rpc('admin_update_memory', {
          p_token: state.token,
          p_id: id,
          p_is_featured: !mem.is_featured
        });
        showToast(updated.is_featured ? 'Memória fixada em destaque!' : 'Destaque removido.');
      } else if (act === 'clear-reports') {
        updated = await DB.rpc('admin_update_memory', {
          p_token: state.token,
          p_id: id,
          p_clear_reports: true
        });
        showToast('Denúncias limpas.');
      }

      if (updated) {
        Object.assign(mem, updated);
        renderKPIs();
        renderMemories();
      }
    } catch (err) {
      showToast(err.message || 'Erro ao atualizar memória.');
    }
  });

  // Resposta oficial da equipe
  document.getElementById('admin-memories-list')?.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-team-reply-form]');
    if (!form) return;
    e.preventDefault();

    const memId = form.getAttribute('data-team-reply-form');
    const content = form.elements.content.value.trim();
    if (!content) return;

    try {
      const created = await DB.rpc('admin_reply_as_team', {
        p_token: state.token,
        p_memory_id: memId,
        p_content: content,
        p_author_name: 'Equipe Sobral Memória'
      });
      state.replies.push(created);
      renderKPIs();
      renderMemories();
      showToast('Resposta oficial publicada!');
    } catch (err) {
      showToast(err.message || 'Erro ao publicar resposta.');
    }
  });

  // Modal de edição
  function closeEditModal() {
    editModal.hidden = true;
  }
  document.getElementById('btn-close-edit')?.addEventListener('click', closeEditModal);
  document.getElementById('btn-cancel-edit')?.addEventListener('click', closeEditModal);
  editModal?.addEventListener('click', (e) => {
    if (e.target === editModal) closeEditModal();
  });

  editForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = editForm.elements.id.value;
    try {
      const updated = await DB.rpc('admin_update_memory', {
        p_token: state.token,
        p_id: id,
        p_author_name: editForm.elements.author_name.value.trim(),
        p_author_info: editForm.elements.author_info.value.trim(),
        p_place_slug: editForm.elements.place_slug.value,
        p_era_tag: editForm.elements.era_tag.value.trim(),
        p_content: editForm.elements.content.value.trim()
      });
      const mem = state.memories.find((m) => m.id === id);
      if (mem) Object.assign(mem, updated);
      closeEditModal();
      renderMemories();
      showToast('Alterações salvas!');
    } catch (err) {
      showToast(err.message || 'Erro ao salvar edição.');
    }
  });

  // Ajustar curtidas por lugar
  document.getElementById('admin-places-table')?.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-adjust-likes]');
    if (!form) return;
    e.preventDefault();
    const slug = form.getAttribute('data-adjust-likes');
    const count = parseInt(form.elements.likes.value, 10) || 0;
    try {
      await DB.rpc('admin_set_story_likes', {
        p_token: state.token,
        p_place_slug: slug,
        p_count: count
      });
      const p = state.places.find((x) => x.slug === slug);
      if (p) p.likes_count = count;
      renderKPIs();
      showToast(`Curtidas de ${placeNameBySlug(slug)} atualizadas para ${count}.`);
    } catch (err) {
      showToast(err.message || 'Erro ao atualizar curtidas.');
    }
  });

  // Salvar configurações
  document.getElementById('admin-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fb = document.getElementById('admin-settings-feedback');
    const payload = {
      require_moderation: String(form.elements.require_moderation.checked),
      allow_new_memories: String(form.elements.allow_new_memories.checked),
      allow_replies: String(form.elements.allow_replies.checked),
      blocked_words: form.elements.blocked_words.value.trim(),
      site_notice: form.elements.site_notice.value.trim()
    };

    try {
      await DB.rpc('admin_update_settings', {
        p_token: state.token,
        p_settings: payload
      });
      Object.assign(state.settings, payload);
      fb.className = 'form-feedback is-success';
      fb.textContent = 'Configurações salvas e já ativas no site!';
      showToast('Configurações salvas!');
    } catch (err) {
      fb.className = 'form-feedback is-error';
      fb.textContent = err.message || 'Erro ao salvar configurações.';
    }
  });

  // Alterar senha
  document.getElementById('admin-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fb = document.getElementById('admin-pass-feedback');
    const cur = form.elements.current_password.value;
    const next = form.elements.new_password.value;
    const confirm = form.elements.confirm_password.value;

    if (next !== confirm) {
      fb.className = 'form-feedback is-error';
      fb.textContent = 'A confirmação da nova senha não confere.';
      return;
    }

    try {
      await DB.rpc('admin_change_password', {
        p_token: state.token,
        p_current_password: cur,
        p_new_password: next
      });
      form.reset();
      fb.className = 'form-feedback is-success';
      fb.textContent = 'Senha alterada com sucesso!';
      showToast('Senha atualizada!');
    } catch (err) {
      fb.className = 'form-feedback is-error';
      fb.textContent = err.message || 'Erro ao alterar senha.';
    }
  });

  // Exportação CSV e JSON
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJson() {
    const payload = {
      exported_at: new Date().toISOString(),
      places: state.places,
      memories: state.memories,
      replies: state.replies
    };
    downloadFile(
      `sobral-memoria-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    showToast('Backup JSON baixado!');
  }

  function exportCsv() {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Data', 'Status', 'Lugar', 'Autor', 'Idade/Bairro', 'Epoca', 'Curtidas', 'Destaque', 'Denuncias', 'Memoria'];
    const rows = state.memories.map((m) =>
      [
        formatDateTime(m.created_at),
        m.status,
        placeNameBySlug(m.place_slug),
        m.author_name,
        m.author_info,
        m.era_tag,
        m.likes_count || 0,
        m.is_featured ? 'Sim' : 'Não',
        m.reports_count || 0,
        m.content
      ]
        .map(esc)
        .join(';')
    );
    // BOM UTF-8 para abrir com acentos perfeitos no Excel
    const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    downloadFile(
      `sobral-memoria-relatorio-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    showToast('Planilha CSV baixada!');
  }

  document.getElementById('btn-export-json')?.addEventListener('click', exportJson);
  document.getElementById('btn-export-json-2')?.addEventListener('click', exportJson);
  document.getElementById('btn-export-csv')?.addEventListener('click', exportCsv);
  document.getElementById('btn-export-csv-2')?.addEventListener('click', exportCsv);

  // Boot
  checkSetupVisibility();
  const existingToken = getStoredToken();
  if (existingToken && DB && DB.isConfigured()) {
    state.token = existingToken;
    loadDashboard();
  } else {
    showLoginView();
  }
})();
