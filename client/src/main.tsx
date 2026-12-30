import '@fontsource-variable/anek-latin/wdth.css';
import './styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ApiError } from './api/client';
import { AuthProvider } from './auth/AuthProvider';
import { RequireRole } from './auth/RequireRole';
import { AdminPage } from './features/admin/AdminPage';
import { ApplicationPage } from './features/applications/ApplicationPage';
import { MyApplicationsPage } from './features/applications/MyApplicationsPage';
import { LoginPage, RegisterPage } from './features/auth/AuthPages';
import { ProfilePage } from './features/candidate/ProfilePage';
import { SavedPage } from './features/candidate/SavedPage';
import { CompanyPage, JobPage } from './features/jobs/JobPages';
import { SearchPage } from './features/jobs/SearchPage';
import { ApplicantsPage } from './features/recruiter/ApplicantsPage';
import { CompanySettingsPage, NewCompanyPage } from './features/recruiter/CompanyPages';
import { EditJobPage, NewJobPage } from './features/recruiter/JobFormPages';
import { RecruiterHome } from './features/recruiter/RecruiterHome';
import { Layout } from './ui/Layout';
import { Empty } from './ui/states';
import { ToastProvider } from './ui/Toasts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry dropped connections and server errors, never a refusal such as "not found".
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <main className="page"><Empty title="This page stopped working"><p><a href="/">Go to the home page</a></p></Empty></main>,
    children: [
      { path: '/', element: <SearchPage /> },
      { path: '/jobs/:id', element: <JobPage /> },
      { path: '/companies/:slug', element: <CompanyPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      {
        element: <RequireRole role="candidate" />,
        children: [
          { path: '/applications', element: <MyApplicationsPage /> },
          { path: '/applications/:id', element: <ApplicationPage /> },
          { path: '/saved', element: <SavedPage /> },
          { path: '/profile', element: <ProfilePage /> },
        ],
      },
      {
        path: '/recruiter',
        element: <RequireRole role="recruiter" />,
        children: [
          { index: true, element: <RecruiterHome /> },
          { path: 'companies/new', element: <NewCompanyPage /> },
          { path: 'companies/:id', element: <CompanySettingsPage /> },
          { path: 'companies/:companyId/jobs/new', element: <NewJobPage /> },
          { path: 'jobs/:id', element: <ApplicantsPage /> },
          { path: 'jobs/:id/edit', element: <EditJobPage /> },
          { path: 'applications/:id', element: <ApplicationPage /> },
        ],
      },
      { element: <RequireRole role="admin" />, children: [{ path: '/admin', element: <AdminPage /> }] },
      { path: '*', element: <div className="page"><Empty title="Page not found"><p><Link to="/">Find jobs</Link></p></Empty></div> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider><RouterProvider router={router} /></AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
