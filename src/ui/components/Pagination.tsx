export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
  readonly startIndex: number;
  readonly endIndex: number;
}

export function paginateItems<T>(
  allItems: readonly T[],
  requestedPage: number,
  pageSize: number,
): PaginatedResult<T> {
  const safePageSize =
    Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 1;
  const safeRequestedPage = Number.isFinite(requestedPage)
    ? Math.floor(requestedPage)
    : 1;
  const totalItems = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, safeRequestedPage), totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      pageSize: safePageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const offset = (page - 1) * safePageSize;
  const items = allItems.slice(offset, offset + safePageSize);

  return {
    items,
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex: offset + 1,
    endIndex: offset + items.length,
  };
}

export type PageToken = number | 'ellipsis-start' | 'ellipsis-end';

export function getVisiblePages(
  currentPage: number,
  totalPages: number,
): readonly PageToken[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const clamped = Math.min(Math.max(1, currentPage), totalPages);
  const tokens: PageToken[] = [1];

  const windowStart = Math.max(2, clamped - 1);
  const windowEnd = Math.min(totalPages - 1, clamped + 1);

  if (windowStart > 3) {
    tokens.push('ellipsis-start');
  } else if (windowStart === 3) {
    tokens.push(2);
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }

  if (windowEnd < totalPages - 2) {
    tokens.push('ellipsis-end');
  } else if (windowEnd === totalPages - 2) {
    tokens.push(totalPages - 1);
  }

  tokens.push(totalPages);
  return tokens;
}

interface PaginationProps {
  readonly page: number;
  readonly totalPages: number;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly totalItems: number;
  readonly itemLabel?: string;
  readonly extraSummary?: string;
  readonly onPageChange: (nextPage: number) => void;
}

export function Pagination({
  page,
  totalPages,
  startIndex,
  endIndex,
  totalItems,
  itemLabel = 'packs',
  extraSummary,
  onPageChange,
}: PaginationProps) {
  if (totalItems === 0) return null;

  const tokens = getVisiblePages(page, totalPages);

  return (
    <nav
      aria-label="Gallery pagination"
      className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-line pt-6 sm:flex-row"
    >
      <p className="font-mono text-xs text-ink-muted">
        Showing{' '}
        <span className="font-semibold text-ink">
          {startIndex}–{endIndex}
        </span>{' '}
        of <span className="font-semibold text-ink">{totalItems}</span>{' '}
        {itemLabel}
        {extraSummary ? ` · ${extraSummary}` : ''}
      </p>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-raised disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12.5 15L7.5 10L12.5 5"
              />
            </svg>
            <span>Prev</span>
          </button>

          <ul className="flex items-center gap-1">
            {tokens.map((token) => {
              if (typeof token !== 'number') {
                return (
                  <li
                    key={token}
                    aria-hidden="true"
                    className="inline-flex min-h-11 w-8 items-center justify-center font-mono text-xs text-ink-muted"
                  >
                    …
                  </li>
                );
              }

              const isCurrent = token === page;
              return (
                <li key={token}>
                  <button
                    type="button"
                    onClick={() => onPageChange(token)}
                    aria-current={isCurrent ? 'page' : undefined}
                    aria-label={`Page ${token}`}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      isCurrent
                        ? 'border-accent bg-accent font-semibold text-accent-ink shadow-xs'
                        : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:bg-surface-raised hover:text-ink'
                    }`}
                  >
                    {token}
                  </button>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-raised disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span>Next</span>
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.5 5L12.5 10L7.5 15"
              />
            </svg>
          </button>
        </div>
      )}
    </nav>
  );
}
