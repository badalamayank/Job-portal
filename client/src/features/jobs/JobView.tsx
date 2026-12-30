import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { useAction } from '../../api/hooks';
import type { JobDetail, JobSummary } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { date, EMPLOYMENT_TYPES, experience, salary, WORK_MODES } from '../../ui/format';
import { Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';
import { ApplyPanel } from './ApplyPanel';

function SaveButton({ job }: { job: JobDetail }) {
  const toast = useToast();
  const saved = useQuery({ queryKey: ['saved'], queryFn: () => api.get<JobSummary[]>('/saved-jobs') });
  const isSaved = saved.data?.some((j) => j.id === job.id);
  const toggle = useAction(() => isSaved ? api.delete(`/saved-jobs/${job.id}`) : api.put(`/saved-jobs/${job.id}`), [['saved']]);
  return (
    <button type="button" className="button button-quiet" disabled={!saved.data || toggle.isPending}
      onClick={() => toggle.mutate(undefined, { onSuccess: () => toast(isSaved ? 'Job removed from saved' : 'Job saved'), onError: (e) => toast(e.message) })}>
      {isSaved ? 'Remove from saved' : 'Save job'}
    </button>
  );
}

function AdminClose({ job }: { job: JobDetail }) {
  const toast = useToast();
  const close = useAction(() => api.post(`/admin/jobs/${job.id}/close`), [['jobs'], ['admin']]);
  if (job.status !== 'open') return null;
  return (
    <>
      <button type="button" className="button button-bad" disabled={close.isPending}
        onClick={() => confirm(`Close "${job.title}"? It will leave search and stop accepting applications.`) && close.mutate(undefined, { onSuccess: () => toast('Job closed') })}>
        Close job
      </button>
      {close.error && <Failure error={close.error} />}
    </>
  );
}

export function JobView({ id, heading: Heading = 'h1' }: { id: string; heading?: 'h1' | 'h2' }) {
  const { user } = useAuth();
  const query = useQuery({ queryKey: ['jobs', 'detail', id], queryFn: () => api.get<JobDetail>(`/jobs/${id}`) });
  return (
    <Load query={query}>
      {(job) => (
        <article className="job">
          <header>
            <Heading>{job.title}</Heading>
            <p className="job-company"><Link to={`/companies/${job.company.slug}`}>{job.company.name}</Link>{job.location && `, ${job.location}`}</p>
          </header>
          <dl className="job-facts">
            <div><dt>Salary</dt><dd>{salary(job)}</dd></div>
            <div><dt>Experience</dt><dd>{experience(job.minExperience)}</dd></div>
            <div><dt>Work mode</dt><dd>{WORK_MODES[job.workMode]}</dd></div>
            <div><dt>Type</dt><dd>{EMPLOYMENT_TYPES[job.employmentType]}</dd></div>
          </dl>
          <div className="actions">
            {user?.role === 'candidate' && <SaveButton job={job} />}
            {user?.role === 'admin' && <AdminClose job={job} />}
          </div>
          <ApplyPanel job={job} />
          <h3>About the job</h3>
          <p className="prose">{job.description}</p>
          {job.skills.length > 0 && <><h3>Skills</h3><ul className="tags">{job.skills.map((s) => <li key={s} className="tag">{s}</li>)}</ul></>}
          {job.status === 'open' && job.expiresAt && <p className="muted">Applications close on {date(job.expiresAt)}.</p>}
        </article>
      )}
    </Load>
  );
}
