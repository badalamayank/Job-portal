import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { useMyCompanies } from '../../api/hooks';
import type { ManagedJob, MyCompany } from '../../api/types';
import { Empty, Load } from '../../ui/states';
import { JobRow } from '../jobs/JobRow';

export function RecruiterHome() {
  const companies = useMyCompanies();
  const [params, setParams] = useSearchParams();
  return (
    <div className="page">
      <title>Hiring | Openings</title>
      <Load query={companies}>
        {(list) => {
          const company = list.find((c) => c.id === params.get('company')) ?? list[0];
          if (!company) return <Navigate to="/recruiter/companies/new" replace />;
          return (
            <>
              {list.length > 1 && (
                <label className="filter company-picker"><span>Company</span>
                  <select value={company.id} onChange={(e) => setParams({ company: e.target.value })}>
                    {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              )}
              <CompanyJobs company={company} />
              <p><Link to="/recruiter/companies/new">Add another company</Link></p>
            </>
          );
        }}
      </Load>
    </div>
  );
}

function CompanyJobs({ company }: { company: MyCompany }) {
  const jobs = useQuery({ queryKey: ['company-jobs', company.id], queryFn: () => api.get<ManagedJob[]>(`/companies/${company.id}/jobs`) });
  return (
    <>
      <div className="page-head">
        <h1>{company.name}</h1>
        <div className="actions">
          <Link to={`/recruiter/companies/${company.id}`} className="button button-quiet">Company and team</Link>
          <Link to={`/recruiter/companies/${company.id}/jobs/new`} className="button">Post a job</Link>
        </div>
      </div>
      <Load query={jobs}>
        {(list) => list.length ? (
          <ul className="rows">
            {list.map((job) => (
              <JobRow key={job.id} job={job} to={job.status === 'draft' ? `/recruiter/jobs/${job.id}/edit` : `/recruiter/jobs/${job.id}`}>
                {job.status !== 'draft' && <span>{job.applicationCount} {job.applicationCount === 1 ? 'applicant' : 'applicants'}</span>}
                {job.newCount > 0 && <span className="tag tag-new">{job.newCount} new</span>}
              </JobRow>
            ))}
          </ul>
        ) : <Empty title="No jobs yet"><p>Write your first job. It stays a draft until you publish it.</p></Empty>}
      </Load>
    </>
  );
}
