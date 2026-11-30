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

export default function TransactionsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [dismissedQueryError, setDismissedQueryError] = useState("");

  const paymentsQuery = useQuery({
    queryKey: ["payments", "list", page, status, appliedSearch],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (status) params.set("status", status);
      if (appliedSearch) params.set("search", appliedSearch);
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

  const items = paymentsQuery.data?.payments || [];
  const pagination = paymentsQuery.data?.pagination || { page, pages: 1, total: 0 };
  const currentPage = pagination.page || page;
  const pages = pagination.pages || 1;
  const total = pagination.total || 0;
  const loading = paymentsQuery.isLoading;
  const queryError = paymentsQuery.error?.message || "";
  const visibleQueryError = queryError === dismissedQueryError ? "" : queryError;
  const exporting = exportMutation.isPending;

  function load(nextPage = 1, nextStatus = status) {
    const nextSearch = search.trim();
    setError("");
    setDismissedQueryError("");
    setSearch(nextSearch);
    setAppliedSearch(nextSearch);
    setStatus(nextStatus);
    setPage(nextPage);
  }

  function exportCsv() {
    exportMutation.mutate();
  }

  function retryLoad() {
    if (search.trim() !== appliedSearch) {
      load(1);
      return;
    }

    setError("");
    setDismissedQueryError("");
    paymentsQuery.refetch();
  }

  function clearFilters() {
    setError("");
    setDismissedQueryError("");
    setStatus("");
    setSearch("");
    setAppliedSearch("");
    setPage(1);
  }

  return (
    <div className="page-stack">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <PageHeading
        eyebrow="TRANSACTION HISTORY"
        title="Transactions"
        description="The current view shows Payment Requests. A dedicated Provider Transaction collection endpoint is required for provider-level transaction history."
        actions={
          <button className="button button-subtle" type="button" disabled={exporting} onClick={exportCsv}>
            <Download size={15} /> {exporting ? "Preparing…" : "Export CSV"}
          </button>
        }
      />
      <ErrorNotice
        message={error || visibleQueryError}
        onDismiss={() => {
          setError("");
          setDismissedQueryError(queryError);
        }}
      />
      <section className="surface table-surface">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && load(1)}
              placeholder="Search reference, phone or receipt"
            />
            <button type="button" onClick={() => load(1)}>Search</button>
          </div>
          <label className="filter-label">
            Status
            <select value={status} onChange={(event) => load(1, event.target.value)}>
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
                    <th>Reference</th>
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
              <span>{total} transaction{total === 1 ? "" : "s"}</span>
              <div>
                <button className="icon-button" type="button" disabled={currentPage <= 1} onClick={() => load(currentPage - 1)} aria-label="Previous page">
                  <ChevronLeft size={16} />
                </button>
                <span>Page {currentPage} of {Math.max(1, pages)}</span>
                <button className="icon-button" type="button" disabled={currentPage >= pages} onClick={() => load(currentPage + 1)} aria-label="Next page">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title="No transactions found"
            description="Create a payment request or adjust your filters to review transaction history."
            action={<button className="button button-secondary" type="button" onClick={clearFilters}>Clear filters</button>}
            icon={<ShieldAlert size={16} />}
          />
        )}
      </section>
    </div>
  );
}
