import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  CircleCheck,
  FileText,
  Layers3,
  Link2,
  LockKeyhole,
  ReceiptText,
  ShieldCheck,
  WalletCards
} from "lucide-react";
import { Link } from "react-router-dom";

import { apiBaseUrl } from "../api.js";

const capabilities = [
  {
    icon: Link2,
    label: "Collect",
    title: "M-Pesa requests and links",
    text: "Create fixed Payment Requests, trigger STK pushes, and share single-use or reusable payment links."
  },
  {
    icon: BadgeCheck,
    label: "Understand",
    title: "Provider confirmation",
    text: "Separate collection intent, Payment Attempts and confirmed Provider Transactions without losing callback evidence."
  },
  {
    icon: WalletCards,
    label: "Reconcile",
    title: "Settlement to bank evidence",
    text: "Import settlement evidence, review exceptions and connect batches to documented bank deposits."
  }
];

export default function LandingPage() {
  const docsUrl = `${apiBaseUrl()}/api/docs`;

  return (
    <div className="landing-shell">
      <header className="landing-header">
        <Link className="landing-brand" to="/home" aria-label="Peylora merchant workspace">
          <img src="/brand/peylora-primary.svg" alt="" />
        </Link>
        <nav className="landing-nav" aria-label="Primary navigation">
          <a href="#platform">Platform</a>
          <a href="#collection">Collection</a>
          <a href="#reconciliation">Reconciliation</a>
          <a href="#developers">Developers</a>
        </nav>
        <div className="landing-actions">
          <Link className="landing-login" to="/login">Sign in</Link>
          <Link className="landing-create" to="/register">Create account</Link>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero" id="platform">
          <div className="landing-copy">
            <div className="landing-kicker"><span /> Kenyan M-Pesa operations</div>
            <h1>Collect payments. <em>Understand</em> where your money is.</h1>
            <p>
              Peylora gives Kenyan merchants a clearer view from M-Pesa collection to provider
              confirmation, settlement evidence and bank deposits.
            </p>
            <div className="landing-cta-row">
              <Link className="landing-create landing-create-large" to="/register">
                Create merchant account <ArrowRight size={17} />
              </Link>
              <a className="landing-secondary" href={docsUrl} target="_blank" rel="noreferrer">
                View API reference
              </a>
            </div>
            <ul className="trust-list" aria-label="Key product capabilities">
              <li><CircleCheck size={16} /> Merchant-scoped</li>
              <li><CircleCheck size={16} /> Settlement-aware</li>
              <li><CircleCheck size={16} /> Audit-ready</li>
            </ul>
          </div>

          <div className="landing-preview" aria-label="Illustrative product workflow">
            <div className="preview-bar">
              <div className="preview-brand">
                <img src="/brand/peylora-icon.svg" alt="" />
                <span>Peylora</span>
              </div>
              <span className="preview-period">Financial position</span>
            </div>
            <div className="preview-content">
              <div className="preview-side" aria-hidden="true">
                <span className="preview-nav active"><Layers3 size={15} /> Overview</span>
                <span className="preview-nav"><ReceiptText size={15} /> Payments</span>
                <span className="preview-nav"><WalletCards size={15} /> Reconciliation</span>
              </div>
              <div className="preview-main">
                <div className="preview-heading">
                  <div>
                    <small>WORKSPACE</small>
                    <strong>Payment visibility</strong>
                  </div>
                  <span className="preview-source">KES · Source-aware</span>
                </div>
                <div className="preview-domain">
                  <article>
                    <span className="preview-domain-icon provider"><BadgeCheck size={16} /></span>
                    <div><small>PROVIDER OUTCOME</small><strong>Payment confirmed</strong></div>
                    <span className="preview-status confirmed">Confirmed</span>
                  </article>
                  <article>
                    <span className="preview-domain-icon settlement"><Banknote size={16} /></span>
                    <div><small>SETTLEMENT EVIDENCE</small><strong>Evidence imported</strong></div>
                    <span className="preview-status pending">Review</span>
                  </article>
                  <article>
                    <span className="preview-domain-icon bank"><FileText size={16} /></span>
                    <div><small>BANK DEPOSIT</small><strong>Deposit reference</strong></div>
                    <span className="preview-status pending">Unmatched</span>
                  </article>
                </div>
                <div className="preview-footer">
                  <span><ShieldCheck size={14} /> Evidence remains separate</span>
                  <span>Read-only preview</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-capabilities" id="collection">
          <div className="section-heading">
            <span>ONE WORKSPACE</span>
            <h2>Money movement should be visible at every stage.</h2>
          </div>
          <div className="capability-grid">
            {capabilities.map(({ icon: Icon, label, title, text }) => (
              <article key={title}>
                <div className="capability-top">
                  <span><Icon size={18} /></span>
                  <small>{label}</small>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="reconciliation-story" id="reconciliation">
          <div className="story-copy">
            <span className="story-eyebrow">FINANCIAL CLARITY</span>
            <h2>Provider confirmation is not settlement. Settlement is not a bank deposit.</h2>
            <p>
              Peylora preserves those boundaries. Payments remain traceable to provider transactions,
              settlement evidence remains merchant-scoped, and exceptions stay visible until reviewed.
            </p>
            <ul>
              <li><CircleCheck size={16} /> Original evidence is retained</li>
              <li><CircleCheck size={16} /> Duplicates and conflicts remain visible</li>
              <li><CircleCheck size={16} /> Operator decisions require evidence and reasons</li>
            </ul>
          </div>
          <div className="story-flow" aria-label="Payment and reconciliation stages">
            <article>
              <span>01</span>
              <div><strong>Payment Request</strong><small>Collection intent</small></div>
              <ArrowRight size={16} />
            </article>
            <article>
              <span>02</span>
              <div><strong>Provider Transaction</strong><small>Provider-confirmed outcome</small></div>
              <ArrowRight size={16} />
            </article>
            <article>
              <span>03</span>
              <div><strong>Settlement Evidence</strong><small>Imported or matched record</small></div>
              <ArrowRight size={16} />
            </article>
            <article>
              <span>04</span>
              <div><strong>Bank Deposit</strong><small>Merchant bank evidence</small></div>
            </article>
          </div>
        </section>

        <section className="landing-developer" id="developers">
          <div className="section-heading">
            <span>FOR YOUR TEAM AND YOUR SYSTEMS</span>
            <h2>Built for operational transparency.</h2>
          </div>
          <div className="developer-grid">
            <article>
              <LockKeyhole size={20} />
              <h3>Protected access</h3>
              <p>JWT authentication, merchant/administrator roles and backend request validation.</p>
            </article>
            <article>
              <ShieldCheck size={20} />
              <h3>Evidence-preserving</h3>
              <p>Financial reconciliation actions remain explicit, scoped and auditable.</p>
            </article>
            <article>
              <BadgeCheck size={20} />
              <h3>Documented APIs</h3>
              <p>Explore collection, invoice, accounting and reconciliation endpoints through Swagger.</p>
              <a href={docsUrl} target="_blank" rel="noreferrer">Open API docs <ArrowRight size={14} /></a>
            </article>
          </div>
        </section>

        <section className="landing-faq">
          <div className="section-heading">
            <span>COMMON QUESTIONS</span>
            <h2>Clarity before collection.</h2>
          </div>
          <div className="faq-grid">
            <details>
              <summary>Does a successful M-Pesa payment mean money has settled?</summary>
              <p>No. Peylora keeps provider confirmation separate from settlement evidence and bank deposits.</p>
            </details>
            <details>
              <summary>Can reconciliation create or change a refund or allocation?</summary>
              <p>No. Reconciliation records evidence and operator decisions without silently changing financial records.</p>
            </details>
            <details>
              <summary>Can a merchant see another merchant's evidence?</summary>
              <p>No. Settlement evidence, deposits and reconciliation results remain merchant-scoped and authorized by the backend.</p>
            </details>
          </div>
        </section>

        <section className="landing-final-cta">
          <div>
            <span>START WITH A CLEARER VIEW</span>
            <h2>Collect with confidence. Reconcile with evidence.</h2>
          </div>
          <Link className="landing-create landing-create-large" to="/register">
            Create merchant account <ArrowRight size={17} />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <Link className="landing-brand" to="/home" aria-label="Peylora">
          <img src="/brand/peylora-primary.svg" alt="" />
        </Link>
        <span>Payment collection and reconciliation for Kenyan merchants.</span>
        <Link to="/login">Sign in</Link>
      </footer>
    </div>
  );
}
