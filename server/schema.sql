-- Clipmint data model: sources (videos), clips, AI outputs and exports.

CREATE TABLE IF NOT EXISTS sources (
  id BIGSERIAL PRIMARY KEY,
  fingerprint TEXT NOT NULL UNIQUE,       -- file name | size | last modified
  file_name TEXT NOT NULL,
  file_size BIGINT,
  last_modified BIGINT,
  duration_s DOUBLE PRECISION,
  language TEXT,
  provider TEXT,
  model TEXT,
  transcript JSONB,                        -- { segments: [...], silences: [[a, b], ...] }
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clips (
  id BIGSERIAL PRIMARY KEY,
  source_id BIGINT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,                 -- id used by the web app (e.g. c0, m17...)
  title TEXT,
  hook_text TEXT,
  start_s DOUBLE PRECISION,
  end_s DOUBLE PRECISION,
  score INT,
  why TEXT,
  caption TEXT,
  hashtags JSONB NOT NULL DEFAULT '[]'::jsonb,
  keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  emojis JSONB NOT NULL DEFAULT '[]'::jsonb,
  sub_scores JSONB,                        -- { Hook, Flow, Value, Trend }
  ai JSONB,                                -- AI clip pick: scores, evidence, weaknesses
  coaching JSONB,                          -- AI coach: tips, hooks, trim, platform copy
  research JSONB,                          -- AI research: trend, comparables, sources
  translation JSONB,                       -- { language, lines }
  edits JSONB NOT NULL DEFAULT '{}'::jsonb,   -- per-word caption edits
  style JSONB,                             -- editor settings
  segments JSONB,                          -- timeline pieces
  overlays JSONB,                          -- elements / overlays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, client_id)
);

CREATE TABLE IF NOT EXISTS ai_outputs (
  id BIGSERIAL PRIMARY KEY,
  source_id BIGINT REFERENCES sources(id) ON DELETE CASCADE,
  clip_id BIGINT REFERENCES clips(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- clip_pick | coach | translation | research
  provider TEXT,
  model TEXT,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exports (
  id BIGSERIAL PRIMARY KEY,
  clip_id BIGINT NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
  file_name TEXT,
  format TEXT,
  aspect TEXT,
  width INT,
  height INT,
  size_bytes BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clips_source_idx ON clips (source_id);
CREATE INDEX IF NOT EXISTS ai_outputs_clip_idx ON ai_outputs (clip_id);
CREATE INDEX IF NOT EXISTS ai_outputs_source_idx ON ai_outputs (source_id);
CREATE INDEX IF NOT EXISTS ai_outputs_kind_idx ON ai_outputs (kind);
CREATE INDEX IF NOT EXISTS exports_clip_idx ON exports (clip_id);
