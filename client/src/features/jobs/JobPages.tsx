import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { api } from '../../api/client';
import { usePages } from '../../api/hooks';
import type { Company, JobSummary } from '../../api/types';
import { Empty, Load, ShowMore } from '../../ui/states';
import { JobRow } from './JobRow';
import { JobView } from './JobView';

export function JobPage() {
  const { id } = useParams();
  return <div className="page"><title>Job | Openings</title><JobView id={id!} /></div>;
}

export function CompanyPage() {
  const { slug } = useParams();
  const company = useQuery({ queryKey: ['companies', 'slug', slug], queryFn: () => api.get<Company>(`/companies/${slug}`) });
  const jobs = usePages<JobSummary>(['jobs', 'search'], '/jobs', { company: slug });
  return (
    <div className="page">
      <Load query={company}>
        {(c) => (
          <>
            <title>{`${c.name} | Openings`}</title>
            <h1>{c.name}</h1>
            {c.location && <p>{c.location}</p>}
            {c.description && <p className="prose">{c.description}</p>}
            {c.website && <p><a href={c.website} target="_blank" rel="noopener noreferrer nofollow">Visit website</a></p>}
            <h2>Open jobs</h2>
            <Load query={{ ...jobs, data: jobs.items }}>
              {(items) => items.length
                ? <ul className="rows">{items.map((job) => <JobRow key={job.id} job={job} to={`/jobs/${job.id}`} />)}</ul>
                : <Empty title="No open jobs right now" />}
            </Load>
            <ShowMore query={jobs} label="Show more jobs" />
          </>
        )}
      </Load>
    </div>
  );
}
