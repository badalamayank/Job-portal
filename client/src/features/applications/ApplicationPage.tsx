import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../api/client';
import { openResume, useAction } from '../../api/hooks';
import type { ApplicationDetail, ApplicationStatus } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Field } from '../../ui/forms';
import { dateTime, experience, STATUS } from '../../ui/format';
import { StageLine } from '../../ui/StageLine';
import { Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

const ACTIONS: Partial<Record<ApplicationStatus, string>> = {
  shortlisted: 'Shortlist', interview: 'Move to interview', offered: 'Make offer', hired: 'Mark as hired',
  rejected: 'Reject', withdrawn: 'Withdraw application',
};

/** One page for both sides: the server decides which details and moves each person gets. */
export function ApplicationPage() {
  const { id } = useParams();
  const isRecruiter = useAuth().user?.role === 'recruiter';
  const query = useQuery({ queryKey: ['applications', 'detail', id], queryFn: () => api.get<ApplicationDetail>(`/applications/${id}`) });
  return (
    <div className="page">
      <Load query={query}>
        {(a) => (
          <>
            <title>{`${isRecruiter ? a.candidate.fullName : a.job.title} | Openings`}</title>
            <p className="back">
              {isRecruiter ? <Link to={`/recruiter/jobs/${a.job.id}`}>Applicants for {a.job.title}</Link> : <Link to="/applications">All applications</Link>}
            </p>
            <h1>{isRecruiter ? a.candidate.fullName : a.job.title}</h1>
            {isRecruiter ? (
              <>
                {a.candidate.headline && <p className="lead">{a.candidate.headline}</p>}
                <p className="facts">
                  <a href={`mailto:${a.candidate.email}`}>{a.candidate.email}</a>
                  {a.candidate.location && <span>{a.candidate.location}</span>}
                  <span>{a.candidate.experienceYears ? experience(a.candidate.experienceYears).replace('+', '') : 'New to work'}</span>
                </p>
              </>
            ) : <p className="lead"><Link to={`/jobs/${a.job.id}`}>{a.job.companyName}</Link></p>}
            <StageLine status={a.status} history={a.history.map((h) => h.toStatus)} />
            <Moves application={a} isRecruiter={isRecruiter} />
            <h2>Sent with this application</h2>
            <ResumeButton resume={a.resume} />
            {a.coverLetter && <p className="prose letter">{a.coverLetter}</p>}
            <h2>History</h2>
            <ul className="history">
              {a.history.map((h, i) => (
                <li key={i}>
                  <strong>{STATUS[h.toStatus]}</strong> <span className="muted">{dateTime(h.createdAt)}{h.changedBy && ` by ${h.changedBy}`}</span>
                  {h.note && <p className="prose">{h.note}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Load>
    </div>
  );
}

function ResumeButton({ resume }: { resume: ApplicationDetail['resume'] }) {
  const [error, setError] = useState<Error>();
  return (
    <>
      <button type="button" className="button button-quiet" onClick={() => { setError(undefined); openResume(resume.id).catch(setError); }}>
        Download {resume.fileName}
      </button>
      {error && <Failure error={error} />}
    </>
  );
}

function Moves({ application: a, isRecruiter }: { application: ApplicationDetail; isRecruiter: boolean }) {
  const [note, setNote] = useState('');
  const toast = useToast();
  const move = useAction((status: ApplicationStatus) =>
    api.post<ApplicationDetail>(`/applications/${a.id}/status`, { status, note }), [['applications'], ['company-jobs']]);
  if (!a.nextStatuses.length) return null;

  const run = (status: ApplicationStatus) => {
    const final = { rejected: `Reject ${a.candidate.fullName}?`, withdrawn: 'Withdraw this application?', hired: `Mark ${a.candidate.fullName} as hired?` }[status as string];
    if (final && !confirm(`${final} This cannot be undone.`)) return;
    move.mutate(status, { onSuccess: () => { setNote(''); toast(`Application ${STATUS[status].toLowerCase()}`); } });
  };
  return (
    <section className="panel" aria-label="Next step">
      {isRecruiter && (
        <Field label="Note for your team (optional)" hint="The candidate gets an email about the change, but never sees this note.">
          {(p) => <textarea {...p} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      )}
      <div className="actions">
        {a.nextStatuses.map((status) => (
          <button key={status} type="button" disabled={move.isPending} onClick={() => run(status)}
            className={status === 'rejected' || status === 'withdrawn' ? 'button button-bad' : 'button'}>
            {ACTIONS[status]}
          </button>
        ))}
      </div>
      {move.error && <Failure error={move.error} />}
    </section>
  );
}
