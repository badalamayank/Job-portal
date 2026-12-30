import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { JobSummary } from '../../api/types';
import { ago, JOB_STATUS, salary, WORK_MODES } from '../../ui/format';

export function JobRow({ job, to, selected, children }: { job: JobSummary; to: string; selected?: boolean; children?: ReactNode }) {
  return (
    <li className="row" data-selected={selected || undefined}>
      <div className="row-main">
        <h3><Link to={to} aria-current={selected ? 'true' : undefined} preventScrollReset>{job.title}</Link></h3>
        <p>{job.company.name}</p>
        <p className="facts">
          {job.location && <span>{job.location}</span>}
          <span>{WORK_MODES[job.workMode]}</span>
          <span>{salary(job)}</span>
        </p>
      </div>
      <div className="row-side">
        {job.status === 'open' ? job.publishedAt && <span className="muted">{ago(job.publishedAt)}</span> : <span className="tag">{JOB_STATUS[job.status]}</span>}
        {children}
      </div>
    </li>
  );
}
