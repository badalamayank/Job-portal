import type { ReactNode } from 'react';

export const Loading = () => <p className="loading" role="status">Loading</p>;

export function Failure({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div className="notice notice-bad" role="alert">
      <p>{error.message}</p>
      {retry && <button type="button" className="button button-quiet" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

interface Result<T> { data: T | undefined; error: Error | null; refetch: () => unknown }

/** Every page that loads data shows the same loading and error states. */
export function Load<T>({ query, children }: { query: Result<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Failure error={query.error} retry={() => query.refetch()} />;
  return <Loading />;
}

export function ShowMore({ query, label }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }; label: string }) {
  if (!query.hasNextPage) return null;
  return (
    <button type="button" className="button button-quiet show-more" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
      {query.isFetchingNextPage ? 'Loading' : label}
    </button>
  );
}
