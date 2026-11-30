# ADR-007: Settlement Matching and Operator Review

**Status:** Approved

Settlement reconciliation will auto-confirm only exact, merchant-scoped provider receipt/reference matches with consistent currency and amount/date evidence. Ambiguous, duplicate or conflicting matches remain append-only reconciliation exceptions.

Operator review is record-only in v0.3.0: it may confirm or reject evidence relationships and document resolution, but it may not fabricate a Provider Transaction or mutate the received-payment, allocation or customer-credit ledger.

## Approved resolution-history amendment

- Only an Admin/operator may record a resolution decision for a settlement reconciliation exception.
- `RESOLVED` means the discrepancy was addressed based on reviewed evidence. `DISMISSED` means the exception was reviewed and found non-actionable or a false positive.
- Every decision requires a reason and a supporting-evidence description or reference.
- A later decision may supersede an earlier one, but each decision remains in the audit history with its actor and time. Earlier decisions are never edited or deleted.
- Recording or superseding a decision does not fabricate a Provider Transaction or change provider outcomes, settlement evidence, allocations, Customer Credit, or other financial records.
