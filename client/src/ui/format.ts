import type { ApplicationStatus, JobSummary } from '../api/types';

export const WORK_MODES = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };
export const EMPLOYMENT_TYPES = { full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', internship: 'Internship' };
export const JOB_STATUS = { draft: 'Draft', open: 'Open', closed: 'Closed' };
export const STATUS: Record<ApplicationStatus, string> = {
  applied: 'Applied', shortlisted: 'Shortlisted', interview: 'Interview', offered: 'Offered', hired: 'Hired',
  rejected: 'Rejected', withdrawn: 'Withdrawn',
};

export function salary(job: Pick<JobSummary, 'salaryMin' | 'salaryMax' | 'salaryCurrency'>) {
  const money = (n: number) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: job.salaryCurrency, notation: 'compact', maximumFractionDigits: 1,
  }).format(n);
  const { salaryMin: min, salaryMax: max } = job;
  if (min != null && max != null) return min === max ? `${money(min)} a year` : `${money(min)} to ${money(max)} a year`;
  if (min != null) return `From ${money(min)} a year`;
  if (max != null) return `Up to ${money(max)} a year`;
  return 'Salary not listed';
}

export const experience = (years: number) =>
  years === 0 ? 'No experience needed' : `${years}+ ${years === 1 ? 'year' : 'years'} of experience`;

export const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function ago(iso: string) {
  const hours = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  return days < 30 ? `${days} days ago` : date(iso);
}

export const fileSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
