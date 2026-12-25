import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Search } from 'lucide-react';
import { getApiMode, solvioApi } from '../api/client';
import type { OrderDetailsView, OrderSearchRow } from '../api/viewModels';
import { AppShell } from '../components/AppShell';
import { ErrorBanner } from '../components/ErrorBanner';
import { useAuth } from '../context/AuthContext';
import type { CaseType } from '../types/domain';
import { formatShortDate } from '../utils/format';

export function CreateCasePage() {
  const { session, handleAuthError } = useAuth();
  const navigate = useNavigate();

  const [orderQuery, setOrderQuery] = useState('');
  const isLive = getApiMode() === 'live';
  const [orders, setOrders] = useState<OrderSearchRow[]>([]);
  const [searchingOrders, setSearchingOrders] = useState(!isLive);
  const [submittedOrderQuery, setSubmittedOrderQuery] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<OrderDetailsView | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);

  const [orderItemId, setOrderItemId] = useState('');
  const [caseType, setCaseType] = useState<CaseType>('MISSING_COMPONENT');
  const [componentId, setComponentId] = useState<string>('');
  const [affectedQuantity, setAffectedQuantity] = useState<number>(1);
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const searchSequence = useRef(0);
  const orderSequence = useRef(0);

  const runOrderSearch = useCallback(async (q: string) => {
    const sequence = ++searchSequence.current;
    setSubmittedOrderQuery(q.trim());
    setSearchingOrders(true);
    setError(null);
    try {
      const results = await solvioApi.searchOrders(session, q);
      if (sequence === searchSequence.current) setOrders(results);
    } catch (err) {
      if (sequence === searchSequence.current && !handleAuthError(err)) {
        setOrders([]);
        setError(err);
      }
    } finally {
      if (sequence === searchSequence.current) setSearchingOrders(false);
    }
  }, [session, handleAuthError]);

  useEffect(() => {
    if (!isLive) void runOrderSearch('');
    return () => {
      searchSequence.current += 1;
      orderSequence.current += 1;
    };
  }, [isLive, runOrderSearch]);

  const handleSelectOrder = async (orderId: string) => {
    const sequence = ++orderSequence.current;
    setLoadingOrderDetail(true);
    setSelectedOrder(null);
    setOrderItemId('');
    setComponentId('');
    setError(null);
    try {
      const detail = await solvioApi.getOrderDetail(session, orderId);
      if (sequence !== orderSequence.current) return;
      setSelectedOrder(detail);
      const firstItemId = detail.items[0]?.id ?? '';
      setOrderItemId(firstItemId);
    } catch (err) {
      if (sequence === orderSequence.current && !handleAuthError(err)) setError(err);
    } finally {
      if (sequence === orderSequence.current) setLoadingOrderDetail(false);
    }
  };

  const selectedItem =
    selectedOrder?.items.find((it) => it.id === orderItemId) ?? selectedOrder?.items[0] ?? null;

  const trimmedLen = description.trim().length;
  const isDescriptionValid = trimmedLen >= 5 && trimmedLen <= 2000;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loadingOrderDetail || submitting || !selectedOrder || !selectedItem || !isDescriptionValid) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await solvioApi.createCase(session, {
        orderId: selectedOrder.id,
        orderItemId: selectedItem.id,
        caseType,
        componentId: componentId || null,
        affectedQuantity,
        description,
      });
      navigate(`/cases/${created.id}`);
    } catch (err) {
      if (!handleAuthError(err)) setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <header className="work-heading work-entry">
          <div>
            <Link
              to="/cases"
              className="work-touch inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to case queue
            </Link>
            <h1 className="work-title mt-2">
              New case
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Choose a customer order and report a missing or damaged part.
            </p>
          </div>
        </header>

        {error != null && <ErrorBanner error={error} onDismiss={() => setError(null)} />}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
          {/* Column 1: Order Search & BOM Detail */}
          <section className="min-w-0 space-y-4 xl:col-span-7">
            <div className="work-intake-panel rounded-sm">
              <h2 className="flex items-center gap-2 font-bold"><span className="work-index" aria-hidden="true">01</span>Choose an order</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runOrderSearch(orderQuery);
                }}
                className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1"
              >
                <label htmlFor="order-search-input" className="col-span-full text-xs font-semibold text-ink-muted">
                  Order number, company, or product
                </label>
                <input
                  id="order-search-input"
                  type="search"
                  maxLength={100}
                  required={isLive}
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="Search by order number, company, or product…"
                  className="block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                                    Search
                </button>
              </form>

              <div className="mt-3 divide-y divide-border rounded border border-border">
                {searchingOrders ? (
                  <div className="p-4 text-xs text-ink-muted" role="status">
                    Searching orders…
                  </div>
                ) : orders.length === 0 ? (
                  <div className="p-4 text-xs text-ink-muted">
                    {isLive && !submittedOrderQuery
                      ? 'Enter an order number or customer name to search Core.'
                      : 'No orders match your search.'}
                  </div>
                ) : (
                  orders.map((ord) => {
                    const active = selectedOrder?.id === ord.id;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSelectOrder(ord.id)}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${
                          active ? 'bg-approve/10' : 'bg-surface hover:bg-surface-muted'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold tabular-nums text-ink">
                              {ord.orderNumber}
                            </span>
                            <span className="text-xs font-medium text-ink-muted">
                              {ord.customerCompany}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-ink-muted">
                            {[ord.primaryProductName, `${ord.itemCount} item`, ord.city].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs tabular-nums text-ink-muted">
                            {formatShortDate(ord.orderDate)}
                          </span>
                          {active && <Check className="h-4 w-4 text-approve" aria-hidden="true" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Selected Order BOM Detail */}
            <div className="work-intake-panel rounded-sm">
              <h2 className="text-sm font-bold text-ink">
                Order details &amp; compatible parts
              </h2>
              {loadingOrderDetail ? (
                <p className="mt-3 text-xs text-ink-muted" role="status">
                  Loading order details and bill of materials…
                </p>
              ) : !selectedOrder ? (
                <p className="mt-2 text-xs text-ink-muted">
                  Select an order above to view its items and parts.
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  <dl className="grid grid-cols-1 gap-2 rounded border border-border bg-surface-muted p-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-ink-muted">Business customer</dt>
                      <dd className="font-semibold text-ink">
                        {selectedOrder.customerCompany}
                        {selectedOrder.contactName && ` (${selectedOrder.contactName})`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Service area</dt>
                      <dd className="font-semibold tabular-nums text-ink">
                        {selectedOrder.serviceArea}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-ink-muted">Shipping address</dt>
                      <dd className="text-ink">{selectedOrder.shippingAddress ?? 'Not provided by Core'}</dd>
                    </div>
                  </dl>

                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="rounded border border-border">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted px-3 py-2">
                        <div>
                          <span className="text-xs font-bold text-ink">
                            {item.productName ?? 'Product name unavailable'}
                          </span>
                          <span className="ml-2 text-xs tabular-nums text-ink-muted">
                            {item.sku}
                          </span>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-ink">
                          Quantity ordered: {item.quantityOrdered}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-ink-muted">
                              <th className="px-3 py-2 font-semibold">BOM code</th>
                              <th className="px-3 py-2 font-semibold">Part name</th>
                              <th className="px-3 py-2 font-semibold">Resolution path</th>
                              <th className="px-3 py-2 font-semibold text-right">Stock</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {item.bomComponents.map((bom) => (
                              <tr key={bom.id}>
                                <td className="px-3 py-2 font-medium tabular-nums text-ink whitespace-nowrap">
                                  {bom.code}
                                </td>
                                <td className="px-3 py-2 text-ink">{bom.name}</td>
                                <td className="px-3 py-2 text-ink-muted whitespace-nowrap">
                                  {bom.replaceability}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">
                                  {bom.warehouseStockTotal ?? 'Unavailable'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Column 2: Case Form */}
          <section className="work-intake-panel min-w-0 rounded-sm xl:col-span-5">
            <h2 className="flex items-center gap-2 font-bold"><span className="work-index" aria-hidden="true">02</span>Report the issue</h2>
            {loadingOrderDetail ? (
              <p className="mt-2 text-xs text-ink-muted" role="status">Loading the selected order…</p>
            ) : !selectedOrder ? (
              <p className="mt-2 text-xs text-ink-muted">
                Select an order to enable this form.
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="case-order-item"
                    className="block text-xs font-semibold text-ink"
                  >
                    Order item <span className="text-red-700">*</span>
                  </label>
                  <select
                    id="case-order-item"
                    value={orderItemId}
                    onChange={(e) => {
                      setOrderItemId(e.target.value);
                      setComponentId('');
                    }}
                    className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                  >
                    {selectedOrder.items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.productName} ({it.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="case-type"
                    className="block text-xs font-semibold text-ink"
                  >
                    Issue type <span className="text-red-700">*</span>
                  </label>
                  <select
                    id="case-type"
                    value={caseType}
                    onChange={(e) => setCaseType(e.target.value as CaseType)}
                    className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="MISSING_COMPONENT">Missing part</option>
                    <option value="DAMAGED_COMPONENT">Damaged part</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="case-component"
                    className="block text-xs font-semibold text-ink"
                  >
                    Affected part (optional)
                  </label>
                  <select
                    id="case-component"
                    value={componentId}
                    onChange={(e) => setComponentId(e.target.value)}
                    className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="">
                      Let KITO identify the part
                    </option>
                    {selectedItem?.bomComponents.map((bom) => (
                      <option key={bom.id} value={bom.id}>
                        {bom.code}: {bom.name}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Leave blank if the customer has not identified the part.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="case-qty"
                    className="block text-xs font-semibold text-ink"
                  >
                    Affected quantity (min. 1) <span className="text-red-700">*</span>
                  </label>
                  <input
                    id="case-qty"
                    type="number"
                    min={1}
                    required
                    value={affectedQuantity}
                    onChange={(e) => setAffectedQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 block w-full min-h-[44px] rounded border border-border-strong bg-surface px-3 py-2 text-sm tabular-nums text-ink"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="case-description"
                      className="block text-xs font-semibold text-ink"
                    >
                      Issue description (5–2,000 characters){' '}
                      <span className="text-red-700">*</span>
                    </label>
                    <span
                      className={`text-[11px] tabular-nums ${
                        isDescriptionValid ? 'text-ink-muted' : 'text-red-700 font-semibold'
                      }`}
                    >
                      {trimmedLen} / 2000
                    </span>
                  </div>
                  <textarea
                    id="case-description"
                    rows={5}
                    required
                    minLength={5}
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the part’s condition, any batch or unit number, and what the customer reported…"
                    className="mt-1 block w-full rounded border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting || !selectedItem || !isDescriptionValid}
                    className="work-primary w-full text-sm disabled:opacity-55"
                  >
                    {submitting ? 'Saving…' : 'Create case'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
