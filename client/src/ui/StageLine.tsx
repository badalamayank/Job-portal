import type { ApplicationStatus } from '../api/types';
import { STATUS } from './format';

export const STAGES = ['applied', 'shortlisted', 'interview', 'offered', 'hired'] as const;

interface Props {
  status: ApplicationStatus;
  /** Past statuses, oldest first. Shows how far a rejected or withdrawn application got. */
  history?: ApplicationStatus[];
}

/** An application drawn as a train line: stations passed, where it is now, and what is ahead. */
export function StageLine({ status, history = [] }: Props) {
  const ended = status === 'rejected' || status === 'withdrawn';
  const reached = Math.max(0, ...[status, ...history].map((s) => STAGES.indexOf(s as (typeof STAGES)[number])));
  const stops = ended
    ? [...STAGES.slice(0, reached + 1).map((s) => ({ key: s as ApplicationStatus, state: 'done' })), { key: status, state: 'ended' }]
    : STAGES.map((s, i) => ({ key: s as ApplicationStatus, state: i < reached ? 'done' : i === reached ? 'here' : 'ahead' }));
  return (
    <ol className="line" aria-label={`Status: ${STATUS[status]}`}>
      {stops.map((stop) => (
        <li key={stop.key} data-state={stop.state} aria-current={stop.state === 'here' || stop.state === 'ended' ? 'step' : undefined}>
          {STATUS[stop.key]}
        </li>
      ))}
    </ol>
  );
}
