import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, RotateCw, ShieldCheck } from "lucide-react";

import { apiRequest } from "../api.js";
import { useAuth } from "../state/auth.jsx";
import { EmptyState, ErrorNotice, ErrorState, Modal, PageHeading, SkeletonTable, StatusBadge, formatDate } from "../components/ui.jsx";

export default function AdminPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === "ADMIN";
  const [retrying, setRetrying] = useState(null);
  const [retryReason, setRetryReason] = useState("");
  const [retryEvidence, setRetryEvidence] = useState("");
  const [dismissedError, setDismissedError] = useState("");
  const [exceptionStatus, setExceptionStatus] = useState("OPEN");
  const [exceptionPage, setExceptionPage] = useState(1);
  const [resolvingException, setResolvingException] = useState(null);
  const [resolution, setResolution] = useState("RESOLVED");
  const [resolutionReason, setResolutionReason] = useState("");
  const [resolutionEvidence, setResolutionEvidence] = useState("");

  const webhookQuery = useQuery({
    queryKey: ["admin", "webhook-events", 10],
    queryFn: async () => {
      const result = await apiRequest("/api/admin/webhook-events?limit=10");
      return result.events || result.webhookEvents || [];
    },
    enabled: isAdmin
  });
  const auditQuery = useQuery({
    queryKey: ["admin", "audit-logs", 10],
    queryFn: async () => {
      const result = await apiRequest("/api/admin/audit-logs?limit=10");
      return result.auditLogs || [];
    },
    enabled: isAdmin
  });
  const operationsQuery = useQuery({
    queryKey: ["admin", "operations"],
    queryFn: () => apiRequest("/api/admin/operations"),
    enabled: isAdmin
  });
  const settlementExceptionsQuery = useQuery({
    queryKey: ["admin", "settlement-exceptions", exceptionStatus, exceptionPage],
    queryFn: () => apiRequest(
      `/api/admin/settlement-exceptions?status=${exceptionStatus}&page=${exceptionPage}&limit=10`
    ),
    enabled: isAdmin
  });

  const retryMutation = useMutation({
    mutationFn: ({ eventId, reason, supportingEvidence }) => apiRequest(
      `/api/admin/webhook-events/${eventId}/retry`,
      {
        method: "POST",
        body: JSON.stringify({ reason, supportingEvidence })
      }
    ),
    onSuccess: async () => {
      setRetrying(null);
      setRetryReason("");
      setRetryEvidence("");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    }
  });
  const resolutionMutation = useMutation({
    mutationFn: ({ exception, resolution: decision, reason, supportingEvidence }) => apiRequest(
      `/api/admin/settlement-exceptions/${exception.id}/resolve`,
      {
        method: "POST",
        body: JSON.stringify({
          merchantId: exception.merchantId,
          resolution: decision,
          reason,
          supportingEvidence
        })
      }
    ),
    onSuccess: async () => {
      setResolvingException(null);
      setResolutionReason("");
      setResolutionEvidence("");
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    }
  });

  async function retryWebhook(event) {
    event.preventDefault();
    if (!retrying) return;
    retryMutation.mutate({
      eventId: retrying.id,
      reason: retryReason,
      supportingEvidence: retryEvidence
    });
  }

  function recordResolution(event) {
    event.preventDefault();
    if (!resolvingException || resolutionReason.trim().length < 8 || resolutionEvidence.trim().length < 1) return;
    resolutionMutation.mutate({
      exception: resolvingException,
      resolution,
      reason: resolutionReason.trim(),
      supportingEvidence: resolutionEvidence.trim()
    });
  }

  const webhooks = webhookQuery.data || [];
  const auditLogs = auditQuery.data || [];
  const settlementExceptions = settlementExceptionsQuery.data?.exceptions || [];
  const exceptionPagination = settlementExceptionsQuery.data?.pagination || {
    page: exceptionPage,
    pages: 1,
    total: settlementExceptions.length
  };
  const operations = operationsQuery.data?.operations || null;
  const loading = webhookQuery.isLoading || auditQuery.isLoading || operationsQuery.isLoading;
  const requestError = retryMutation.error?.message
    || resolutionMutation.error?.message
    || webhookQuery.error?.message
    || auditQuery.error?.message
    || operationsQuery.error?.message
    || "";
  const error = requestError === dismissedError ? "" : requestError;

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="page-stack">
        <PageHeading eyebrow="ADMIN" title="Access restricted" description="Administrative controls are protected and only visible to users with the ADMIN role." />
        <section className="surface settings-section">
          <div className="settings-title">
            <div className="metric-icon metric-red"><AlertTriangle size={18} /></div>
            <div>
              <h3>Unauthorized</h3>
              <p>This workspace is not authorized to access the administrative system.</p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="ADMIN CONSOLE"
        title="System activity"
        description="Review webhook reliability and audit-level activity for the platform."
      />
      <ErrorNotice
        message={error}
        onDismiss={() => {
          retryMutation.reset();
          setDismissedError(requestError);
        }}
      />

      <section className="surface table-surface settlement-exceptions" aria-label="Settlement exception queue">
        <div className="table-toolbar">
          <div className="settings-title" style={{ padding: 0, border: 0 }}>
            <div className="metric-icon metric-red"><AlertTriangle size={18} /></div>
            <div>
              <h3 style={{ margin: 0 }}>Settlement exceptions</h3>
              <small>Admin-wide reconciliation review and decision history</small>
            </div>
          </div>
          <label className="filter-label">
            Status
            <select
              aria-label="Exception status"
              value={exceptionStatus}
              onChange={(event) => {
                setExceptionStatus(event.target.value);
                setExceptionPage(1);
              }}
            >
              <option value="OPEN">OPEN</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DISMISSED">DISMISSED</option>
              <option value="ALL">All statuses</option>
            </select>
          </label>
        </div>
        <div className="settlement-record-only-note" role="note">
          Decisions are record-only. They do not create or fabricate Provider Transactions, change provider outcomes or settlement evidence, alter allocations or Customer Credit, or modify any other financial records. The expected append-only history API is provisional: the current backend resolve handler overwrites one decision, so revisions require backend support before they can be safely recorded.
        </div>
        {settlementExceptionsQuery.isLoading ? (
          <SkeletonTable rows={3} cols={4} />
        ) : settlementExceptionsQuery.error ? (
          <ErrorState
            title="Admin-wide exception queue unavailable"
            message={`The provisional GET /api/admin/settlement-exceptions collection is unavailable. No merchant-only fallback is used. ${settlementExceptionsQuery.error.message}`}
            onRetry={() => settlementExceptionsQuery.refetch()}
          />
        ) : settlementExceptions.length ? (
          <>
            <div className="settlement-exception-list">
              {settlementExceptions.map((exception) => (
                <article className="settlement-exception" key={exception.id}>
                  <div className="settlement-exception-heading">
                    <div>
                      <strong>{exception.merchantName || "Merchant"}</strong>
                      <small>Merchant ID: {exception.merchantId || "—"}</small>
                    </div>
                    <div className="settlement-exception-badges">
                      <StatusBadge status={exception.type || "UNKNOWN"} />
                      <StatusBadge status={exception.status || "OPEN"} />
                    </div>
                  </div>
                  <dl className="settlement-exception-details">
                    <div><dt>Exception</dt><dd>{exception.details || "Settlement reconciliation exception"}</dd></div>
                    <div><dt>Evidence</dt><dd>{exception.evidenceDetails || "No evidence details supplied."}</dd></div>
                    <div><dt>Conflict</dt><dd>{exception.conflictDetails || "No conflict details supplied."}</dd></div>
                    <div><dt>Reported</dt><dd>{formatDate(exception.createdAt)}</dd></div>
                  </dl>
                  <div className="settlement-resolution-history">
                    <h4>Resolution history</h4>
                    {exception.resolutionHistory?.length ? exception.resolutionHistory.map((entry) => (
                      <div className="settlement-resolution-entry" key={entry.id}>
                        <div>
                          <StatusBadge status={entry.resolution} />
                          <strong>{entry.actorName || entry.actor?.name || entry.actor?.email || "Admin"}</strong>
                          <time>{formatDecisionTime(entry.createdAt || entry.decidedAt)}</time>
                        </div>
                        <p><b>Reason:</b> {entry.reason}</p>
                        <p><b>Supporting evidence:</b> {entry.supportingEvidence}</p>
                      </div>
                    )) : (
                      <p className="settlement-no-history">No decisions recorded.</p>
                    )}
                  </div>
                  <div className="settlement-exception-actions">
                    <button
                      className="button button-subtle"
                      type="button"
                      onClick={() => {
                        resolutionMutation.reset();
                        setResolution("RESOLVED");
                        setResolutionReason("");
                        setResolutionEvidence("");
                        setResolvingException(exception);
                      }}
                    >
                      {exception.resolutionHistory?.length ? "Record superseding decision" : "Record decision"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <div className="table-pagination">
              <span>{exceptionPagination.total ?? settlementExceptions.length} exception{exceptionPagination.total === 1 ? "" : "s"}</span>
              <div>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Previous exception page"
                  disabled={(exceptionPagination.page || exceptionPage) <= 1}
                  onClick={() => setExceptionPage((exceptionPagination.page || exceptionPage) - 1)}
                >‹</button>
                <span>Page {exceptionPagination.page || exceptionPage} of {Math.max(1, exceptionPagination.pages || 1)}</span>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Next exception page"
                  disabled={(exceptionPagination.page || exceptionPage) >= (exceptionPagination.pages || 1)}
                  onClick={() => setExceptionPage((exceptionPagination.page || exceptionPage) + 1)}
                >›</button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title={`No ${exceptionStatus === "ALL" ? "" : `${exceptionStatus.toLowerCase()} `}settlement exceptions`}
            description="Exceptions from merchant settlement reconciliation will appear here."
          />
        )}
      </section>

      {loading ? (
        <SkeletonTable rows={6} cols={5} />
      ) : (
        <>
          {operations && (
            <section className="reconciliation-summary" aria-label="Operations overview">
              {Object.entries(operations).slice(0, 4).map(([key, value]) => (
                <article key={key}>
                  <span><ShieldCheck size={16} /></span>
                  <div><small>{key.replace(/([A-Z])/g, " $1").replace(/^./, (part) => part.toUpperCase())}</small><strong>{typeof value === "number" ? value : "—"}</strong></div>
                </article>
              ))}
            </section>
          )}

          <section className="surface table-surface">
            <div className="table-toolbar">
              <div className="settings-title" style={{ padding: 0, border: 0 }}>
                <div className="metric-icon metric-green"><ShieldCheck size={18} /></div>
                <div>
                  <h3 style={{ margin: 0 }}>Webhook events</h3>
                </div>
              </div>
            </div>
            {webhooks.length ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Event type</th>
                      <th>Status</th>
                      <th>Attempted</th>
                      <th>Seen</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {webhooks.map((event) => (
                      <tr key={event.id}>
                        <td className="table-primary">{event.source || "M-Pesa"}</td>
                        <td>{event.event_type || "callback"}</td>
                        <td><StatusBadge status={event.status || "PENDING"} /></td>
                        <td>{event.retry_count ?? 0}</td>
                        <td>{formatDate(event.created_at)}</td>
                        <td>
                          {event.status === "FAILED" && (
                            <button
                              className="row-action"
                              type="button"
                              onClick={() => {
                                retryMutation.reset();
                                setDismissedError("");
                                setRetrying(event);
                              }}
                            >
                              <RotateCw size={14} /> Retry
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No webhook events" description="Platform callback activity will appear here once webhooks are received." />
            )}
          </section>

          <section className="surface table-surface">
            <div className="table-toolbar">
              <div className="settings-title" style={{ padding: 0, border: 0 }}>
                <div className="metric-icon metric-blue"><ShieldCheck size={18} /></div>
                <div>
                  <h3 style={{ margin: 0 }}>Audit logs</h3>
                </div>
              </div>
            </div>
            {auditLogs.length ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Action</th>
                      <th>Action type</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="table-primary">{entry.user_name || entry.user_id || "System"}</td>
                        <td>{entry.action || "Audit event"}</td>
                        <td>{entry.action_type || "system"}</td>
                        <td>{formatDate(entry.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No audit entries" description="Audit log entries will show here when privileged actions are recorded." />
            )}
          </section>
        </>
      )}
      {retrying && (
        <Modal title="Retry webhook event" onClose={() => !retryMutation.isPending && setRetrying(null)}>
          <form className="stack-form" onSubmit={retryWebhook}>
            <div className="form-note">
              Retry is an audited operator action. Provide a reason and supporting evidence.
            </div>
            <label>
              Reason
              <textarea
                required
                minLength="8"
                maxLength="1000"
                value={retryReason}
                onChange={(event) => setRetryReason(event.target.value)}
                placeholder="Why is this retry authorized?"
              />
            </label>
            <label>
              Supporting evidence
              <textarea
                required
                minLength="1"
                maxLength="4000"
                value={retryEvidence}
                onChange={(event) => setRetryEvidence(event.target.value)}
                placeholder="Reference provider responses or operational evidence"
              />
            </label>
            <div className="modal-actions">
              <button className="button button-subtle" type="button" disabled={retryMutation.isPending} onClick={() => setRetrying(null)}>
                Cancel
              </button>
              <button className="button button-primary" type="submit" disabled={retryMutation.isPending || retryReason.length < 8 || retryEvidence.length < 1}>
                {retryMutation.isPending ? "Retrying…" : "Retry webhook"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {resolvingException && (
        <Modal
          title={resolutionMutation.isSuccess ? "Decision recorded" : "Record settlement decision"}
          onClose={() => !resolutionMutation.isPending && setResolvingException(null)}
          wide
        >
          <form className="stack-form" onSubmit={recordResolution}>
            <div className="form-note">
              A RESOLVED decision means evidence shows the discrepancy was addressed. DISMISSED means it was non-actionable or a false positive. A later decision supersedes the current status without replacing prior history when the provisional append-only API is available.
            </div>
            {resolutionMutation.error && <ErrorNotice message={resolutionMutation.error.message} />}
            <label>
              Decision
              <select value={resolution} onChange={(event) => setResolution(event.target.value)} disabled={resolutionMutation.isPending}>
                <option value="RESOLVED">RESOLVED — discrepancy addressed</option>
                <option value="DISMISSED">DISMISSED — non-actionable / false positive</option>
              </select>
            </label>
            <label>
              Reason <small>Required · 8–1000 characters</small>
              <textarea
                required
                minLength="8"
                maxLength="1000"
                value={resolutionReason}
                onChange={(event) => setResolutionReason(event.target.value)}
                disabled={resolutionMutation.isPending}
                placeholder="Explain the basis for this decision"
              />
            </label>
            <label>
              Supporting evidence <small>Required · 1–4000 characters; text or reference only, no uploads</small>
              <textarea
                required
                minLength="1"
                maxLength="4000"
                value={resolutionEvidence}
                onChange={(event) => setResolutionEvidence(event.target.value)}
                disabled={resolutionMutation.isPending}
                placeholder="Describe or reference evidence supporting the decision"
              />
            </label>
            <div className="modal-actions">
              <button className="button button-subtle" type="button" disabled={resolutionMutation.isPending} onClick={() => setResolvingException(null)}>
                Cancel
              </button>
              <button
                className="button button-primary"
                type="submit"
                disabled={resolutionMutation.isPending || resolutionReason.trim().length < 8 || resolutionReason.length > 1000 || resolutionEvidence.trim().length < 1 || resolutionEvidence.length > 4000}
              >
                {resolutionMutation.isPending ? "Recording…" : "Record decision"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function formatDecisionTime(value) {
  if (!value) return "Time unavailable";
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
