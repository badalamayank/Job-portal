import { useSyncExternalStore, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { usePages } from '../../api/hooks';
import type { JobSummary } from '../../api/types';
import { EMPLOYMENT_TYPES, WORK_MODES } from '../../ui/format';
import { Empty, Failure, Loading, ShowMore } from '../../ui/states';
import { JobRow } from './JobRow';
import { JobView } from './JobView';

const FILTERS = ['q', 'location', 'workMode', 'employmentType', 'experience', 'minSalary', 'sort'] as const;

const wide = window.matchMedia('(min-width: 60rem)');
const useIsWide = () => useSyncExternalStore(
  (changed) => { wide.addEventListener('change', changed); return () => wide.removeEventListener('change', changed); },
  () => wide.matches,
);

function Filter({ name, label, options, params, onChange }: {
  name: string; label: string; options: Record<string, string>; params: URLSearchParams; onChange: (name: string, value: string) => void;
}) {
  return (
    <label className="filter">
      <span>{label}</span>
      <select value={params.get(name) ?? ''} onChange={(e) => onChange(name, e.target.value)}>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

export function SearchPage() {
  // Filters live in the address, so a search can be bookmarked, shared and undone with Back.
  const [params, setParams] = useSearchParams();
  const isWide = useIsWide();
  const filters = Object.fromEntries(FILTERS.map((name) => [name, params.get(name)]));
  const jobs = usePages<JobSummary>(['jobs', 'search'], '/jobs', filters);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('job');
    for (const [name, value] of Object.entries(changes)) value ? next.set(name, value) : next.delete(name);
    setParams(next, { preventScrollReset: true });
  };
  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    update({ q: String(data.get('q')).trim(), location: String(data.get('location')).trim() });
  };
  const linkTo = (id: string) => {
    if (!isWide) return `/jobs/${id}`;
    const next = new URLSearchParams(params);
    next.set('job', id);
    return `?${next}`;
  };

  const selected = params.get('job') ?? jobs.items?.[0]?.id;
  const filtered = FILTERS.some((name) => params.get(name));

  return (
    <>
      <title>Find jobs | Openings</title>
      <section className="board">
        <h1>Where do you want to work next?</h1>
        <form className="search" role="search" onSubmit={onSearch} key={`${params.get('q')}|${params.get('location')}`}>
          <label><span>Job title or skill</span><input name="q" type="search" defaultValue={params.get('q') ?? ''} maxLength={200} /></label>
          <label><span>City</span><input name="location" type="search" defaultValue={params.get('location') ?? ''} maxLength={120} /></label>
          <button className="button">Search jobs</button>
        </form>
      </section>
      <div className="filters">
        <Filter name="workMode" label="Work mode" params={params} onChange={(n, v) => update({ [n]: v })} options={{ '': 'Any', ...WORK_MODES }} />
        <Filter name="employmentType" label="Type" params={params} onChange={(n, v) => update({ [n]: v })} options={{ '': 'Any', ...EMPLOYMENT_TYPES }} />
        <Filter name="experience" label="Your experience" params={params} onChange={(n, v) => update({ [n]: v })}
          options={{ '': 'Any', 1: '1 year', 2: '2 years', 4: '4 years', 6: '6 years', 10: '10 years' }} />
        <Filter name="minSalary" label="Pays at least" params={params} onChange={(n, v) => update({ [n]: v })}
          options={{ '': 'Any', 500000: '₹5 lakh', 1000000: '₹10 lakh', 1500000: '₹15 lakh', 2500000: '₹25 lakh' }} />
        {params.get('q') && <Filter name="sort" label="Sort by" params={params} onChange={(n, v) => update({ [n]: v })} options={{ '': 'Best match', newest: 'Newest' }} />}
        {filtered && <button type="button" className="link" onClick={() => setParams({}, { preventScrollReset: true })}>Clear all</button>}
      </div>
      {jobs.error && !jobs.items ? <div className="page"><Failure error={jobs.error} retry={() => jobs.refetch()} /></div>
        : !jobs.items ? <Loading />
        : jobs.items.length === 0 ? (
          <div className="page"><Empty title="No jobs match this search"><p>Try fewer filters, or a broader word such as "developer".</p></Empty></div>
        ) : (
          <div className="split">
            <section className="split-list" aria-label="Jobs">
              <h2 className="visually-hidden">Jobs</h2>
              <ul className="rows">
                {jobs.items.map((job) => <JobRow key={job.id} job={job} to={linkTo(job.id)} selected={isWide && job.id === selected} />)}
              </ul>
              <ShowMore query={jobs} label="Show more jobs" />
            </section>
            {isWide && selected && <div className="split-detail"><JobView key={selected} id={selected} heading="h2" /></div>}
          </div>
        )}
    </>
  );
}
