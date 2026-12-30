import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/client';
import { useAction } from '../../api/hooks';
import type { JobBody, JobDetail } from '../../api/types';
import { Field, useApiForm } from '../../ui/forms';
import { EMPLOYMENT_TYPES, WORK_MODES } from '../../ui/format';
import { Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

const REFRESH = [['company-jobs'], ['jobs'], ['manage']];
const amount = (value: string) => (value.trim() === '' ? null : Number(value));
const wholeOrEmpty = (value: string) => value.trim() === '' || /^\d+$/.test(value.trim()) || 'Enter a whole number, or leave it empty.';

export function NewJobPage() {
  const { companyId } = useParams();
  return <div className="page"><title>Post a job | Openings</title><h1>Post a job</h1><JobForm companyId={companyId!} /></div>;
}

export function EditJobPage() {
  const { id } = useParams();
  const job = useQuery({ queryKey: ['manage', id], queryFn: () => api.get<JobDetail>(`/manage/jobs/${id}`) });
  return (
    <div className="page">
      <title>Edit job | Openings</title>
      <h1>Edit job</h1>
      <Load query={job}>{(data) => <JobForm key={data.id} job={data} companyId={data.company.id} />}</Load>
    </div>
  );
}

function JobForm({ job, companyId }: { job?: JobDetail; companyId: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const isLive = job && job.status !== 'draft';
  const save = useAction(async ({ body, publish }: { body: JobBody; publish: boolean }) => {
    const saved = job ? await api.patch<JobDetail>(`/jobs/${job.id}`, body) : await api.post<JobDetail>(`/companies/${companyId}/jobs`, body);
    if (publish) await api.post(`/jobs/${saved.id}/publish`);
    return saved;
  }, REFRESH);

  const form = useApiForm({
    defaultValues: {
      title: job?.title ?? '', description: job?.description ?? '', location: job?.location ?? '',
      employmentType: job?.employmentType ?? 'full_time', workMode: job?.workMode ?? 'onsite',
      minExperience: String(job?.minExperience ?? 0), salaryMin: String(job?.salaryMin ?? ''), salaryMax: String(job?.salaryMax ?? ''),
      skills: job?.skills.join(', ') ?? '', intent: 'draft',
    },
  }, async ({ intent, ...values }) => {
    const publish = intent === 'publish';
    const body = {
      ...values,
      minExperience: Number(values.minExperience), salaryMin: amount(values.salaryMin), salaryMax: amount(values.salaryMax),
      skills: values.skills.split(',').map((s) => s.trim()).filter(Boolean),
    };
    const saved = await save.mutateAsync({ body, publish });
    toast(publish ? 'Job published' : isLive ? 'Job saved' : 'Draft saved');
    navigate(isLive || publish ? `/recruiter/jobs/${saved.id}` : `/recruiter?company=${companyId}`);
  });

  return (
    <form onSubmit={form.onSubmit} noValidate>
      {form.failure && <Failure error={form.failure} />}
      <Field label="Job title" error={form.errorFor('title')}>
        {(p) => <input {...p} maxLength={150} {...form.register('title', { required: 'Enter a job title.' })} />}
      </Field>
      <Field label="Description" hint="What the person will do, who they will work with, and what you offer." error={form.errorFor('description')}>
        {(p) => <textarea {...p} rows={10} {...form.register('description', { required: 'Describe the job.' })} />}
      </Field>
      <Field label="Skills" hint="Separate skills with commas." error={form.errorFor('skills')}>
        {(p) => <input {...p} placeholder="React, Node.js" {...form.register('skills')} />}
      </Field>
      <div className="field-pair">
        <Field label="City" error={form.errorFor('location')}>{(p) => <input {...p} maxLength={120} {...form.register('location')} />}</Field>
        <Field label="Minimum years of experience" error={form.errorFor('minExperience')}>
          {(p) => <input {...p} inputMode="numeric" {...form.register('minExperience', { required: 'Enter 0 if none is needed.', validate: wholeOrEmpty })} />}
        </Field>
      </div>
      <div className="field-pair">
        <Field label="Work mode">{(p) => <select {...p} {...form.register('workMode')}>{Object.entries(WORK_MODES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
        <Field label="Type">{(p) => <select {...p} {...form.register('employmentType')}>{Object.entries(EMPLOYMENT_TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
      </div>
      <div className="field-pair">
        <Field label="Lowest salary a year (₹)" error={form.errorFor('salaryMin')}>{(p) => <input {...p} inputMode="numeric" {...form.register('salaryMin', { validate: wholeOrEmpty })} />}</Field>
        <Field label="Highest salary a year (₹)" error={form.errorFor('salaryMax')}>{(p) => <input {...p} inputMode="numeric" {...form.register('salaryMax', { validate: wholeOrEmpty })} />}</Field>
      </div>
      <div className="actions">
        {isLive ? <button className="button" disabled={form.saving}>Save job</button> : (
          <>
            {/* First, so pressing Enter in a field saves a draft and never publishes by accident. */}
            <button className="button button-quiet" disabled={form.saving} onClick={() => form.setValue('intent', 'draft')}>Save draft</button>
            <button className="button" disabled={form.saving} onClick={() => form.setValue('intent', 'publish')}>Publish job</button>
          </>
        )}
        <Link to={isLive ? `/recruiter/jobs/${job.id}` : `/recruiter?company=${companyId}`}>Cancel</Link>
      </div>
    </form>
  );
}
