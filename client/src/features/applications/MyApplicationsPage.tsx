import { Link } from 'react-router';
import { usePages } from '../../api/hooks';
import type { MyApplication } from '../../api/types';
import { ago } from '../../ui/format';
import { StageLine } from '../../ui/StageLine';
import { Empty, Load, ShowMore } from '../../ui/states';

export function MyApplicationsPage() {
  const applications = usePages<MyApplication>(['applications', 'mine'], '/applications');
  return (
    <div className="page">
      <title>Applications | Openings</title>
      <h1>Applications</h1>
      <Load query={{ ...applications, data: applications.items }}>
        {(items) => items.length ? (
          <ul className="rows">
            {items.map((a) => (
              <li key={a.id} className="row row-line">
                <div className="row-main">
                  <h2><Link to={`/applications/${a.id}`}>{a.job.title}</Link></h2>
                  <p className="facts"><span>{a.job.companyName}</span><span className="muted">Updated {ago(a.updatedAt)}</span></p>
                </div>
                <StageLine status={a.status} />
              </li>
            ))}
          </ul>
        ) : <Empty title="No applications yet"><p>When you apply, you can follow each stage here. <Link to="/">Find jobs</Link></p></Empty>}
      </Load>
      <ShowMore query={applications} label="Show more applications" />
    </div>
  );
}
