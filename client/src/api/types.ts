// Types come straight from the server's validation schemas, so the two sides cannot disagree.
// These are type-only imports: no server code reaches the browser.
export type { AdminUser, Stats } from '../../../server/src/modules/admin/admin.schemas';
export type {
  Applicant, ApplicationDetail, ApplicationStatus, MyApplication, StatusCounts,
} from '../../../server/src/modules/applications/applications.schemas';
export type { Session, User } from '../../../server/src/modules/auth/auth.schemas';
export type { Profile } from '../../../server/src/modules/candidates/candidates.schemas';
export type { Company, Member, MyCompany } from '../../../server/src/modules/companies/companies.schemas';
export type { JobBody, JobDetail, JobSummary, ManagedJob } from '../../../server/src/modules/jobs/jobs.schemas';
export type { Resume } from '../../../server/src/modules/resumes/resumes.schemas';

export interface Page<T> { items: T[]; nextCursor: string | null }
