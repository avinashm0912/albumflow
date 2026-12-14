-- Idempotent schema: safe to run on every startup
CREATE SEQUENCE IF NOT EXISTS project_seq START 1;

CREATE TABLE IF NOT EXISTS projects (
  id           TEXT PRIMARY KEY DEFAULT ('P' || lpad(nextval('project_seq')::text, 3, '0')),
  name         TEXT      NOT NULL,
  client       TEXT      NOT NULL,
  company      TEXT      NOT NULL DEFAULT '—',
  photographer TEXT      NOT NULL DEFAULT '—',
  wedding_date DATE      NOT NULL,
  location     TEXT      NOT NULL DEFAULT '—',
  album_type   TEXT      NOT NULL DEFAULT '30x30 cm Premium',
  qty          INT       NOT NULL DEFAULT 1 CHECK (qty BETWEEN 1 AND 20),
  notes        TEXT      NOT NULL DEFAULT '',
  stage        SMALLINT  NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 7),
  created_at   DATE      NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS stage_history (
  id           SERIAL PRIMARY KEY,
  project_id   TEXT     NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage        SMALLINT NOT NULL CHECK (stage BETWEEN 1 AND 7),
  completed_on DATE,
  actor        TEXT,
  note         TEXT     NOT NULL DEFAULT '',
  UNIQUE (project_id, stage)
);

CREATE INDEX IF NOT EXISTS idx_history_project ON stage_history(project_id);
CREATE INDEX IF NOT EXISTS idx_projects_stage  ON projects(stage);
