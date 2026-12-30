import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { useAction, useAppliedJobs, useResumes } from '../../api/hooks';
import type { ApplicationDetail, JobDetail } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Field, useApiForm } from '../../ui/forms';
import { Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';
import { ResumeUpload } from '../candidate/ResumeUpload';

export function ApplyPanel({ job }: { job: JobDetail }) {
  const { user } = useAuth();
  const applied = useAppliedJobs();
  const [open, setOpen] = useState(false);

  const application = applied.data?.find((a) => a.jobId === job.id);
  if (application) {
    return <div className="notice"><p>You applied to this job.</p><Link to={`/applications/${application.applicationId}`} className="button">View application</Link></div>;
  }
  if (job.status !== 'open' || (job.expiresAt && Date.parse(job.expiresAt) < Date.now())) {
    return <div className="notice"><p>This job is no longer accepting applications.</p></div>;
  }
  if (!user) return <Link to={`/login?next=${encodeURIComponent(`/jobs/${job.id}`)}`} className="button">Log in to apply</Link>;
  if (user.role !== 'candidate') return null;
  if (!open) return <button type="button" className="button" disabled={applied.isPending} onClick={() => setOpen(true)}>Apply</button>;
  return <ApplyForm job={job} />;
}

function ApplyForm({ job }: { job: JobDetail }) {
  const resumes = useResumes();
  return (
    <section className="panel" aria-label="Apply">
      <Load query={resumes}>
        {(list) => list.length
          ? <ResumeForm job={job} resumes={list} />
          : <><p>Add a resume to apply. It will be saved to your profile for next time.</p><ResumeUpload /></>}
      </Load>
    </section>
  );
}

function ResumeForm({ job, resumes }: { job: JobDetail; resumes: { id: string; fileName: string }[] }) {
  const toast = useToast();
  const apply = useAction((body: { resumeId: string; coverLetter: string }) =>
    api.post<ApplicationDetail>(`/jobs/${job.id}/applications`, body), [['applications']]);
  const form = useApiForm({ defaultValues: { resumeId: resumes[0]!.id, coverLetter: '' } }, async (values) => {
    await apply.mutateAsync(values);
    toast(`Application sent to ${job.company.name}`);
  });
  return (
    <form onSubmit={form.onSubmit}>
      {form.failure && <Failure error={form.failure} />}
      <Field label="Resume" error={form.errorFor('resumeId')}>
        {(p) => <select {...p} {...form.register('resumeId')}>{resumes.map((r) => <option key={r.id} value={r.id}>{r.fileName}</option>)}</select>}
      </Field>
      <Field label="Cover letter (optional)" error={form.errorFor('coverLetter')}>
        {(p) => <textarea {...p} rows={5} maxLength={5000} {...form.register('coverLetter')} />}
      </Field>
      <button className="button" disabled={form.saving}>Send application</button>
    </form>
  );
}
