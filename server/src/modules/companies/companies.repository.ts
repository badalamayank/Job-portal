import { assignments, many, maybeOne, one, type Db } from '../../db/pool.js';
import type { Company, CompanyBody, CompanyPatch, Member, MyCompany } from './companies.schemas.js';

const COMPANY = 'c.id, c.name, c.slug, c.description, c.website, c.location';

export const insertCompany = (db: Db, c: CompanyBody) =>
  one<Company>(db,
    `INSERT INTO companies AS c (name, slug, description, website, location) VALUES ($1, $2, $3, $4, $5) RETURNING ${COMPANY}`,
    [c.name, c.slug, c.description ?? null, c.website ?? null, c.location ?? null]);

export const updateCompany = (db: Db, id: string, patch: CompanyPatch) => {
  const { name, description, website, location } = patch;
  const set = assignments({ name, description, website, location }, 2);
  return one<Company>(db,
    `UPDATE companies c SET ${set.sql || 'updated_at = now()'} WHERE c.id = $1 RETURNING ${COMPANY}`, [id, ...set.values]);
};

export const findBySlug = (db: Db, slug: string) =>
  maybeOne<Company>(db, `SELECT ${COMPANY} FROM companies c WHERE c.slug = $1`, [slug]);

export const listForUser = (db: Db, userId: string) =>
  many<MyCompany>(db,
    `SELECT ${COMPANY}, m.member_role AS "memberRole" FROM company_members m JOIN companies c ON c.id = m.company_id
     WHERE m.user_id = $1 ORDER BY c.name`, [userId]);

export const findMembership = (db: Db, companyId: string, userId: string) =>
  maybeOne<{ memberRole: 'owner' | 'recruiter' }>(db,
    'SELECT member_role AS "memberRole" FROM company_members WHERE company_id = $1 AND user_id = $2', [companyId, userId]);

export const insertMember = (db: Db, companyId: string, userId: string, role: 'owner' | 'recruiter') =>
  db.query('INSERT INTO company_members (company_id, user_id, member_role) VALUES ($1, $2, $3)', [companyId, userId, role]);

export const deleteMember = (db: Db, companyId: string, userId: string) =>
  db.query('DELETE FROM company_members WHERE company_id = $1 AND user_id = $2', [companyId, userId]);

export const listMembers = (db: Db, companyId: string) =>
  many<Member>(db,
    `SELECT u.id AS "userId", u.full_name AS "fullName", u.email, m.member_role AS "memberRole", m.created_at AS "createdAt"
     FROM company_members m JOIN users u ON u.id = m.user_id
     WHERE m.company_id = $1 ORDER BY m.member_role, u.full_name`, [companyId]);

export const findRecruiterByEmail = (db: Db, email: string) =>
  maybeOne<{ id: string }>(db, `SELECT id FROM users WHERE email = $1 AND role = 'recruiter' AND is_active`, [email]);
