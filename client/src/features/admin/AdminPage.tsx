import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { useAction, usePages } from '../../api/hooks';
import type { AdminUser, Stats } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { date } from '../../ui/format';
import { Empty, Load, ShowMore } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

const ROLES = { candidate: 'Candidate', recruiter: 'Recruiter', admin: 'Admin' };
const STATS: Record<keyof Stats, string> = {
  candidates: 'Candidates', recruiters: 'Recruiters', companies: 'Companies', openJobs: 'Open jobs', applications: 'Applications',
};

export function AdminPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api.get<Stats>('/admin/stats') });
  const users = usePages<AdminUser>(['admin', 'users'], '/admin/users', { q });
  return (
    <div className="page">
      <title>Admin | Openings</title>
      <h1>Admin</h1>
      <Load query={stats}>
        {(s) => <dl className="job-facts">{Object.entries(STATS).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{s[key as keyof Stats]}</dd></div>)}</dl>}
      </Load>
      <p>To close a job that breaks the rules, open it from Find jobs.</p>
      <h2>Users</h2>
      <form className="search search-small" role="search" key={q}
        onSubmit={(e) => { e.preventDefault(); const value = String(new FormData(e.currentTarget).get('q')).trim(); setParams(value ? { q: value } : {}); }}>
        <label><span>Name or email</span><input name="q" type="search" defaultValue={q} maxLength={100} /></label>
        <button className="button button-quiet">Find users</button>
      </form>
      <Load query={{ ...users, data: users.items }}>
        {(items) => items.length ? <ul className="rows">{items.map((u) => <UserRow key={u.id} row={u} />)}</ul> : <Empty title="No users found" />}
      </Load>
      <ShowMore query={users} label="Show more users" />
    </div>
  );
}

function UserRow({ row }: { row: AdminUser }) {
  const { user } = useAuth();
  const toast = useToast();
  const change = useAction(() => api.patch(`/admin/users/${row.id}`, { isActive: !row.isActive }), [['admin']]);
  const run = () => {
    if (row.isActive && !confirm(`Deactivate ${row.fullName}? They will be logged out and cannot log in again until you reactivate them.`)) return;
    change.mutate(undefined, { onSuccess: () => toast(row.isActive ? 'User deactivated' : 'User reactivated'), onError: (e) => toast(e.message) });
  };
  return (
    <li className="row">
      <div className="row-main">
        <h3>{row.fullName}</h3>
        <p className="facts muted"><span>{row.email}</span><span>{ROLES[row.role]}</span><span>Joined {date(row.createdAt)}</span></p>
      </div>
      <div className="row-side row-actions">
        {!row.isActive && <span className="tag">Deactivated</span>}
        {row.id !== user?.id && (
          <button type="button" className={row.isActive ? 'link link-bad' : 'link'} disabled={change.isPending} onClick={run}>{row.isActive ? 'Deactivate' : 'Reactivate'}</button>
        )}
      </div>
    </li>
  );
}
