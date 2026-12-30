import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { JobSummary } from '../../api/types';
import { Empty, Load } from '../../ui/states';
import { JobRow } from '../jobs/JobRow';

export function SavedPage() {
  const saved = useQuery({ queryKey: ['saved'], queryFn: () => api.get<JobSummary[]>('/saved-jobs') });
  return (
    <div className="page">
      <title>Saved jobs | Openings</title>
      <h1>Saved jobs</h1>
      <Load query={saved}>
        {(jobs) => jobs.length
          ? <ul className="rows">{jobs.map((job) => <JobRow key={job.id} job={job} to={`/jobs/${job.id}`} />)}</ul>
          : <Empty title="Nothing saved yet"><p>Save a job to come back to it later. <Link to="/">Find jobs</Link></p></Empty>}
      </Load>
    </div>
  );
}
