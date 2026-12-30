import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { useAction, usePages } from '../../api/hooks';
import type { Applicant, ApplicationStatus, JobDetail, StatusCounts } from '../../api/types';
import { ago, JOB_STATUS, STATUS } from '../../ui/format';
import { STAGES } from '../../ui/StageLine';
import { Empty, Failure, Load, ShowMore } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

export function ApplicantsPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const status = params.get('status') as ApplicationStatus | null;
  const job = useQuery({ queryKey: ['manage', id], queryFn: () => api.get<JobDetail>(`/manage/jobs/${id}`) });
  const counts = useQuery({ queryKey: ['applications', 'counts', id], queryFn: () => api.get<StatusCounts>(`/jobs/${id}/application-counts`) });
  const applicants = usePages<Applicant>(['applications', 'job', id], `/jobs/${id}/applications`, { status });

  return (
    <div className="page">
      <Load query={job}>{(data) => <JobHeader job={data} />}</Load>
      {counts.data && <StageFilter counts={counts.data} current={status} />}
      <Load query={{ ...applicants, data: applicants.items }}>
        {(items) => items.length ? (
          <ul className="rows">
            {items.map((a) => (
              <li key={a.id} className="row">
                <div className="row-main">
                  <h2><Link to={`/recruiter/applications/${a.id}`}>{a.candidate.fullName}</Link></h2>
                  {a.candidate.headline && <p>{a.candidate.headline}</p>}
                  <p className="facts muted">
                    {a.candidate.location && <span>{a.candidate.location}</span>}
                    <span>{a.candidate.experienceYears} {a.candidate.experienceYears === 1 ? 'year' : 'years'}</span>
                    <span>Applied {ago(a.createdAt)}</span>
                  </p>
                </div>
                <div className="row-side"><span className={a.status === 'applied' ? 'tag tag-new' : 'tag'}>{STATUS[a.status]}</span></div>
              </li>
            ))}
          </ul>
        ) : status ? <Empty title={`Nobody is at "${STATUS[status]}"`} />
          : <Empty title="No applicants yet"><p>You will get an email when someone applies.</p></Empty>}
      </Load>
      <ShowMore query={applicants} label="Show more applicants" />
    </div>
  );
}

/** The same line candidates see, here showing how many people are waiting at each stage. */
function StageFilter({ counts, current }: { counts: StatusCounts; current: ApplicationStatus | null }) {
  const link = (status: ApplicationStatus) => (
    <Link to={current === status ? '?' : `?status=${status}`} aria-current={current === status ? 'true' : undefined} preventScrollReset>
      <b>{counts[status]}</b> {STATUS[status]}
    </Link>
  );
  return (
    <nav className="stage-filter" aria-label="Filter by stage">
      <ol className="line line-counts">{STAGES.map((s) => <li key={s} data-state={counts[s] ? 'done' : 'ahead'}>{link(s)}</li>)}</ol>
      <p className="facts">{link('rejected')}{link('withdrawn')}{current && <Link to="?" preventScrollReset>Show everyone</Link>}</p>
    </nav>
  );
}

function JobHeader({ job }: { job: JobDetail }) {
  const toast = useToast();
  const change = useAction((action: 'publish' | 'close') => api.post(`/jobs/${job.id}/${action}`), [['manage'], ['company-jobs'], ['jobs']]);
  return (
    <>
      <title>{`${job.title} | Openings`}</title>
      <p className="back"><Link to={`/recruiter?company=${job.company.id}`}>{job.company.name} jobs</Link></p>
      <div className="page-head">
        <h1>{job.title} <span className="tag">{JOB_STATUS[job.status]}</span></h1>
        <div className="actions">
          {job.status !== 'draft' && <Link to={`/jobs/${job.id}`}>View public page</Link>}
          <Link to={`/recruiter/jobs/${job.id}/edit`} className="button button-quiet">Edit job</Link>
          {job.status === 'open' ? (
            <button type="button" className="button button-bad" disabled={change.isPending}
              onClick={() => confirm('Close this job? It will leave search and stop accepting applications.') && change.mutate('close', { onSuccess: () => toast('Job closed') })}>Close job</button>
          ) : (
            <button type="button" className="button" disabled={change.isPending}
              onClick={() => change.mutate('publish', { onSuccess: () => toast('Job published') })}>{job.status === 'closed' ? 'Reopen job' : 'Publish job'}</button>
          )}
        </div>
      </div>
      {change.error && <Failure error={change.error} />}
    </>
  );
}
