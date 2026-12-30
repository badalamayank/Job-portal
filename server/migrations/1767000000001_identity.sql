-- Up Migration
CREATE TYPE user_role AS ENUM ('candidate', 'recruiter', 'admin');
CREATE TYPE company_member_role AS ENUM ('owner', 'recruiter');

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name     text NOT NULL,
  role          user_role NOT NULL,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- Stored lowercase so "A@x.com" and "a@x.com" cannot both register.
  CONSTRAINT users_email_format CHECK (email = lower(email) AND email LIKE '_%@_%'),
  CONSTRAINT users_full_name_not_blank CHECK (btrim(full_name) <> ''),
  -- Target for the role-checking foreign keys below.
  CONSTRAINT users_id_role_key UNIQUE (id, role)
);

CREATE TABLE candidate_profiles (
  user_id          uuid PRIMARY KEY,
  -- Always 'candidate'. With the composite key, a recruiter cannot own a profile.
  user_role        user_role NOT NULL DEFAULT 'candidate' CHECK (user_role = 'candidate'),
  headline         text,
  bio              text,
  location         text,
  experience_years smallint NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 60),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, user_role) REFERENCES users (id, role) ON DELETE CASCADE
);

CREATE TABLE companies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (btrim(name) <> ''),
  slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  website     text CHECK (website ~ '^https?://'),
  location    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_members (
  company_id  uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  user_id     uuid NOT NULL,
  user_role   user_role NOT NULL DEFAULT 'recruiter' CHECK (user_role = 'recruiter'),
  member_role company_member_role NOT NULL DEFAULT 'recruiter',
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id),
  FOREIGN KEY (user_id, user_role) REFERENCES users (id, role) ON DELETE CASCADE
);
CREATE INDEX company_members_user_idx ON company_members (user_id);

CREATE TABLE refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  -- Every token rotated from one login shares a family, so reuse of an old
  -- token can revoke the whole chain.
  family_id  uuid NOT NULL,
  token_hash text NOT NULL UNIQUE, -- never the raw token
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refresh_tokens_expiry CHECK (expires_at > created_at)
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER candidate_profiles_updated_at BEFORE UPDATE ON candidate_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER companies_updated_at BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE refresh_tokens, company_members, companies, candidate_profiles, users;
DROP FUNCTION set_updated_at();
DROP TYPE company_member_role, user_role;
