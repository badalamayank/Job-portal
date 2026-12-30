import { pool, transaction, type Db } from '../../db/pool.js';
import { AppError, badRequest, forbidden, notFound } from '../../http/errors.js';
import * as repo from './companies.repository.js';
import type { CompanyBody, CompanyPatch } from './companies.schemas.js';

/** Outsiders get "not found", so they cannot tell which companies or jobs exist. */
export async function requireMember(db: Db, companyId: string, userId: string, what = 'Company') {
  const membership = await repo.findMembership(db, companyId, userId);
  if (!membership) throw notFound(what);
  return membership.memberRole;
}

async function requireOwner(companyId: string, userId: string) {
  if ((await requireMember(pool, companyId, userId)) !== 'owner') throw forbidden('Only the company owner can do this.');
}

export const create = (userId: string, input: CompanyBody) =>
  transaction(async (db) => {
    const company = await repo.insertCompany(db, input);
    await repo.insertMember(db, company.id, userId, 'owner');
    return { ...company, memberRole: 'owner' as const };
  });

export async function update(userId: string, companyId: string, patch: CompanyPatch) {
  await requireOwner(companyId, userId);
  return repo.updateCompany(pool, companyId, patch);
}

export async function getBySlug(slug: string) {
  const company = await repo.findBySlug(pool, slug);
  if (!company) throw notFound('Company');
  return company;
}

export const listMine = (userId: string) => repo.listForUser(pool, userId);

export async function listMembers(userId: string, companyId: string) {
  await requireMember(pool, companyId, userId);
  return repo.listMembers(pool, companyId);
}

export async function addMember(userId: string, companyId: string, email: string) {
  await requireOwner(companyId, userId);
  const recruiter = await repo.findRecruiterByEmail(pool, email);
  if (!recruiter) throw new AppError(404, 'recruiter_not_found', 'No recruiter account uses this email. Ask them to sign up first.');
  await repo.insertMember(pool, companyId, recruiter.id, 'recruiter');
  return repo.listMembers(pool, companyId);
}

export async function removeMember(userId: string, companyId: string, memberId: string) {
  await requireOwner(companyId, userId);
  if (memberId === userId) throw badRequest('owner_cannot_leave', 'The owner cannot be removed.');
  await repo.deleteMember(pool, companyId, memberId);
}
