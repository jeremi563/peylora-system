import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  FileUp,
  RefreshCcw,
  ShieldCheck,
  Upload
} from "lucide-react";

import { apiRequest, downloadReport } from "../api.js";
import {
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
  PageHeading,
  StatusBadge,
  Toast,
  formatDate,
  formatKes
} from "../components/ui.jsx";

function reconcileKey(path) {
  return ["reconciliation", path];
}

export default function ReconciliationPage() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState(null);
  const [error, setError] = useState("");
  const [profileId, setProfileId] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [matchingImportId, setMatchingImportId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [depositId, setDepositId] = useState("");
  const [accountAlias, setAccountAlias] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [accountLast4, setAccountLast4] = useState("");

  const profiles = useQuery({
    queryKey: reconcileKey("profiles"),
    queryFn: () => apiRequest("/api/settlement-evidence/profiles")
  });
  const imports = useQuery({
    queryKey: reconcileKey("imports"),
    queryFn: () => apiRequest("/api/settlement-evidence/imports")
  });
  const matches = useQuery({
    queryKey: reconcileKey("matches"),
    queryFn: () => apiRequest("/api/settlement-matching/matches")
  });
  const exceptions = useQuery({
    queryKey: reconcileKey("exceptions"),
    queryFn: () => apiRequest("/api/settlement-matching/exceptions")
  });
  const accounts = useQuery({
    queryKey: reconcileKey("bank-accounts"),
    queryFn: () => apiRequest("/api/settlement/bank-accounts")
  });
  const deposits = useQuery({
    queryKey: reconcileKey("bank-deposits"),
    queryFn: () => apiRequest("/api/settlement/bank-deposits")
  });
  const snapshots = useQuery({
    queryKey: reconcileKey("snapshots"),
    queryFn: () => apiRequest("/api/settlement-reconciliation-runs")
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!selectedFile || !profileId) {
        throw new Error("Choose a source profile and evidence file.");
      }
      const form = new FormData();
      form.append("profileId", profileId);
      form.append("file", selectedFile);
      return apiRequest("/api/settlement-evidence/imports", {
        method: "POST",
        body: form
      });
    },
    onSuccess: (result) => {
      setSelectedFile(null);
      setToast({
        type: "success",
        message: result.duplicate ? "Evidence import was already recorded." : "Evidence import completed."
      });
      queryClient.invalidateQueries({ queryKey: reconcileKey("imports") });
    },
    onError: (requestError) => setError(requestError.message)
  });

  const matchingMutation = useMutation({
    mutationFn: () => apiRequest("/api/settlement-matching/run", {
      method: "POST",
      body: JSON.stringify({ importId: matchingImportId || undefined })
    }),
    onSuccess: () => {
      setToast({ type: "success", message: "Settlement matching was rerun." });
      queryClient.invalidateQueries({ queryKey: reconcileKey("matches") });
      queryClient.invalidateQueries({ queryKey: reconcileKey("exceptions") });
    },
    onError: (requestError) => setError(requestError.message)
  });

  const depositMutation = useMutation({
    mutationFn: (body) => apiRequest("/api/settlement/bank-deposits", {
      method: "POST",
      body: JSON.stringify(body)
    }),
    onSuccess: (result) => {
      setToast({
        type: "success",
        message: result.duplicate ? "Bank deposit was already recorded." : "Bank deposit recorded."
      });
      queryClient.invalidateQueries({ queryKey: reconcileKey("bank-deposits") });
    },
    onError: (requestError) => setError(requestError.message)
  });

  const batchDepositMutation = useMutation({
    mutationFn: () => apiRequest("/api/settlement/batch-deposit-reconciliation", {
      method: "POST",
      body: JSON.stringify({
        settlementBatchId: batchId,
        bankDepositId: depositId
      })
    }),
    onSuccess: () => {
      setToast({ type: "success", message: "Settlement batch linked to bank deposit." });
    },
    onError: (requestError) => setError(requestError.message)
  });

  const accountMutation = useMutation({
    mutationFn: () => apiRequest("/api/settlement/bank-accounts", {
      method: "POST",
      body: JSON.stringify({
        accountAlias,
        ...(bankReference ? { bankReference } : {}),
        ...(accountLast4 ? { accountLast4 } : {})
      })
    }),
    onSuccess: (result) => {
      setAccountAlias("");
      setBankReference("");
      setAccountLast4("");
      setToast({
        type: "success",
        message: result.duplicate ? "Bank account was already registered." : "Bank account registered."
      });
      queryClient.invalidateQueries({ queryKey: reconcileKey("bank-accounts") });
    },
    onError: (requestError) => setError(requestError.message)
  });

  async function downloadImport(item) {
    const importId = item.id;
    const filename = item.original_filename || item.originalFilename || `settlement-evidence-${importId}`;
    try {
      await downloadReport(
        `/api/settlement-evidence/imports/${importId}/download`,
        filename
      );
      setToast({ type: "success", message: "Original evidence downloaded." });
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const anyLoading =
    profiles.isLoading ||
    imports.isLoading ||
    matches.isLoading ||
    exceptions.isLoading ||
    accounts.isLoading ||
    deposits.isLoading ||
    snapshots.isLoading;

  const firstError = [
    profiles.error,
    imports.error,
    matches.error,
    exceptions.error,
    accounts.error,
    deposits.error,
    snapshots.error
  ].find(Boolean);

  function submitDeposit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    depositMutation.mutate({
      accountAlias: data.get("accountAlias"),
      bankReference: data.get("bankReference") || undefined,
      depositDate: data.get("depositDate"),
      valueDate: data.get("valueDate") || undefined,
      depositedAmount: data.get("depositedAmount")
    });
  }

  return (
    <div className="page-stack reconciliation-page">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <PageHeading
        eyebrow="FINANCIAL RECONCILIATION"
        title="Reconciliation"
        description="Preserve settlement evidence, review matches and exceptions, and document bank deposits."
      />

      <div className="reconciliation-principle">
        <ShieldCheck size={18} />
        <div>
          <strong>Evidence is not financial mutation</strong>
          <p>Provider confirmation, settlement evidence and bank-confirmed deposits remain separate. Reconciliation never fabricates a Provider Transaction or changes allocations.</p>
        </div>
      </div>

      <ErrorNotice message={error} onDismiss={() => setError("")} />

      {anyLoading ? (
        <LoadingState label="Loading reconciliation records" />
      ) : firstError ? (
        <ErrorState message={firstError.message} onRetry={() => queryClient.invalidateQueries()} />
      ) : (
        <>
          <section className="reconciliation-summary">
            <article>
              <span><FileUp size={16} /></span>
              <div><small>EVIDENCE IMPORTS</small><strong>{imports.data?.evidenceImports?.length || 0}</strong></div>
            </article>
            <article>
              <span><CheckCircle2 size={16} /></span>
              <div><small>MATCHES</small><strong>{matches.data?.matches?.length || 0}</strong></div>
            </article>
            <article>
              <span><AlertCircle size={16} /></span>
              <div><small>EXCEPTIONS</small><strong>{exceptions.data?.exceptions?.length || 0}</strong></div>
            </article>
            <article>
              <span><Banknote size={16} /></span>
              <div><small>BANK DEPOSITS</small><strong>{deposits.data?.deposits?.length || 0}</strong></div>
            </article>
          </section>

          <div className="reconciliation-grid">
            <section className="surface reconciliation-panel">
              <div className="surface-heading">
                <div><span className="eyebrow">SOURCE EVIDENCE</span><h3>Import settlement evidence</h3></div>
              </div>
              <div className="reconciliation-form">
                <label>
                  Source profile
                  <select value={profileId} onChange={(event) => setProfileId(event.target.value)}>
                    <option value="">Select a profile</option>
                    {(profiles.data?.profiles || []).map((profile) => (
                      <option key={profile.id} value={profile.id}>{profile.name}</option>
                    ))}
                  </select>
                </label>
                <label className="file-picker">
                  Evidence file
                  <input
                    type="file"
                    accept=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                    onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
                  />
                  <span>{selectedFile ? selectedFile.name : "Choose a CSV or XLSX file"}</span>
                </label>
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!profileId || !selectedFile || uploadMutation.isPending}
                  onClick={() => uploadMutation.mutate()}
                >
                  <Upload size={15} /> {uploadMutation.isPending ? "Importing…" : "Import evidence"}
                </button>
              </div>

              <div className="reconciliation-subhead"><strong>Imported evidence</strong></div>
              {(imports.data?.evidenceImports || []).length ? (
                <div className="reconciliation-list">
                  {imports.data.evidenceImports.map((item) => (
                    <article key={item.id}>
                      <div>
                        <strong>{item.original_filename || item.originalFilename}</strong>
                        <small>{item.profile_name || item.profileName || "Source profile"} · {formatDate(item.created_at)}</small>
                      </div>
                      <div className="table-actions">
                        <StatusBadge status={item.status || "IMPORTED"} />
                        <button
                          className="icon-button"
                          type="button"
                          aria-label="Download original evidence"
                          title="Download original evidence"
                          onClick={() => downloadImport(item)}
                        >
                          <FileUp size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No settlement evidence"
                  description="Import CSV or XLSX evidence using an approved source profile."
                  icon={<FileUp size={16} />}
                />
              )}
            </section>

            <section className="surface reconciliation-panel">
              <div className="surface-heading">
                <div><span className="eyebrow">MATCHING</span><h3>Run settlement matching</h3></div>
              </div>
              <div className="reconciliation-form">
                <label>
                  Evidence import
                  <select value={matchingImportId} onChange={(event) => setMatchingImportId(event.target.value)}>
                    <option value="">All imports</option>
                    {(imports.data?.evidenceImports || []).map((item) => (
                      <option key={item.id} value={item.id}>{item.original_filename || item.originalFilename}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={matchingMutation.isPending}
                  onClick={() => matchingMutation.mutate()}
                >
                  <RefreshCcw size={15} /> {matchingMutation.isPending ? "Running…" : "Run matching"}
                </button>
              </div>

              <div className="reconciliation-subhead"><strong>Matches and exceptions</strong></div>
              <div className="reconciliation-table">
                {(matches.data?.matches || []).slice(0, 6).map((item) => (
                  <article key={item.id}>
                    <div><strong>Settlement line</strong><small className="monospace">{item.settlement_line_id}</small></div>
                    <StatusBadge status={item.match_state || "UNKNOWN"} />
                  </article>
                ))}
                {(exceptions.data?.exceptions || []).slice(0, 6).map((item) => (
                  <article key={item.id} className="exception-row">
                    <div><strong>{item.exception_type || "Reconciliation exception"}</strong><small>{item.status || "OPEN"}</small></div>
                    <StatusBadge status={item.status || "OPEN"} />
                  </article>
                ))}
                {!(matches.data?.matches?.length || exceptions.data?.exceptions?.length) && (
                  <EmptyState
                    title="No match results"
                    description="Run matching after importing settlement evidence."
                    icon={<RefreshCcw size={16} />}
                  />
                )}
              </div>
            </section>

            <section className="surface reconciliation-panel">
              <div className="surface-heading">
                <div><span className="eyebrow">BANK EVIDENCE</span><h3>Record a bank deposit</h3></div>
              </div>
              <div className="reconciliation-form">
                <label>
                  Bank account alias
                  <input value={accountAlias} onChange={(event) => setAccountAlias(event.target.value)} minLength="2" maxLength="100" placeholder="Operating account" />
                </label>
                <label>
                  Bank reference <small>Optional</small>
                  <input value={bankReference} onChange={(event) => setBankReference(event.target.value)} maxLength="100" placeholder="Account or bank reference" />
                </label>
                <label>
                  Last 4 digits <small>Optional</small>
                  <input value={accountLast4} onChange={(event) => setAccountLast4(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="1234" />
                </label>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={accountAlias.trim().length < 2 || accountMutation.isPending}
                  onClick={() => accountMutation.mutate()}
                >
                  <Banknote size={15} /> {accountMutation.isPending ? "Registering…" : "Register account"}
                </button>
              </div>
              {(accounts.data?.bankAccounts || []).length > 0 && (
                <div className="reconciliation-subhead"><strong>Registered accounts</strong></div>
              )}
              {(accounts.data?.bankAccounts || []).slice(0, 4).map((account) => (
                <div className="reconciliation-list" key={account.id}>
                  <article>
                    <div>
                      <strong>{account.account_alias}</strong>
                      <small>{account.bank_reference || "No bank reference"} · {account.account_last4 ? `•••• ${account.account_last4}` : "No last 4 digits"}</small>
                    </div>
                    <StatusBadge status={account.status || "ACTIVE"} />
                  </article>
                </div>
              ))}

              <form className="reconciliation-form" onSubmit={submitDeposit}>
                <label>
                  Account alias
                  <input name="accountAlias" required minLength="2" maxLength="100" placeholder="Operating account" />
                </label>
                <label>
                  Bank reference <small>Optional</small>
                  <input name="bankReference" maxLength="100" placeholder="Bank statement reference" />
                </label>
                <label>
                  Deposit date
                  <input name="depositDate" required type="date" />
                </label>
                <label>
                  Value date <small>Optional</small>
                  <input name="valueDate" type="date" />
                </label>
                <label>
                  Deposited amount (KES)
                  <input name="depositedAmount" required type="number" min="0" step="0.01" />
                </label>
                <button className="button button-primary" type="submit" disabled={depositMutation.isPending}>
                  <Banknote size={15} /> {depositMutation.isPending ? "Recording…" : "Record deposit"}
                </button>
              </form>

              <div className="reconciliation-subhead"><strong>Recorded deposits</strong></div>
              {(deposits.data?.deposits || []).length ? (
                <div className="reconciliation-list">
                  {deposits.data.deposits.map((item) => (
                    <article key={item.id}>
                      <div>
                        <strong>{item.account_alias}</strong>
                        <small>{item.bank_reference || "No bank reference"} · {formatDate(item.deposit_date)}</small>
                      </div>
                      <strong className="amount-cell">{formatKes(item.deposited_amount)}</strong>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState title="No bank deposits" description="Recorded deposits will appear here." icon={<Banknote size={16} />} />
              )}
            </section>

            <section className="surface reconciliation-panel">
              <div className="surface-heading">
                <div><span className="eyebrow">BATCH LINK</span><h3>Link settlement batch and deposit</h3></div>
              </div>
              <div className="reconciliation-form">
                <label>
                  Settlement batch ID
                  <input value={batchId} onChange={(event) => setBatchId(event.target.value)} placeholder="Settlement batch UUID" />
                </label>
                <label>
                  Bank deposit ID
                  <input value={depositId} onChange={(event) => setDepositId(event.target.value)} placeholder="Bank deposit UUID" />
                </label>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={!batchId || !depositId || batchDepositMutation.isPending}
                  onClick={() => batchDepositMutation.mutate()}
                >
                  <ShieldCheck size={15} /> Link evidence
                </button>
              </div>

              <div className="reconciliation-subhead"><strong>Reconciliation snapshots</strong></div>
              {(snapshots.data?.runs || []).length ? (
                <div className="reconciliation-list">
                  {snapshots.data.runs.map((item) => (
                    <article key={item.id}>
                      <div>
                        <strong>{item.run_type || "Reconciliation run"}</strong>
                        <small>{formatDate(item.completed_at || item.snapshot_created_at || item.started_at)}</small>
                      </div>
                      <StatusBadge status={item.status || "COMPLETED"} />
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No reconciliation snapshots"
                  description="Completed snapshots are created by authorized reconciliation runs."
                  icon={<ShieldCheck size={16} />}
                />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
