import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/client';
import { useAction, useMyCompanies } from '../../api/hooks';
import type { Member, MyCompany } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Field, useApiForm } from '../../ui/forms';
import { Empty, Failure, Load } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

const toSlug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

function CompanyForm({ company, onSaved }: { company?: MyCompany; onSaved: (company: MyCompany) => void }) {
  const client = useQueryClient();
  const save = useAction(async (body: unknown) => {
    if (company) return api.patch<MyCompany>(`/companies/${company.id}`, body);
    const created = await api.post<MyCompany>('/companies', body);
    // The next page reads this list at once. Without the new company it would send the recruiter back here.
    client.setQueryData<MyCompany[]>(['companies', 'mine'], (list = []) => [...list, created]);
    return created;
  }, [['companies']]);
  const form = useApiForm({
    defaultValues: {
      name: company?.name ?? '', slug: company?.slug ?? '', location: company?.location ?? '',
      website: company?.website ?? '', description: company?.description ?? '',
    },
  }, async (values) => onSaved(await save.mutateAsync(values)));
  return (
    <form onSubmit={form.onSubmit} noValidate>
      {form.failure && <Failure error={form.failure} />}
      <Field label="Company name" error={form.errorFor('name')}>
        {(p) => <input {...p} maxLength={120} {...form.register('name', {
          required: 'Enter the company name.',
          onChange: (e) => { if (!company && !form.getFieldState('slug').isDirty) form.setValue('slug', toSlug(e.target.value)); },
        })} />}
      </Field>
      {!company && (
        <Field label="Web address" hint={`${window.location.host}/companies/${form.watch('slug') || 'your-company'}`} error={form.errorFor('slug')}>
          {(p) => <input {...p} maxLength={60} {...form.register('slug', { required: 'Choose a web address.' })} />}
        </Field>
      )}
      <Field label="City" error={form.errorFor('location')}>{(p) => <input {...p} maxLength={120} {...form.register('location')} />}</Field>
      <Field label="Website" error={form.errorFor('website')}>{(p) => <input {...p} type="url" placeholder="https://" {...form.register('website')} />}</Field>
      <Field label="About the company" error={form.errorFor('description')}>{(p) => <textarea {...p} rows={5} maxLength={3000} {...form.register('description')} />}</Field>
      <button className="button" disabled={form.saving}>{company ? 'Save company' : 'Add company'}</button>
    </form>
  );
}

export function NewCompanyPage() {
  const navigate = useNavigate();
  const toast = useToast();
  return (
    <div className="page page-narrow">
      <title>Add company | Openings</title>
      <h1>Add your company</h1>
      <p className="lead">Candidates see this on every job you post. If your team is already here, ask the owner to add you instead.</p>
      <CompanyForm onSaved={(c) => { toast('Company added'); navigate(`/recruiter?company=${c.id}`); }} />
    </div>
  );
}

export function CompanySettingsPage() {
  const { id } = useParams();
  const companies = useMyCompanies();
  const toast = useToast();
  return (
    <div className="page">
      <title>Company and team | Openings</title>
      <p className="back"><Link to={`/recruiter?company=${id}`}>Jobs</Link></p>
      <h1>Company and team</h1>
      <Load query={companies}>
        {(list) => {
          const company = list.find((c) => c.id === id);
          if (!company) return <Empty title="Company not found" />;
          const isOwner = company.memberRole === 'owner';
          return (
            <>
              {isOwner ? <CompanyForm company={company} onSaved={() => toast('Company saved')} /> : <p>Only the owner can edit {company.name}.</p>}
              <Team companyId={company.id} isOwner={isOwner} />
            </>
          );
        }}
      </Load>
    </div>
  );
}

function Team({ companyId, isOwner }: { companyId: string; isOwner: boolean }) {
  const { user } = useAuth();
  const toast = useToast();
  const key = ['members', companyId];
  const members = useQuery({ queryKey: key, queryFn: () => api.get<Member[]>(`/companies/${companyId}/members`) });
  const add = useAction((email: string) => api.post(`/companies/${companyId}/members`, { email }), [key]);
  const remove = useAction((userId: string) => api.delete(`/companies/${companyId}/members/${userId}`), [key]);
  const form = useApiForm({ defaultValues: { email: '' } }, async ({ email }) => {
    await add.mutateAsync(email);
    form.reset();
    toast('Recruiter added');
  });
  return (
    <section>
      <h2>Team</h2>
      <Load query={members}>
        {(list) => (
          <ul className="rows">
            {list.map((m) => (
              <li key={m.userId} className="row">
                <div className="row-main"><h3>{m.fullName}</h3><p className="muted">{m.email}</p></div>
                <div className="row-side row-actions">
                  <span className="tag">{m.memberRole === 'owner' ? 'Owner' : 'Recruiter'}</span>
                  {isOwner && m.userId !== user?.id && (
                    <button type="button" className="link link-bad" onClick={() => confirm(`Remove ${m.fullName} from the team?`) &&
                      remove.mutate(m.userId, { onSuccess: () => toast('Recruiter removed'), onError: (e) => toast(e.message) })}>Remove</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Load>
      {isOwner && (
        <form onSubmit={form.onSubmit} noValidate>
          {form.failure && <Failure error={form.failure} />}
          <Field label="Add a recruiter by email" hint="They need a recruiter account first." error={form.errorFor('email')}>
            {(p) => <input {...p} type="email" {...form.register('email', { required: 'Enter an email.' })} />}
          </Field>
          <button className="button button-quiet" disabled={form.saving}>Add recruiter</button>
        </form>
      )}
    </section>
  );
}
