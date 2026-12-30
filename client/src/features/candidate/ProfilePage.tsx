import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { openResume, useAction, useResumes } from '../../api/hooks';
import type { Profile, Resume } from '../../api/types';
import { Field, useApiForm } from '../../ui/forms';
import { date, fileSize } from '../../ui/format';
import { Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';
import { ResumeUpload } from './ResumeUpload';

export function ProfilePage() {
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api.get<Profile>('/profile') });
  const resumes = useResumes();
  return (
    <div className="page">
      <title>Profile | Openings</title>
      <h1>Profile</h1>
      <p className="lead">Employers see this next to your applications.</p>
      <Load query={profile}>{(data) => <ProfileForm profile={data} />}</Load>
      <h2>Resumes</h2>
      <Load query={resumes}>
        {(list) => list.length ? <ul className="rows">{list.map((r) => <ResumeRow key={r.id} resume={r} />)}</ul> : <p>You have not uploaded a resume yet.</p>}
      </Load>
      <ResumeUpload />
    </div>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const save = useAction((body: unknown) => api.patch('/profile', body), [['profile']]);
  const form = useApiForm({
    defaultValues: { headline: profile.headline ?? '', location: profile.location ?? '', experienceYears: profile.experienceYears, bio: profile.bio ?? '' },
  }, async (values) => {
    await save.mutateAsync(values);
    toast('Profile saved');
  });
  return (
    <form onSubmit={form.onSubmit} noValidate>
      {form.failure && <Failure error={form.failure} />}
      <Field label="Headline" hint="For example, Backend developer who enjoys databases." error={form.errorFor('headline')}>
        {(p) => <input {...p} maxLength={150} {...form.register('headline')} />}
      </Field>
      <div className="field-pair">
        <Field label="City" error={form.errorFor('location')}>{(p) => <input {...p} maxLength={120} {...form.register('location')} />}</Field>
        <Field label="Years of experience" error={form.errorFor('experienceYears')}>
          {(p) => <input {...p} type="number" min={0} max={60} {...form.register('experienceYears', { valueAsNumber: true, validate: (v) => (Number.isInteger(v) && v >= 0 && v <= 60) || 'Enter a whole number from 0 to 60.' })} />}
        </Field>
      </div>
      <Field label="About you" error={form.errorFor('bio')}>{(p) => <textarea {...p} rows={5} maxLength={3000} {...form.register('bio')} />}</Field>
      <button className="button" disabled={form.saving}>Save profile</button>
    </form>
  );
}

function ResumeRow({ resume }: { resume: Resume }) {
  const toast = useToast();
  const makeDefault = useAction(() => api.post(`/resumes/${resume.id}/default`), [['resumes']]);
  const remove = useAction(() => api.delete(`/resumes/${resume.id}`), [['resumes']]);
  const onError = (e: Error) => toast(e.message);
  return (
    <li className="row">
      <div className="row-main">
        <h3>{resume.fileName}</h3>
        <p className="facts muted"><span>{fileSize(resume.sizeBytes)}</span><span>Added {date(resume.createdAt)}</span></p>
      </div>
      <div className="row-side row-actions">
        {resume.isDefault ? <span className="tag">Default</span>
          : <button type="button" className="link" onClick={() => makeDefault.mutate(undefined, { onError })}>Make default</button>}
        <button type="button" className="link" onClick={() => openResume(resume.id).catch(onError)}>Download</button>
        <button type="button" className="link link-bad" onClick={() => {
          if (confirm(`Delete ${resume.fileName}? Employers you already sent it to will keep their copy.`)) {
            remove.mutate(undefined, { onSuccess: () => toast('Resume deleted'), onError });
          }
        }}>Delete</button>
      </div>
    </li>
  );
}
