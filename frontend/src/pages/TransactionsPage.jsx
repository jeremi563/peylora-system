import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Search, ShieldAlert } from "lucide-react";

import { apiRequest, downloadReport } from "../api.js";
import {
  EmptyState,
  ErrorNotice,
  ErrorState,
  PageHeading,
  SkeletonTable,
  StatusBadge,
  Toast,
  formatDate,
  formatKes
} from "../components/ui.jsx";

const EMPTY_PROVIDER_FILTERS = {
  search: "",
  providerOutcome: "",
  verificationStatus: "",
  from: "",
  to: ""
};

export default function TransactionsPage() {
  const [view, setView] = useState("provider");
  const [page, setPage] = useState(1);
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [appliedPaymentSearch, setAppliedPaymentSearch] = useState("");
  const [providerFilters, setProviderFilters] = useState(EMPTY_PROVIDER_FILTERS);
  const [appliedProviderFilters, setAppliedProviderFilters] = useState(EMPTY_PROVIDER_FILTERS);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [dismissedPaymentQueryError, setDismissedPaymentQueryError] = useState("");

  const providerTransactionsQuery = useQuery({
    queryKey: [
      "provider-transactions",
      "list",
      page,
      appliedProviderFilters.search,
      appliedProviderFilters.providerOutcome,
      appliedProviderFilters.verificationStatus,
      appliedProviderFilters.from,
      appliedProviderFilters.to
    ],
    enabled: view === "provider",
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      Object.entries(appliedProviderFilters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      return apiRequest(`/api/transactions?${params}`);
    }
  });
  const paymentsQuery = useQuery({
    queryKey: ["payments", "list", page, paymentStatus, appliedPaymentSearch],
    enabled: view === "payment-requests",
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (paymentStatus) params.set("status", paymentStatus);
      if (appliedPaymentSearch) params.set("search", appliedPaymentSearch);
      return apiRequest(`/api/payments?${params}`);
    }
  });
  const exportMutation = useMutation({
    mutationFn: () => {
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      return downloadReport(`/api/analytics/reports/transactions?from=${from}&to=${to}&format=csv`, `transactions-${from}-to-${to}.csv`);
    },
    onSuccess: () => setToast({ type: "success", message: "Transactions exported successfully" }),
    onError: (requestError) => setError(requestError.message)
  });

  const paymentItems = paymentsQuery.data?.payments || [];
  const providerItems = providerTransactionsQuery.data?.transactions || [];
  const paymentPagination = paymentsQuery.data?.pagination || { page, pages: 1, total: 0 };
  const providerPagination = providerTransactionsQuery.data?.pagination || { page, pages: 1, total: 0 };
  const isPaymentView = view === "payment-requests";
  const activeQuery = isPaymentView ? paymentsQuery : providerTransactionsQuery;
  const items = isPaymentView ? paymentItems : providerItems;
  const pagination = isPaymentView ? paymentPagination : providerPagination;
  const currentPage = pagination.page || page;
  const pages = pagination.pages || 1;
  const total = pagination.total || 0;
  const loading = activeQuery.isLoading;
  const queryError = activeQuery.error?.message || "";
  const visiblePaymentQueryError = queryError === dismissedPaymentQueryError ? "" : queryError;
  const exporting = exportMutation.isPending;

  function loadProvider(nextPage = 1) {
    setError("");
    setPage(nextPage);
  }

  function applyProviderFilters(event) {
    event.preventDefault();
    setError("");
    setPage(1);
    setAppliedProviderFilters({
      ...providerFilters,
      search: providerFilters.search.trim()
    });
  }

  function loadPayments(nextPage = 1, nextStatus = paymentStatus) {
    const nextSearch = paymentSearch.trim();
    setError("");
    setDismissedPaymentQueryError("");
    setPaymentSearch(nextSearch);
    setAppliedPaymentSearch(nextSearch);
    setPaymentStatus(nextStatus);
    setPage(nextPage);
  }

  function retryLoad() {
    if (isPaymentView && paymentSearch.trim() !== appliedPaymentSearch) {
      loadPayments(1);
      return;
    }

    setError("");
    setDismissedPaymentQueryError("");
    activeQuery.refetch();
  }

  function clearProviderFilters() {
    setError("");
    setProviderFilters(EMPTY_PROVIDER_FILTERS);
    setAppliedProviderFilters(EMPTY_PROVIDER_FILTERS);
    setPage(1);
  }

  function clearPaymentFilters() {
    setError("");
    setDismissedPaymentQueryError("");
    setPaymentStatus("");
    setPaymentSearch("");
    setAppliedPaymentSearch("");
    setPage(1);
  }

  return (
    <div className="page-stack">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <PageHeading
        eyebrow="TRANSACTION HISTORY"
        title="Transactions"
        description="Review provider-recorded transactions or switch to Payment Requests to manage collection requests."
        actions={isPaymentView && (
          <button className="button button-subtle" type="button" disabled={exporting} onClick={() => exportMutation.mutate()}>
            <Download size={15} /> {exporting ? "Preparing…" : "Export CSV"}
          </button>
        )}
      />
      <ErrorNotice
        message={error || (isPaymentView ? visiblePaymentQueryError : "")}
        onDismiss={() => {
          setError("");
          setDismissedPaymentQueryError(queryError);
        }}
      />
      <div className="view-tabs" role="group" aria-label="Transaction history views">
        <button
          type="button"
          aria-pressed={!isPaymentView}
          className={!isPaymentView ? "view-tab is-active" : "view-tab"}
          onClick={() => { setView("provider"); setPage(1); setError(""); }}
        >
          Provider Transactions
        </button>
        <button
          type="button"
          aria-pressed={isPaymentView}
          className={isPaymentView ? "view-tab is-active" : "view-tab"}
          onClick={() => { setView("payment-requests"); setPage(1); setError(""); }}
        >
          Payment Requests
        </button>
      </div>

      <section className="surface table-surface" aria-label={isPaymentView ? "Payment Request history" : "Provider Transaction history"}>
        {isPaymentView ? (
          <>
            <div className="table-toolbar">
              <div className="search-field">
                <Search size={16} />
                <input
                  value={paymentSearch}
                  onChange={(event) => setPaymentSearch(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && loadPayments(1)}
                  placeholder="Search reference, phone or receipt"
                />
                <button type="button" onClick={() => loadPayments(1)}>Search</button>
              </div>
              <label className="filter-label">
                Status
                <select value={paymentStatus} onChange={(event) => loadPayments(1, event.target.value)}>
                  <option value="">All statuses</option>
                  {"SUCCESS,PENDING,FAILED,CANCELLED,TIMEOUT".split(",").map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            {loading ? (
              <SkeletonTable rows={6} cols={7} />
            ) : (error || queryError) && !items.length ? (
              <ErrorState message={error || queryError} onRetry={retryLoad} />
            ) : items.length ? (
              <>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Payment Request</th>
                        <th>Customer</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Receipt</th>
                        <th>Created</th>
                        <th>Checkout</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <span className="table-primary">{item.reference}</span>
                            <small className="table-secondary">{item.description || "Payment request"}</small>
                          </td>
                          <td>
                            <span>{item.phone_number}</span>
                            <small className="table-secondary">{item.customer_name || "Merchant request"}</small>
                          </td>
                          <td className="amount-cell">{formatKes(item.amount)}</td>
                          <td><StatusBadge status={item.status} pulse={item.status === "PENDING"} /></td>
                          <td className="monospace">{item.receipt_number || "—"}</td>
                          <td>{formatDate(item.created_at)}</td>
                          <td className="monospace">{item.checkout_request_id || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="table-pagination">
                  <span>{total} Payment Request{total === 1 ? "" : "s"}</span>
                  <div>
                    <button className="icon-button" type="button" disabled={currentPage <= 1} onClick={() => loadPayments(currentPage - 1)} aria-label="Previous page">
                      <ChevronLeft size={16} />
                    </button>
                    <span>Page {currentPage} of {Math.max(1, pages)}</span>
                    <button className="icon-button" type="button" disabled={currentPage >= pages} onClick={() => loadPayments(currentPage + 1)} aria-label="Next page">
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                title="No Payment Requests found"
                description="Create a Payment Request or adjust your filters to review request history."
                action={<button className="button button-secondary" type="button" onClick={clearPaymentFilters}>Clear filters</button>}
                icon={<ShieldAlert size={16} />}
              />
            )}
          </>
        ) : (
          <>
            <form className="table-toolbar provider-transaction-filters" onSubmit={applyProviderFilters}>
              <div className="search-field">
                <Search size={16} />
                <input
                  aria-label="Search provider reference or receipt"
                  value={providerFilters.search}
                  onChange={(event) => setProviderFilters({ ...providerFilters, search: event.target.value })}
                  placeholder="Provider reference or receipt"
                />
              </div>
              <label className="filter-label">
                Provider outcome
                <select
                  value={providerFilters.providerOutcome}
                  onChange={(event) => setProviderFilters({ ...providerFilters, providerOutcome: event.target.value })}
                >
                  <option value="">All outcomes</option>
                  {["SUCCESS", "FAILED", "CANCELLED"].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="filter-label">
                Verification status
                <select
                  value={providerFilters.verificationStatus}
                  onChange={(event) => setProviderFilters({ ...providerFilters, verificationStatus: event.target.value })}
                >
                  <option value="">All verification statuses</option>
                  <option value="MATCH">Match</option>
                  <option value="MISMATCH">Mismatch</option>
                  <option value="NO_CALLBACK">No callback</option>
                  <option value="UNVERIFIED">Unverified</option>
                </select>
              </label>
              <label className="filter-label">
                From
                <input
                  aria-label="From date"
                  type="date"
                  value={providerFilters.from}
                  onChange={(event) => setProviderFilters({ ...providerFilters, from: event.target.value })}
                />
              </label>
              <label className="filter-label">
                To
                <input
                  aria-label="To date"
                  type="date"
                  value={providerFilters.to}
                  onChange={(event) => setProviderFilters({ ...providerFilters, to: event.target.value })}
                />
              </label>
              <button className="button button-secondary" type="submit">Apply filters</button>
            </form>

            <p className="provider-verification-note">
              A matching provider result does not independently verify every callback-reported field. Values without independent evidence are labeled below.
            </p>

            {loading ? (
              <SkeletonTable rows={6} cols={6} />
            ) : queryError && !providerItems.length ? (
              <ErrorState
                title="Provider Transaction history unavailable"
                message={`Provider Transactions could not be loaded (${queryError}). Payment Requests are a separate record type and are not shown here.`}
                onRetry={retryLoad}
              />
            ) : providerItems.length ? (
              <>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Provider reference</th>
                        <th>Amount received</th>
                        <th>Provider outcome</th>
                        <th>Verification status</th>
                        <th>Receipt</th>
                        <th>Transaction date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {providerItems.map((item) => {
                        const unverifiedFields = item.unverifiedCallbackFields || [];
                        return (
                          <tr key={item.id}>
                            <td>
                              <span className="monospace">{item.providerReference || "—"}</span>
                              {unverifiedFields.includes("providerReference") && (
                                <small className="table-secondary">Unverified callback-reported</small>
                              )}
                            </td>
                            <td className="amount-cell">
                              {item.receivedAmount == null ? "—" : formatKes(item.receivedAmount)}
                              {unverifiedFields.includes("receivedAmount") && (
                                <small className="table-secondary">Unverified callback-reported</small>
                              )}
                            </td>
                            <td>
                              <StatusBadge status={item.providerOutcome} />
                              {unverifiedFields.includes("providerOutcome") && (
                                <small className="table-secondary">Unverified callback-reported</small>
                              )}
                            </td>
                            <td><StatusBadge status={item.verificationStatus} /></td>
                            <td>
                              <span className="monospace">{item.receipt || "—"}</span>
                              {unverifiedFields.includes("receipt") && (
                                <small className="table-secondary">Unverified callback-reported</small>
                              )}
                            </td>
                            <td>
                              <span>{formatDate(item.transactionDate)}</span>
                              {unverifiedFields.includes("transactionDate") && (
                                <small className="table-secondary">Unverified callback-reported</small>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="table-pagination">
                  <span>{total} Provider Transaction{total === 1 ? "" : "s"}</span>
                  <div>
                    <button className="icon-button" type="button" disabled={currentPage <= 1} onClick={() => loadProvider(currentPage - 1)} aria-label="Previous page">
                      <ChevronLeft size={16} />
                    </button>
                    <span>Page {currentPage} of {Math.max(1, pages)}</span>
                    <button className="icon-button" type="button" disabled={currentPage >= pages} onClick={() => loadProvider(currentPage + 1)} aria-label="Next page">
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                title="No Provider Transactions found"
                description="Adjust the filters to review provider transaction history."
                action={<button className="button button-secondary" type="button" onClick={clearProviderFilters}>Clear filters</button>}
                icon={<ShieldAlert size={16} />}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
