import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { gsap } from 'gsap';
import { solvioApi } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ErrorBanner } from '../components/ErrorBanner';
import { CaseStatusBadge, CaseTypeTag } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import type { QueuePage } from '../api/viewModels';
import type { CaseStatus, CaseType } from '../types/domain';
import { formatDateTime } from '../utils/format';

const CASE_STATUSES: CaseStatus[] = [
  'OPEN',
  'INVESTIGATING',
  'WAITING_FOR_EVIDENCE',
  'AWAITING_APPROVAL',
  'NEEDS_MANUAL_REVIEW',
  'ACTION_IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];

const QUEUE_VIEWS = [
  { status: '', label: 'All cases', description: 'All cases' },
  { status: 'OPEN', label: 'Ready', description: 'Ready to investigate' },
  { status: 'WAITING_FOR_EVIDENCE', label: 'Evidence', description: 'Waiting for evidence' },
  { status: 'AWAITING_APPROVAL', label: 'Approval', description: 'Awaiting approval' },
] as const;

export function CaseQueuePage() {
  const { session, handleAuthError } = useAuth();

  const [status, setStatus] = useState<CaseStatus | ''>('');
  const [caseType, setCaseType] = useState<CaseType | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [data, setData] = useState<QueuePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const requestSequence = useRef(0);
  const priorityIndicator = useRef<HTMLSpanElement>(null);
  const activePriority = QUEUE_VIEWS.findIndex((view) => view.status === status);

  useEffect(() => {
    const indicator = priorityIndicator.current;
    if (!indicator || activePriority < 0) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tween = gsap.to(indicator, {
      xPercent: activePriority * 100,
      duration: motion.matches ? 0 : 0.24,
      ease: 'power2.out',
      overwrite: 'auto',
    });
    const respectMotion = () => { if (motion.matches) tween.progress(1); };
    motion.addEventListener('change', respectMotion);
    return () => {
      motion.removeEventListener('change', respectMotion);
      tween.kill();
    };
  }, [activePriority]);

  const fetchCases = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(null);
    try {
      const result = await solvioApi.listCases(session, {
        status,
        caseType,
        q: appliedQ,
        page,
        limit,
      });
      if (sequence === requestSequence.current) setData(result);
    } catch (err) {
      if (sequence === requestSequence.current && !handleAuthError(err)) {
        setError(err);
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [session, status, caseType, appliedQ, page, limit, handleAuthError]);

  useEffect(() => {
    void fetchCases();
    return () => { requestSequence.current += 1; };
  }, [fetchCases]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedQ(searchInput);
  };

  const handleClearFilters = () => {
    setStatus('');
    setCaseType('');
    setSearchInput('');
    setAppliedQ('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(status || caseType || appliedQ);

  return (
    <AppShell onDataReset={() => void fetchCases()}>
      <div className="space-y-5 sm:space-y-6">
        <header className="work-heading work-entry flex flex-col items-start gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="work-label mb-4 flex items-center gap-2 text-ink-muted">
              <span className="work-index" aria-hidden="true">01</span>
              After-sales operations
            </p>
            <h1 className="work-title">Case queue</h1>
            <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-ink-muted">
              Find component reports and see which cases need attention.
            </p>
          </div>
          <Link
            to="/cases/new"
            className="work-primary shrink-0 text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>New case</span>
          </Link>
        </header>

        <div className="work-priorities" role="group" aria-label="Case status shortcuts">
          <span className="work-priorities-indicator" ref={priorityIndicator} aria-hidden="true" hidden={activePriority < 0} />
          {QUEUE_VIEWS.map((view) => (
            <button
              key={view.status}
              type="button"
              aria-label={view.description}
              title={view.description}
              aria-pressed={status === view.status}
              onClick={() => {
                setStatus(view.status);
                setPage(1);
              }}
            >
              {view.label}
            </button>
          ))}
        </div>

        {/* Filter Bar */}
        <section
          aria-label="Search and filter cases"
          className="work-card p-4 sm:p-5"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
          >
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <label htmlFor="queue-search" className="block text-xs font-semibold text-ink-muted">
                Search cases
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="queue-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Case, order, product, or part"
                  className="block w-full min-w-0 min-h-[48px] rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-sm shadow-inner placeholder:text-ink-muted"
                />
                <button
                  type="submit"
                  aria-label="Search cases"
                  className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-muted text-sm font-semibold text-ink hover:bg-[#f3e2c6] sm:px-4"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="filter-status" className="block text-xs font-semibold text-ink-muted">
                Case status
              </label>
              <select
                id="filter-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as CaseStatus | '');
                  setPage(1);
                }}
                className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">All statuses</option>
                {CASE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="filter-type" className="block text-xs font-semibold text-ink-muted">
                Issue type
              </label>
              <select
                id="filter-type"
                value={caseType}
                onChange={(e) => {
                  setCaseType(e.target.value as CaseType | '');
                  setPage(1);
                }}
                className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">All types</option>
                <option value="MISSING_COMPONENT">MISSING_COMPONENT</option>
                <option value="DAMAGED_COMPONENT">DAMAGED_COMPONENT</option>
              </select>
            </div>

            <div className="flex items-center justify-end">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded border border-border bg-surface-muted px-2.5 text-xs font-semibold text-ink-muted hover:text-ink"
                >
                  Reset
                </button>
              )}
            </div>
          </form>
        </section>

        {error != null && (
          <ErrorBanner error={error} onRetryOrRefresh={() => void fetchCases()} />
        )}

        {/* Data Area */}
        <section aria-label="Case list" aria-busy={loading} className="work-register">
          <div className="work-register-bar">
            <h2 className="text-sm font-bold">Case register</h2>
            {!loading && error == null && data && (
              <span className="text-xs font-semibold">{data.totalItems} {data.totalItems === 1 ? 'case' : 'cases'} found</span>
            )}
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-ink-muted" role="status">
              Loading cases…
            </div>
          ) : error != null ? null : !data || data.items.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-ink">
                {hasActiveFilters
                  ? 'No cases match these filters.'
                  : 'No cases in the queue yet.'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {hasActiveFilters
                  ? 'Change your search or clear the filters to see all cases.'
                  : 'Create a case from a customer order to start a KITO investigation.'}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex min-h-[44px] items-center rounded border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-ink"
                  >
                    Clear filters
                  </button>
                ) : (
                  <Link
                    to="/cases/new"
                    className="work-primary text-sm"
                  >
                    + Create the first case
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="work-table-scroll hidden xl:block" role="region" aria-label="Case table; scroll horizontally to see all columns" tabIndex={0}>
                <table className="w-full min-w-[1020px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted text-xs font-semibold text-ink-muted">
                      <th className="px-3 py-3">Case number</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Order &amp; customer</th>
                      <th className="px-3 py-3">Product</th>
                      <th className="px-3 py-3">Part</th>
                      <th className="px-3 py-3">Issue type</th>
                      <th className="px-3 py-3 text-right">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.items.map((item) => (
                      <tr key={item.id} className="transition-colors hover:bg-canvas focus-within:bg-canvas">
                        <td className="px-3 py-3 align-top font-semibold tabular-nums whitespace-nowrap">
                          <Link
                            to={`/cases/${item.id}`}
                            className="text-accent-hover underline-offset-2 hover:underline"
                          >
                            {item.caseNumber}
                          </Link>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <CaseStatusBadge status={item.status} />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="font-medium tabular-nums text-ink">
                            {item.orderNumber ?? 'Unavailable'}
                          </div>
                          <div className="text-xs text-ink-muted">{item.customerCompany}</div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="font-medium text-ink">{item.productName ?? 'Unavailable'}</div>
                          <div className="text-xs tabular-nums text-ink-muted">
                            {item.productSku}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          {item.componentName ? (
                            <>
                              <div className="font-medium text-ink">{item.componentName}</div>
                              <div className="text-xs tabular-nums text-ink-muted">
                                {[item.componentCode, item.affectedQuantity != null ? `Qty: ${item.affectedQuantity}` : null].filter(Boolean).join(' · ')}
                              </div>
                            </>
                          ) : (
                            <span className="text-xs italic text-ink-muted">
                              Part not recorded
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <CaseTypeTag caseType={item.caseType} />
                        </td>
                        <td className="px-3 py-3 align-top text-right text-xs tabular-nums text-ink-muted whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Stack (R-03: no horizontal overflow) */}
              <div className="divide-y divide-border xl:hidden">
                {data.items.map((item) => (
                  <article key={item.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/cases/${item.id}`}
                        className="work-touch inline-flex items-center text-sm font-bold text-accent underline"
                      >
                        {item.caseNumber}
                      </Link>
                      <CaseStatusBadge status={item.status} />
                    </div>
                    <div className="text-xs text-ink-muted space-y-1">
                      <div>
                        <span className="font-semibold text-ink tabular-nums">
                          {item.orderNumber ?? 'Order unavailable'}
                        </span>{' '}
                        {item.customerCompany && `(${item.customerCompany})`}
                      </div>
                      <div className="font-medium text-ink">{item.productName}</div>
                      <div>
                        Part:{' '}
                        {item.componentName
                          ? [item.componentCode, item.componentName].filter(Boolean).join(' · ')
                          : 'Not recorded'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <CaseTypeTag caseType={item.caseType} />
                      <span className="text-xs tabular-nums text-ink-muted">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>

              {/* Pagination Bar */}
              <div className="flex flex-col gap-3 border-t border-border bg-surface-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-ink-muted tabular-nums">
                  Showing {data.items.length} of {data.totalItems} cases (page {data.page}{' '}
                  of {data.totalPages})
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="queue-limit" className="text-xs text-ink-muted">
                    Per page:
                  </label>
                  <select
                    id="queue-limit"
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className="min-h-[38px] rounded border border-border-strong bg-surface px-2 py-1 text-xs tabular-nums text-ink"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={data.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded border border-border-strong bg-surface px-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-45"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!(data.hasNext ?? data.page < data.totalPages)}
                      onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                      aria-label="Next page"
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded border border-border-strong bg-surface px-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-45"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
