export const STATUSES = ['applied', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof STATUSES)[number];
export type Actor = 'recruiter' | 'candidate';

/** The only place that decides how an application may move. Hired, rejected and withdrawn are final. */
const NEXT: Record<Actor, Partial<Record<ApplicationStatus, readonly ApplicationStatus[]>>> = {
  recruiter: {
    applied: ['shortlisted', 'rejected'],
    shortlisted: ['interview', 'rejected'],
    interview: ['offered', 'rejected'],
    offered: ['hired', 'rejected'],
  },
  candidate: {
    applied: ['withdrawn'],
    shortlisted: ['withdrawn'],
    interview: ['withdrawn'],
    offered: ['withdrawn'],
  },
};

export const nextStatuses = (actor: Actor, from: ApplicationStatus) => [...(NEXT[actor][from] ?? [])];
export const canMove = (actor: Actor, from: ApplicationStatus, to: ApplicationStatus) => nextStatuses(actor, from).includes(to);
