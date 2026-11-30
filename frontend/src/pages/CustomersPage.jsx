import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Search } from "lucide-react";

import { apiRequest } from "../api.js";
import {
  EmptyState,
  ErrorNotice,
  ErrorState,
  formatKes,
  PageHeading,
  SkeletonTable,
  formatDate,
  Modal,
  Toast
} from "../components/ui.jsx";

export default function CustomersPage() {
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [allocationAmount, setAllocationAmount] = useState("");
  const queryClient = useQueryClient();

  const invoicesQuery = useQuery({
    queryKey: ["customers", "invoice-derived"],
    queryFn: () => apiRequest("/api/invoices?limit=200")
  });

  const customerDetailMutation = useMutation({
    mutationFn: async (invoice) => {
      const detail = await apiRequest(`/api/invoices/${invoice.id}`);
      const customerId = detail.invoice?.customer?.id;
      if (!customerId) throw new Error("This invoice has no reliable customer accounting record.");
      const accounting = await apiRequest(`/api/customers/${customerId}/accounting`);
      return {
        invoice: detail.invoice,
        accounting: accounting.accounting
      };
    },
    onSuccess: (result) => {
      setSelectedInvoiceId(result.invoice.id);
      setSelectedCustomer(result);
      setError("");
    },
    onError: (requestError) => setError(requestError.message)
  });

  const oldestAllocationMutation = useMutation({
    mutationFn: ({ customerId, amount }) => apiRequest(
      `/api/customers/${customerId}/credit/allocate-oldest`,
      {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ amount })
      }
    ),
    onSuccess: () => {
      setAllocationAmount("");
      setToast({ type: "success", message: "Available customer credit allocated to oldest eligible invoices." });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      if (selectedInvoiceId) customerDetailMutation.mutate({ id: selectedInvoiceId });
    },
    onError: (requestError) => setError(requestError.message)
  });

  const map = new Map();
  for (const invoice of invoicesQuery.data?.invoices || []) {
    const name = invoice.customer_name || "Unidentified customer";
    const phone = invoice.customer_phone || "—";
    const current = map.get(phone || name) || {
      id: invoice.id,
      name,
      phone,
      email: "—",
      lastInvoice: invoice.created_at,
      purchases: 0
    };
    current.purchases += 1;
    current.lastInvoice = invoice.created_at;
    map.set(phone || name, current);
  }

  const customers = Array.from(map.values()).filter((customer) =>
    customer.name.toLowerCase().includes(search.toLowerCase()) ||
    customer.phone.toLowerCase().includes(search.toLowerCase())
  );
  const loading = invoicesQuery.isLoading;
  const queryError = invoicesQuery.error?.message || "";

  function openCustomer(invoice) {
    customerDetailMutation.mutate(invoice);
  }

  function allocateOldest() {
    if (!selectedCustomer?.accounting?.customerId || !allocationAmount) return;
    oldestAllocationMutation.mutate({
      customerId: selectedCustomer.accounting.customerId,
      amount: Number(allocationAmount)
    });
  }

  return (
    <div className="page-stack">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <PageHeading
        eyebrow="RELATIONSHIP MANAGEMENT"
        title="Customers"
        description="Review the customers recorded through your merchant invoices and payment flows."
      />
      <ErrorNotice message={error || queryError} onDismiss={() => setError("")} />
      <section className="surface table-surface">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customer or phone number"
            />
          </div>
        </div>

        {loading ? (
          <SkeletonTable rows={5} cols={5} />
        ) : (error || queryError) && !customers.length ? (
          <ErrorState message={error || queryError} onRetry={() => invoicesQuery.refetch()} />
        ) : customers.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Invoices</th>
                  <th>Latest invoice</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={`${customer.name}-${customer.phone}`} className="clickable-row" onClick={() => openCustomer(customer)}>
                    <td>
                      <span className="table-primary">{customer.name}</span>
                      <small className="table-secondary">{customer.email || "No email on record"}</small>
                    </td>
                    <td>{customer.phone}</td>
                    <td>{customer.purchases}</td>
                    <td>{formatDate(customer.lastInvoice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No customer records available"
            description="The current backend does not expose a dedicated customer API yet. Customer records shown here are inferred only from invoice data."
            icon={<Building2 size={16} />}
          />
        )}
      </section>

      {selectedCustomer && (
        <Modal
          title={selectedCustomer.accounting.customerName || "Customer accounting"}
          wide
          onClose={() => {
            setSelectedCustomer(null);
            setSelectedInvoiceId(null);
            setAllocationAmount("");
          }}
        >
          <div className="detail-grid">
            <div className="detail-item">
              <small>Available customer credit</small>
              <strong>{formatKes(selectedCustomer.accounting.availableCredit)}</strong>
            </div>
            <div className="detail-item">
              <small>Invoice context</small>
              <strong>{selectedCustomer.invoice.invoice_number}</strong>
            </div>
            <div className="detail-item">
              <small>Outstanding balance</small>
              <strong>{formatKes(selectedCustomer.invoice.accounting?.outstandingAmount ?? 0)}</strong>
            </div>
          </div>

          <div className="form-note">
            Allocation reversals are accounting corrections, not refunds. Customer credit is restricted to this merchant and customer.
          </div>

          <div className="stack-form" style={{ marginTop: 14 }}>
            <label>
              Allocate oldest-first amount (KES)
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={selectedCustomer.accounting.availableCredit}
                value={allocationAmount}
                onChange={(event) => setAllocationAmount(event.target.value)}
                placeholder="0.00"
              />
            </label>
            <div className="modal-actions">
              <button
                className="button button-primary"
                type="button"
                disabled={
                  oldestAllocationMutation.isPending ||
                  !allocationAmount ||
                  Number(allocationAmount) <= 0 ||
                  Number(allocationAmount) > Number(selectedCustomer.accounting.availableCredit)
                }
                onClick={allocateOldest}
              >
                {oldestAllocationMutation.isPending ? "Allocating…" : "Allocate oldest first"}
              </button>
            </div>
          </div>

          <div className="detail-section-title">Credit ledger</div>
          {selectedCustomer.accounting.ledger?.length ? (
            selectedCustomer.accounting.ledger.map((entry) => (
              <div className="transaction-attempt" key={entry.id}>
                <span>
                  <strong>{entry.entryType.replaceAll("_", " ").toLowerCase()}</strong>
                  <small>{entry.direction} · {formatDate(entry.createdAt)}</small>
                </span>
                <strong>{formatKes(entry.amount)}</strong>
              </div>
            ))
          ) : (
            <p className="muted-copy">No customer credit ledger entries.</p>
          )}
        </Modal>
      )}
    </div>
  );
}
