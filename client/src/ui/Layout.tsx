import { Link, NavLink, Outlet, ScrollRestoration, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';

const LINKS = {
  guest: [['/', 'Find jobs']],
  candidate: [['/', 'Find jobs'], ['/applications', 'Applications'], ['/saved', 'Saved'], ['/profile', 'Profile']],
  recruiter: [['/recruiter', 'Hiring'], ['/', 'Find jobs']],
  admin: [['/admin', 'Admin'], ['/', 'Find jobs']],
};

export function Layout() {
  const { user, logOut } = useAuth();
  const navigate = useNavigate();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header">
        <Link to="/" className="logo">Openings</Link>
        <nav aria-label="Main">
          {LINKS[user?.role ?? 'guest'].map(([to, label]) => <NavLink key={to} to={to!} end={to === '/'}>{label}</NavLink>)}
        </nav>
        <div className="account">
          {user ? (
            <>
              <span className="account-name">{user.fullName}</span>
              <button type="button" className="link" onClick={async () => { await logOut(); navigate('/'); }}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="button">Sign up</Link>
            </>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}><Outlet /></main>
      <ScrollRestoration getKey={(location) => location.pathname} />
    </>
  );
}
