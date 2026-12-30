import { adminRoutes } from './modules/admin/admin.routes.js';
import { applicationRoutes } from './modules/applications/applications.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { candidateRoutes } from './modules/candidates/candidates.routes.js';
import { companyRoutes } from './modules/companies/companies.routes.js';
import { jobRoutes } from './modules/jobs/jobs.routes.js';
import { resumeRoutes } from './modules/resumes/resumes.routes.js';

export const routeGroups = {
  Auth: authRoutes,
  Jobs: jobRoutes,
  Applications: applicationRoutes,
  Resumes: resumeRoutes,
  Candidate: candidateRoutes,
  Companies: companyRoutes,
  Admin: adminRoutes,
};
