-- Up Migration
CREATE TYPE application_status AS ENUM
  ('applied', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn');

CREATE TABLE resumes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES candidate_profiles ON DELETE CASCADE,
  file_name    text NOT NULL,
  storage_key  text NOT NULL UNIQUE,
  mime_type    text NOT NULL CHECK (mime_type IN (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes   integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880), -- 5 MB
  is_default   boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz, -- soft delete: past applications still point here
  CONSTRAINT resumes_id_candidate_key UNIQUE (id, candidate_id)
);
CREATE INDEX resumes_candidate_idx ON resumes (candidate_id);
CREATE UNIQUE INDEX resumes_one_default_idx ON resumes (candidate_id)
  WHERE is_default AND deleted_at IS NULL;

CREATE TABLE applications (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES candidate_profiles ON DELETE CASCADE,
  resume_id    uuid NOT NULL,
  cover_letter text CHECK (length(cover_letter) <= 5000),
  status       application_status NOT NULL DEFAULT 'applied',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT applications_one_per_job UNIQUE (job_id, candidate_id),
  -- Composite key: you can only apply with your own resume. NO ACTION blocks
  -- deleting a submitted resume but still lets a whole account be deleted.
  CONSTRAINT applications_own_resume FOREIGN KEY (resume_id, candidate_id)
    REFERENCES resumes (id, candidate_id) ON DELETE NO ACTION
);
CREATE INDEX applications_job_status_idx ON applications (job_id, status, created_at DESC);
CREATE INDEX applications_candidate_idx ON applications (candidate_id, created_at DESC);
CREATE INDEX applications_resume_idx ON applications (resume_id);

CREATE TABLE application_status_history (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id uuid NOT NULL REFERENCES applications ON DELETE CASCADE,
  from_status    application_status, -- NULL for the first entry
  to_status      application_status NOT NULL,
  changed_by     uuid REFERENCES users ON DELETE SET NULL,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT history_status_changes CHECK (from_status <> to_status)
);
CREATE INDEX history_application_idx ON application_status_history (application_id, id);
CREATE INDEX history_changed_by_idx ON application_status_history (changed_by);

CREATE TABLE saved_jobs (
  candidate_id uuid NOT NULL REFERENCES candidate_profiles ON DELETE CASCADE,
  job_id       uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (candidate_id, job_id)
);
CREATE INDEX saved_jobs_job_idx ON saved_jobs (job_id);

CREATE TRIGGER applications_updated_at BEFORE UPDATE ON applications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE saved_jobs, application_status_history, applications, resumes;
DROP TYPE application_status;
