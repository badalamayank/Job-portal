-- Up Migration
CREATE TYPE job_status AS ENUM ('draft', 'open', 'closed');
CREATE TYPE employment_type AS ENUM ('full_time', 'part_time', 'contract', 'internship');
CREATE TYPE work_mode AS ENUM ('onsite', 'hybrid', 'remote');

CREATE TABLE jobs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  created_by      uuid REFERENCES users ON DELETE SET NULL, -- the job outlives the recruiter
  title           text NOT NULL CHECK (btrim(title) <> ''),
  description     text NOT NULL,
  location        text,
  employment_type employment_type NOT NULL,
  work_mode       work_mode NOT NULL,
  min_experience  smallint NOT NULL DEFAULT 0 CHECK (min_experience BETWEEN 0 AND 60),
  salary_min      integer CHECK (salary_min >= 0), -- per year, whole currency units
  salary_max      integer CHECK (salary_max >= 0),
  salary_currency text NOT NULL DEFAULT 'INR' CHECK (salary_currency ~ '^[A-Z]{3}$'),
  status          job_status NOT NULL DEFAULT 'draft',
  published_at    timestamptz,
  expires_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- Title matches rank above description matches.
  search_vector   tsvector NOT NULL GENERATED ALWAYS AS (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', description), 'B')
  ) STORED,
  CONSTRAINT jobs_salary_range CHECK (salary_max >= salary_min),
  CONSTRAINT jobs_open_is_published CHECK (status <> 'open' OR published_at IS NOT NULL),
  CONSTRAINT jobs_expiry CHECK (expires_at > published_at)
);
CREATE INDEX jobs_company_idx ON jobs (company_id, created_at DESC);
CREATE INDEX jobs_created_by_idx ON jobs (created_by);
CREATE INDEX jobs_search_idx ON jobs USING gin (search_vector);
-- Public feed: open jobs, newest first. id breaks ties for cursor pagination.
CREATE INDEX jobs_open_feed_idx ON jobs (published_at DESC, id DESC) WHERE status = 'open';

CREATE TABLE skills (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (btrim(name) <> '')
);
CREATE UNIQUE INDEX skills_name_key ON skills (lower(name));

CREATE TABLE job_skills (
  job_id      uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
  skill_id    integer NOT NULL REFERENCES skills ON DELETE RESTRICT,
  is_required boolean NOT NULL DEFAULT true,
  PRIMARY KEY (job_id, skill_id)
);
CREATE INDEX job_skills_skill_idx ON job_skills (skill_id);

CREATE TRIGGER jobs_updated_at BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE job_skills, skills, jobs;
DROP TYPE work_mode, employment_type, job_status;
