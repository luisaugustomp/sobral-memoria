-- ═══════════════════════════════════════════════════════════════════════════
-- SOBRAL, LUGAR DE MEMÓRIA — Schema Completo para Supabase (PostgreSQL)
-- · Curtidas ("Eu também lembro disso") por história com proteção anti-duplicata
-- · Mural de memórias por lugar + mural unificado de toda Sobral
-- · Respostas entre moradores (conversa comunitária) + curtidas nas memórias
-- · Sistema de denúncias, filtro de palavras e modo de moderação opcional
-- · Painel Admin seguro via RPCs SECURITY DEFINER + bcrypt (sem expor secret key!)
--
-- COMO USAR:
-- 1. Abra o Supabase Dashboard -> SQL Editor -> New query
-- 2. Cole TODO este arquivo e clique em "Run"
-- 3. Depois, cole a "Project URL" do seu Supabase em js/supabase-config.js
-- ═══════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO public, extensions;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. TABELAS PRINCIPAIS
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.places (
  slug        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  short_name  TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'principal' CHECK (category IN ('principal', 'em-breve', 'geral')),
  page_url    TEXT,
  likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  sort_order  INTEGER NOT NULL DEFAULT 100,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.story_likes (
  place_slug TEXT NOT NULL REFERENCES public.places(slug) ON DELETE CASCADE,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (place_slug, visitor_id)
);

CREATE TABLE IF NOT EXISTS public.memories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_slug    TEXT NOT NULL REFERENCES public.places(slug) ON DELETE RESTRICT,
  author_name   TEXT NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 1 AND 80),
  author_info   TEXT NOT NULL DEFAULT '' CHECK (char_length(author_info) <= 80),
  era_tag       TEXT NOT NULL DEFAULT '' CHECK (char_length(era_tag) <= 40),
  content       TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 3 AND 1200),
  visitor_id    TEXT NOT NULL DEFAULT '',
  likes_count   INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  status        TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'hidden')),
  is_featured   BOOLEAN NOT NULL DEFAULT false,
  reports_count INTEGER NOT NULL DEFAULT 0 CHECK (reports_count >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memories_place_status_created
  ON public.memories (place_slug, status, is_featured DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_memories_status_created
  ON public.memories (status, is_featured DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.memory_likes (
  memory_id  UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (memory_id, visitor_id)
);

CREATE TABLE IF NOT EXISTS public.memory_replies (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id     UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  author_name   TEXT NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 1 AND 80),
  author_info   TEXT NOT NULL DEFAULT '' CHECK (char_length(author_info) <= 80),
  content       TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 2 AND 600),
  visitor_id    TEXT NOT NULL DEFAULT '',
  is_team_reply BOOLEAN NOT NULL DEFAULT false,
  status        TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'hidden')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memory_replies_memory_created
  ON public.memory_replies (memory_id, status, created_at ASC);

CREATE TABLE IF NOT EXISTS public.site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────────────────────────────────────────────────────────────────────
-- 2. TABELAS DE ADMINISTRAÇÃO (100% FECHADAS PARA LEITURA PÚBLICA)
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.admin_users (
  username      TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username   TEXT NOT NULL REFERENCES public.admin_users(username) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days')
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires
  ON public.admin_sessions (expires_at);

-- ───────────────────────────────────────────────────────────────────────────
-- 3. DADOS INICIAIS (LUGARES, CONFIGURAÇÕES E USUÁRIO ADMIN)
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO public.places (slug, name, short_name, category, page_url, sort_order)
VALUES
  ('praca-do-patrocinio',      'Praça do Patrocínio',                                          'Praça do Patrocínio',   'principal', 'lugares/praca-do-patrocinio/index.html',      1),
  ('praca-quirino-rodrigues',  'Praça do Abrigo (Praça Quirino Rodrigues)',                    'Praça do Abrigo',       'principal', 'lugares/praca-quirino-rodrigues/index.html',  2),
  ('boulevard-do-arco',        'Boulevard do Arco',                                            'Boulevard do Arco',     'principal', 'lugares/boulevard-do-arco/index.html',        3),
  ('coluna-da-hora',           'Praça da Coluna da Hora, Beco do Cotovelo & Colégio Santana',  'Coluna da Hora & Beco', 'principal', 'lugares/coluna-da-hora/index.html',           4),
  ('rio-acarau',               'Rio Acaraú & As Prainhas',                                     'Rio Acaraú',            'principal', 'lugares/rio-acarau/index.html',               5),
  ('cine-alvorada',            'Cine Alvorada & Cine Rangel',                                  'Cinemas de rua',        'principal', 'lugares/cine-alvorada/index.html',            6),
  ('praca-da-se',              'Praça da Sé & Centro Histórico',                               'Praça da Sé',           'principal', 'lugares/praca-da-se/index.html',              7),
  ('teatro-sao-joao',          'Teatro São João',                                              'Teatro São João',       'em-breve',  NULL,                                          8),
  ('estacao-ferroviaria',      'Estação Ferroviária',                                          'Estação Ferroviária',   'em-breve',  NULL,                                          9),
  ('igreja-do-rosario',        'Igreja do Rosário',                                            'Igreja do Rosário',     'em-breve',  NULL,                                         10),
  ('museu-dom-jose',           'Museu Dom José',                                               'Museu Dom José',        'em-breve',  NULL,                                         11),
  ('museu-do-eclipse',         'Museu do Eclipse',                                             'Museu do Eclipse',      'em-breve',  NULL,                                         12),
  ('santa-casa',               'Santa Casa de Misericórdia',                                   'Santa Casa',            'em-breve',  NULL,                                         13),
  ('estadio-do-junco',         'Estádio do Junco',                                             'Estádio do Junco',      'em-breve',  NULL,                                         14),
  ('camara-municipal',         'Palácio João Barbosa (Câmara Municipal)',                      'Câmara Municipal',      'em-breve',  NULL,                                         15),
  ('sobral-geral',             'Sobral (Lembrança geral)',                                     'Sobral em geral',       'geral',     'index.html',                                 16)
ON CONFLICT (slug) DO UPDATE
SET
  name       = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  category   = EXCLUDED.category,
  page_url   = EXCLUDED.page_url,
  sort_order = EXCLUDED.sort_order;

INSERT INTO public.site_settings (key, value)
VALUES
  ('require_moderation', 'false'),
  ('allow_new_memories', 'true'),
  ('allow_replies',      'true'),
  ('blocked_words',      ''),
  ('site_notice',        '')
ON CONFLICT (key) DO NOTHING;

-- Usuário inicial: luisaugusto / admin123 (com hash bcrypt forte; alterável no painel)
INSERT INTO public.admin_users (username, password_hash)
VALUES ('luisaugusto', crypt('admin123', gen_salt('bf', 10)))
ON CONFLICT (username) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────
-- 4. ROW LEVEL SECURITY (RLS) — SEGURANÇA EM TODAS AS TABELAS
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.places         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_likes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_likes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;

-- Limpa policies anteriores para permitir re-execução limpa do script
DROP POLICY IF EXISTS "places_public_read"         ON public.places;
DROP POLICY IF EXISTS "memories_public_read"       ON public.memories;
DROP POLICY IF EXISTS "memory_replies_public_read" ON public.memory_replies;
DROP POLICY IF EXISTS "site_settings_public_read"  ON public.site_settings;

-- Leitura pública apenas do conteúdo aprovado e público
CREATE POLICY "places_public_read"
  ON public.places FOR SELECT
  USING (true);

CREATE POLICY "memories_public_read"
  ON public.memories FOR SELECT
  USING (status = 'approved');

CREATE POLICY "memory_replies_public_read"
  ON public.memory_replies FOR SELECT
  USING (
    status = 'approved'
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_replies.memory_id AND m.status = 'approved'
    )
  );

-- Apenas configurações seguras para exibição no frontend (nunca expõe blocked_words)
CREATE POLICY "site_settings_public_read"
  ON public.site_settings FOR SELECT
  USING (key IN ('require_moderation', 'allow_new_memories', 'allow_replies', 'site_notice'));

-- NOTA: story_likes, memory_likes, admin_users e admin_sessions NÃO têm policy pública.
-- Todas as escritas e operações administrativas passam por RPCs SECURITY DEFINER validadas.

-- ───────────────────────────────────────────────────────────────────────────
-- 5. FUNÇÕES AUXILIARES INTERNAS
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public._assert_admin(p_token UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_username TEXT;
BEGIN
  IF p_token IS NULL THEN
    RAISE EXCEPTION 'Sessão administrativa ausente.';
  END IF;

  DELETE FROM public.admin_sessions WHERE expires_at <= now();

  SELECT username
    INTO v_username
    FROM public.admin_sessions
   WHERE token = p_token
     AND expires_at > now();

  IF v_username IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada. Faça login novamente.';
  END IF;

  RETURN v_username;
END;
$$;

CREATE OR REPLACE FUNCTION public._contains_blocked_word(p_text TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_raw   TEXT;
  v_word  TEXT;
  v_lower TEXT := lower(coalesce(p_text, ''));
BEGIN
  SELECT value INTO v_raw FROM public.site_settings WHERE key = 'blocked_words';
  IF v_raw IS NULL OR trim(v_raw) = '' THEN
    RETURN false;
  END IF;

  FOREACH v_word IN ARRAY string_to_array(v_raw, ',') LOOP
    v_word := lower(trim(v_word));
    IF v_word <> '' AND position(v_word IN v_lower) > 0 THEN
      RETURN true;
    END IF;
  END LOOP;

  RETURN false;
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 6. RPCs PÚBLICAS (CURTIDAS, MEMÓRIAS, RESPOSTAS, DENÚNCIAS E ESTATÍSTICAS)
-- ───────────────────────────────────────────────────────────────────────────

-- 6.1 Curtir / Descurtir uma história ("Eu também lembro disso")
CREATE OR REPLACE FUNCTION public.toggle_story_like(
  p_place_slug TEXT,
  p_visitor_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_liked BOOLEAN;
  v_count INTEGER;
BEGIN
  IF p_visitor_id IS NULL OR char_length(trim(p_visitor_id)) < 8 THEN
    RAISE EXCEPTION 'Identificador do visitante inválido.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.places WHERE slug = p_place_slug) THEN
    RAISE EXCEPTION 'Lugar não encontrado.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.story_likes
    WHERE place_slug = p_place_slug AND visitor_id = p_visitor_id
  ) THEN
    DELETE FROM public.story_likes
     WHERE place_slug = p_place_slug AND visitor_id = p_visitor_id;

    UPDATE public.places
       SET likes_count = GREATEST(0, likes_count - 1)
     WHERE slug = p_place_slug
     RETURNING likes_count INTO v_count;

    v_liked := false;
  ELSE
    INSERT INTO public.story_likes (place_slug, visitor_id)
    VALUES (p_place_slug, p_visitor_id);

    UPDATE public.places
       SET likes_count = likes_count + 1
     WHERE slug = p_place_slug
     RETURNING likes_count INTO v_count;

    v_liked := true;
  END IF;

  RETURN jsonb_build_object(
    'place_slug', p_place_slug,
    'liked', v_liked,
    'likes_count', v_count
  );
END;
$$;

-- 6.2 Curtir / Descurtir a memória de outro morador
CREATE OR REPLACE FUNCTION public.toggle_memory_like(
  p_memory_id  UUID,
  p_visitor_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_liked BOOLEAN;
  v_count INTEGER;
BEGIN
  IF p_visitor_id IS NULL OR char_length(trim(p_visitor_id)) < 8 THEN
    RAISE EXCEPTION 'Identificador do visitante inválido.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.memories WHERE id = p_memory_id AND status = 'approved') THEN
    RAISE EXCEPTION 'Memória não encontrada.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.memory_likes
    WHERE memory_id = p_memory_id AND visitor_id = p_visitor_id
  ) THEN
    DELETE FROM public.memory_likes
     WHERE memory_id = p_memory_id AND visitor_id = p_visitor_id;

    UPDATE public.memories
       SET likes_count = GREATEST(0, likes_count - 1)
     WHERE id = p_memory_id
     RETURNING likes_count INTO v_count;

    v_liked := false;
  ELSE
    INSERT INTO public.memory_likes (memory_id, visitor_id)
    VALUES (p_memory_id, p_visitor_id);

    UPDATE public.memories
       SET likes_count = likes_count + 1
     WHERE id = p_memory_id
     RETURNING likes_count INTO v_count;

    v_liked := true;
  END IF;

  RETURN jsonb_build_object(
    'memory_id', p_memory_id,
    'liked', v_liked,
    'likes_count', v_count
  );
END;
$$;

-- 6.3 Publicar uma nova memória
CREATE OR REPLACE FUNCTION public.submit_memory(
  p_place_slug  TEXT,
  p_author_name TEXT,
  p_author_info TEXT DEFAULT '',
  p_era_tag     TEXT DEFAULT '',
  p_content     TEXT DEFAULT '',
  p_visitor_id  TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_allow     TEXT;
  v_mod       TEXT;
  v_status    TEXT := 'approved';
  v_name      TEXT := left(trim(coalesce(p_author_name, '')), 80);
  v_info      TEXT := left(trim(coalesce(p_author_info, '')), 80);
  v_era       TEXT := left(trim(coalesce(p_era_tag, '')), 40);
  v_content   TEXT := left(trim(coalesce(p_content, '')), 1200);
  v_flagged   BOOLEAN := false;
  v_row       public.memories;
BEGIN
  SELECT value INTO v_allow FROM public.site_settings WHERE key = 'allow_new_memories';
  IF v_allow = 'false' THEN
    RAISE EXCEPTION 'O envio de novas memórias está temporariamente pausado pela equipe.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.places WHERE slug = p_place_slug) THEN
    p_place_slug := 'sobral-geral';
  END IF;

  IF char_length(v_name) < 1 THEN
    RAISE EXCEPTION 'Informe seu nome ou apelido.';
  END IF;

  IF char_length(v_content) < 3 THEN
    RAISE EXCEPTION 'Escreva um pedacinho da sua lembrança antes de publicar.';
  END IF;

  SELECT value INTO v_mod FROM public.site_settings WHERE key = 'require_moderation';
  v_flagged := public._contains_blocked_word(v_name || ' ' || v_info || ' ' || v_content);

  IF v_mod = 'true' OR v_flagged THEN
    v_status := 'pending';
  END IF;

  INSERT INTO public.memories (
    place_slug, author_name, author_info, era_tag, content, visitor_id, status
  )
  VALUES (
    p_place_slug, v_name, v_info, v_era, v_content, coalesce(p_visitor_id, ''), v_status
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id',          v_row.id,
    'place_slug',  v_row.place_slug,
    'author_name', v_row.author_name,
    'author_info', v_row.author_info,
    'era_tag',     v_row.era_tag,
    'content',     v_row.content,
    'likes_count', v_row.likes_count,
    'status',      v_row.status,
    'is_featured', v_row.is_featured,
    'created_at',  v_row.created_at
  );
END;
$$;

-- 6.4 Responder à memória de outro morador
CREATE OR REPLACE FUNCTION public.submit_reply(
  p_memory_id   UUID,
  p_author_name TEXT,
  p_author_info TEXT DEFAULT '',
  p_content     TEXT DEFAULT '',
  p_visitor_id  TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_allow   TEXT;
  v_name    TEXT := left(trim(coalesce(p_author_name, '')), 80);
  v_info    TEXT := left(trim(coalesce(p_author_info, '')), 80);
  v_content TEXT := left(trim(coalesce(p_content, '')), 600);
  v_status  TEXT := 'approved';
  v_row     public.memory_replies;
BEGIN
  SELECT value INTO v_allow FROM public.site_settings WHERE key = 'allow_replies';
  IF v_allow = 'false' THEN
    RAISE EXCEPTION 'As respostas estão temporariamente desativadas.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.memories WHERE id = p_memory_id AND status = 'approved') THEN
    RAISE EXCEPTION 'Memória não encontrada.';
  END IF;

  IF char_length(v_name) < 1 THEN
    RAISE EXCEPTION 'Informe seu nome ou apelido.';
  END IF;

  IF char_length(v_content) < 2 THEN
    RAISE EXCEPTION 'Escreva sua resposta antes de enviar.';
  END IF;

  IF public._contains_blocked_word(v_name || ' ' || v_info || ' ' || v_content) THEN
    v_status := 'hidden';
  END IF;

  INSERT INTO public.memory_replies (
    memory_id, author_name, author_info, content, visitor_id, status
  )
  VALUES (
    p_memory_id, v_name, v_info, v_content, coalesce(p_visitor_id, ''), v_status
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id',            v_row.id,
    'memory_id',     v_row.memory_id,
    'author_name',   v_row.author_name,
    'author_info',   v_row.author_info,
    'content',       v_row.content,
    'is_team_reply', v_row.is_team_reply,
    'status',        v_row.status,
    'created_at',    v_row.created_at
  );
END;
$$;

-- 6.5 Denunciar memória imprópria (envia alerta para o painel admin)
CREATE OR REPLACE FUNCTION public.report_memory(p_memory_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_reports INTEGER;
BEGIN
  UPDATE public.memories
     SET reports_count = reports_count + 1
   WHERE id = p_memory_id
     AND status = 'approved'
   RETURNING reports_count INTO v_reports;

  IF v_reports IS NULL THEN
    RAISE EXCEPTION 'Memória não encontrada.';
  END IF;

  RETURN jsonb_build_object('memory_id', p_memory_id, 'reports_count', v_reports);
END;
$$;

-- 6.6 Buscar estatísticas e estado do visitante (1 chamada leve por página!)
CREATE OR REPLACE FUNCTION public.get_public_overview(p_visitor_id TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_places        JSONB;
  v_liked_stories JSONB;
  v_liked_mems    JSONB;
  v_settings      JSONB;
  v_total_likes   INTEGER;
  v_total_mems    INTEGER;
  v_total_replies INTEGER;
BEGIN
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'slug',           p.slug,
      'name',           p.name,
      'short_name',     p.short_name,
      'category',       p.category,
      'page_url',       p.page_url,
      'likes_count',    p.likes_count,
      'memories_count', (
        SELECT count(*) FROM public.memories m
        WHERE m.place_slug = p.slug AND m.status = 'approved'
      )
    ) ORDER BY p.sort_order ASC
  ), '[]'::jsonb)
  INTO v_places
  FROM public.places p;

  SELECT coalesce(jsonb_agg(place_slug), '[]'::jsonb)
    INTO v_liked_stories
    FROM public.story_likes
   WHERE visitor_id = coalesce(p_visitor_id, '') AND p_visitor_id <> '';

  SELECT coalesce(jsonb_agg(memory_id), '[]'::jsonb)
    INTO v_liked_mems
    FROM public.memory_likes
   WHERE visitor_id = coalesce(p_visitor_id, '') AND p_visitor_id <> '';

  SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    INTO v_settings
    FROM public.site_settings
   WHERE key IN ('require_moderation', 'allow_new_memories', 'allow_replies', 'site_notice');

  SELECT coalesce(sum(likes_count), 0) INTO v_total_likes FROM public.places;
  SELECT count(*) INTO v_total_mems FROM public.memories WHERE status = 'approved';
  SELECT count(*) INTO v_total_replies FROM public.memory_replies WHERE status = 'approved';

  RETURN jsonb_build_object(
    'places',         v_places,
    'liked_stories',  v_liked_stories,
    'liked_memories', v_liked_mems,
    'settings',       v_settings,
    'totals', jsonb_build_object(
      'story_likes', v_total_likes,
      'memories',    v_total_mems,
      'replies',     v_total_replies
    )
  );
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 7. RPCs ADMINISTRATIVAS (PROTEGIDAS POR LOGIN BCRYPT + TOKEN DE SESSÃO)
-- ───────────────────────────────────────────────────────────────────────────

-- 7.1 Login do administrador
CREATE OR REPLACE FUNCTION public.admin_login(
  p_username TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user    public.admin_users;
  v_session public.admin_sessions;
BEGIN
  SELECT *
    INTO v_user
    FROM public.admin_users
   WHERE username = lower(trim(coalesce(p_username, '')));

  IF v_user.username IS NULL OR v_user.password_hash <> crypt(coalesce(p_password, ''), v_user.password_hash) THEN
    RAISE EXCEPTION 'Usuário ou senha incorretos.';
  END IF;

  DELETE FROM public.admin_sessions WHERE expires_at <= now();

  INSERT INTO public.admin_sessions (username, expires_at)
  VALUES (v_user.username, now() + INTERVAL '7 days')
  RETURNING * INTO v_session;

  RETURN jsonb_build_object(
    'token',      v_session.token,
    'username',   v_session.username,
    'expires_at', v_session.expires_at
  );
END;
$$;

-- 7.2 Logout
CREATE OR REPLACE FUNCTION public.admin_logout(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.admin_sessions WHERE token = p_token;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 7.3 Painel completo (todas as memórias, respostas, lugares, curtidas e configurações)
CREATE OR REPLACE FUNCTION public.admin_dashboard(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user     TEXT;
  v_places   JSONB;
  v_memories JSONB;
  v_replies  JSONB;
  v_settings JSONB;
BEGIN
  v_user := public._assert_admin(p_token);

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'slug',           p.slug,
      'name',           p.name,
      'short_name',     p.short_name,
      'category',       p.category,
      'likes_count',    p.likes_count,
      'memories_count', (SELECT count(*) FROM public.memories m WHERE m.place_slug = p.slug),
      'approved_count', (SELECT count(*) FROM public.memories m WHERE m.place_slug = p.slug AND m.status = 'approved')
    ) ORDER BY p.sort_order ASC
  ), '[]'::jsonb)
  INTO v_places
  FROM public.places p;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id',            m.id,
      'place_slug',    m.place_slug,
      'author_name',   m.author_name,
      'author_info',   m.author_info,
      'era_tag',       m.era_tag,
      'content',       m.content,
      'likes_count',   m.likes_count,
      'status',        m.status,
      'is_featured',   m.is_featured,
      'reports_count', m.reports_count,
      'created_at',    m.created_at,
      'updated_at',    m.updated_at
    ) ORDER BY m.created_at DESC
  ), '[]'::jsonb)
  INTO v_memories
  FROM public.memories m;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id',            r.id,
      'memory_id',     r.memory_id,
      'author_name',   r.author_name,
      'author_info',   r.author_info,
      'content',       r.content,
      'is_team_reply', r.is_team_reply,
      'status',        r.status,
      'created_at',    r.created_at
    ) ORDER BY r.created_at ASC
  ), '[]'::jsonb)
  INTO v_replies
  FROM public.memory_replies r;

  SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    INTO v_settings
    FROM public.site_settings;

  RETURN jsonb_build_object(
    'username', v_user,
    'places',   v_places,
    'memories', v_memories,
    'replies',  v_replies,
    'settings', v_settings
  );
END;
$$;

-- 7.4 Editar / Aprovar / Ocultar / Fixar / Mover memória
CREATE OR REPLACE FUNCTION public.admin_update_memory(
  p_token       UUID,
  p_id          UUID,
  p_status      TEXT    DEFAULT NULL,
  p_is_featured BOOLEAN DEFAULT NULL,
  p_place_slug  TEXT    DEFAULT NULL,
  p_author_name TEXT    DEFAULT NULL,
  p_author_info TEXT    DEFAULT NULL,
  p_era_tag     TEXT    DEFAULT NULL,
  p_content     TEXT    DEFAULT NULL,
  p_clear_reports BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.memories;
BEGIN
  PERFORM public._assert_admin(p_token);

  UPDATE public.memories
     SET status        = coalesce(p_status, status),
         is_featured   = coalesce(p_is_featured, is_featured),
         place_slug    = coalesce(p_place_slug, place_slug),
         author_name   = CASE WHEN p_author_name IS NOT NULL THEN left(trim(p_author_name), 80) ELSE author_name END,
         author_info   = CASE WHEN p_author_info IS NOT NULL THEN left(trim(p_author_info), 80) ELSE author_info END,
         era_tag       = CASE WHEN p_era_tag IS NOT NULL THEN left(trim(p_era_tag), 40) ELSE era_tag END,
         content       = CASE WHEN p_content IS NOT NULL THEN left(trim(p_content), 1200) ELSE content END,
         reports_count = CASE WHEN p_clear_reports THEN 0 ELSE reports_count END,
         updated_at    = now()
   WHERE id = p_id
   RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Memória não encontrada.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

-- 7.5 Apagar memória permanentemente (cascateia respostas e curtidas)
CREATE OR REPLACE FUNCTION public.admin_delete_memory(
  p_token UUID,
  p_id    UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._assert_admin(p_token);
  DELETE FROM public.memories WHERE id = p_id;
  RETURN jsonb_build_object('ok', true, 'deleted_id', p_id);
END;
$$;

-- 7.6 Responder como Equipe Oficial
CREATE OR REPLACE FUNCTION public.admin_reply_as_team(
  p_token       UUID,
  p_memory_id   UUID,
  p_content     TEXT,
  p_author_name TEXT DEFAULT 'Equipe Sobral Memória'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.memory_replies;
BEGIN
  PERFORM public._assert_admin(p_token);

  INSERT INTO public.memory_replies (
    memory_id, author_name, author_info, content, is_team_reply, status
  )
  VALUES (
    p_memory_id,
    left(trim(coalesce(nullif(p_author_name, ''), 'Equipe Sobral Memória')), 80),
    'Extensão de Arquitetura · FLF',
    left(trim(coalesce(p_content, '')), 600),
    true,
    'approved'
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

-- 7.7 Apagar ou alterar status de resposta
CREATE OR REPLACE FUNCTION public.admin_delete_reply(
  p_token UUID,
  p_id    UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._assert_admin(p_token);
  DELETE FROM public.memory_replies WHERE id = p_id;
  RETURN jsonb_build_object('ok', true, 'deleted_id', p_id);
END;
$$;

-- 7.8 Ajustar contador de curtidas ("Eu também lembro disso") de uma história
CREATE OR REPLACE FUNCTION public.admin_set_story_likes(
  p_token      UUID,
  p_place_slug TEXT,
  p_count      INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_new INTEGER := GREATEST(0, coalesce(p_count, 0));
BEGIN
  PERFORM public._assert_admin(p_token);

  UPDATE public.places
     SET likes_count = v_new
   WHERE slug = p_place_slug;

  IF v_new = 0 THEN
    DELETE FROM public.story_likes WHERE place_slug = p_place_slug;
  END IF;

  RETURN jsonb_build_object('place_slug', p_place_slug, 'likes_count', v_new);
END;
$$;

-- 7.9 Atualizar configurações globais do site
CREATE OR REPLACE FUNCTION public.admin_update_settings(
  p_token    UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_key TEXT;
  v_val TEXT;
BEGIN
  PERFORM public._assert_admin(p_token);

  FOR v_key, v_val IN SELECT * FROM jsonb_each_text(p_settings) LOOP
    IF v_key IN ('require_moderation', 'allow_new_memories', 'allow_replies', 'blocked_words', 'site_notice') THEN
      INSERT INTO public.site_settings (key, value, updated_at)
      VALUES (v_key, coalesce(v_val, ''), now())
      ON CONFLICT (key) DO UPDATE
      SET value = EXCLUDED.value, updated_at = now();
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 7.10 Alterar senha do administrador
CREATE OR REPLACE FUNCTION public.admin_change_password(
  p_token            UUID,
  p_current_password TEXT,
  p_new_password     TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_username TEXT;
  v_user     public.admin_users;
BEGIN
  v_username := public._assert_admin(p_token);

  IF char_length(coalesce(p_new_password, '')) < 6 THEN
    RAISE EXCEPTION 'A nova senha precisa ter pelo menos 6 caracteres.';
  END IF;

  SELECT * INTO v_user FROM public.admin_users WHERE username = v_username;
  IF v_user.password_hash <> crypt(coalesce(p_current_password, ''), v_user.password_hash) THEN
    RAISE EXCEPTION 'A senha atual informada está incorreta.';
  END IF;

  UPDATE public.admin_users
     SET password_hash = crypt(p_new_password, gen_salt('bf', 10)),
         updated_at    = now()
   WHERE username = v_username;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 8. PERMISSÕES DE EXECUÇÃO PARA A CHAVE PUBLISHABLE (ANON)
-- ───────────────────────────────────────────────────────────────────────────

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.places, public.memories, public.memory_replies, public.site_settings TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.toggle_story_like(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_memory_like(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_memory(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_reply(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_memory(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_overview(TEXT) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_logout(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_memory(UUID, UUID, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_memory(UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reply_as_team(UUID, UUID, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_reply(UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_story_likes(UUID, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_settings(UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_password(UUID, TEXT, TEXT) TO anon, authenticated;
