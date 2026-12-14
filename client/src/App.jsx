import { useEffect, useState } from "react";
import {
  createAiPlan,
  createOrder,
  getOrders,
  updateOrderStatus,
} from "./api.js";
import bayotasLogo from "../../assets/images/bayotas-tailoring-logo.png";
import { supabase } from "./supabase.js";

const statusLabels = {
  received: "Received",
  in_progress: "In progress",
  ready: "Ready",
  collected: "Collected",
};

const garmentTypes = [
  "Alteration",
  "Dress",
  "Shirt",
  "Suit",
  "Trousers",
  "Uniform",
];

function localDateValue() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function formatDate(value) {
  const dateString = String(value).slice(0, 10);
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateString
    : new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(date);
}

function SummaryCard({ icon, label, value, highlight = false }) {
  return (
    <section className={`summary-card${highlight ? " gradient-border" : ""}`} aria-label={label}>
      <span className="summary-label">{label}</span>
      <div className="summary-value">
        <span className="summary-icon" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
        <span>{value}</span>
      </div>
    </section>
  );
}

function OrderForm({ onClose, onCreated }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const order = {
      customerCode: formData.get("customerCode"),
      garmentType: formData.get("garmentType"),
      quantity: formData.get("quantity"),
      unitPrice: formData.get("unitPrice"),
      dueDate: formData.get("dueDate"),
    };

    try {
      await createOrder(order);
      onCreated();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <section
        className="order-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-order-title"
      >
        <div className="dialog-heading">
          <div>
            <h2 id="new-order-title">Add a tailoring order</h2>
            <p>Use an existing synthetic test customer code. The app will not create customer records.</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close form"
            onClick={onClose}
            disabled={saving}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <p className="message message-error" role="alert">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="customer-code">Synthetic client code</label>
            <input
              className="form-control"
              id="customer-code"
              name="customerCode"
              type="text"
              placeholder="CLIENT-001"
              pattern="CLIENT-[0-9]{3,8}"
              title="Use a made-up code such as CLIENT-001."
              autoComplete="off"
              maxLength={15}
              required
            />
            <span className="form-hint">
              Enter a synthetic code already in your test customer table, not a real name or phone number.
            </span>
          </div>

          <div className="form-field">
            <label htmlFor="quantity">Quantity</label>
            <input
              className="form-control"
              id="quantity"
              name="quantity"
              type="number"
              min="1"
              max="100"
              step="1"
              defaultValue="1"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="unit-price">Unit price</label>
            <input
              className="form-control"
              id="unit-price"
              name="unitPrice"
              type="number"
              min="0"
              max="9999999.99"
              step="0.01"
              placeholder="0.00"
              required
            />
            <span className="form-hint">
              This records the order item price only; the app does not process payments.
            </span>
          </div>

          <div className="form-field">
            <label htmlFor="garment-type">Garment or service</label>
            <select
              className="form-select"
              id="garment-type"
              name="garmentType"
              defaultValue=""
              required
            >
              <option value="" disabled>
                Select a garment or service
              </option>
              {garmentTypes.map((garment) => (
                <option key={garment} value={garment}>
                  {garment}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="due-date">Due date</label>
            <input
              className="form-control"
              id="due-date"
              name="dueDate"
              type="date"
              min={localDateValue()}
              required
            />
          </div>

          <div className="form-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button className="button button-primary" type="submit" disabled={saving}>
              <i className="bi bi-plus-lg" aria-hidden="true" />
              {saving ? "Saving…" : "Save order"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function OrderRow({
  order,
  updating,
  generating,
  onStatusChange,
  onGeneratePlan,
}) {
  const checklist = order.latest_ai_checklist;
  const statuses = {
    ...statusLabels,
    [order.status]: statusLabels[order.status] ||
      String(order.status).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
  };

  return (
    <>
      <tr>
        <td>
          <span className="order-code">{order.order_code}</span>
          <span className="cell-secondary">{order.customer_code}</span>
        </td>
        <td>{order.garment_type}</td>
        <td>{formatDate(order.due_date)}</td>
        <td>
          <label className="visually-hidden" htmlFor={`status-${order.id}`}>
            Status for {order.order_code}
          </label>
          <select
            className="status-select"
            id={`status-${order.id}`}
            data-status={order.status}
            value={order.status}
            disabled={updating}
            onChange={(event) => onStatusChange(order.id, event.target.value)}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </td>
        <td>
          <div className="row-actions">
            <button
              className="small-button"
              type="button"
              onClick={() => onGeneratePlan(order.id)}
              disabled={generating}
            >
              <i className="bi bi-stars" aria-hidden="true" />
              {generating ? "Preparing…" : "AI prep"}
            </button>
          </div>
        </td>
      </tr>
      {Array.isArray(checklist) && checklist.length > 0 && (
        <tr className="ai-note-row">
          <td colSpan="5">
            <p className="ai-note">
              <span className="ai-note-label">AI work-preparation checklist</span>
              {checklist.map((step, index) => `${index + 1}. ${step}`).join("\n")}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}

function AuthScreen({ configurationMissing = false, message = "" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(message);

  useEffect(() => {
    if (message) {
      setError(message);
    }
  }, [message]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        setError("Sign-in failed. Check your credentials and Supabase Auth configuration.");
      }
    } catch {
      setError("Supabase sign-in is unavailable. Check the project configuration and connection.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <a className="brand" href="/" aria-label="Bayotas Tailoring home">
            <span className="brand-mark" aria-hidden="true">
              <img className="brand-logo" src={bayotasLogo} alt="" />
            </span>
            <span>Bayotas Tailoring</span>
          </a>
          <span className="topbar-label">Secure workshop access</span>
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-heading">
          <p className="eyebrow">Bayotas Tailoring</p>
          <h1 id="auth-heading">
            {configurationMissing ? "Supabase setup needed" : "Sign in to your workspace"}
          </h1>
          <p className="auth-description">
            {configurationMissing
              ? "Set the Supabase URL and publishable key in the local environment, then restart the app."
              : "Sign in with an account created for this Supabase project. New accounts are managed by the project owner."}
          </p>
          {error && (
            <p className="message message-error" role="alert">
              {error}
            </p>
          )}
          {!configurationMissing && (
            <form onSubmit={handleSubmit}>
              <div className="form-field">
                <label htmlFor="sign-in-email">Email</label>
                <input
                  className="form-control"
                  id="sign-in-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="sign-in-password">Password</label>
                <input
                  className="form-control"
                  id="sign-in-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <button
                className="button button-primary auth-submit"
                type="submit"
                disabled={submitting}
              >
                <i className="bi bi-box-arrow-in-right" aria-hidden="true" />
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          )}
        </section>
      </main>
      <footer className="app-footer">
        Only authorized workshop users can access orders.
      </footer>
    </>
  );
}

function Dashboard({ onSignOut, authError }) {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [updatingOrderId, setUpdatingOrderId] = useState("");
  const [generatingOrderId, setGeneratingOrderId] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      getOrders(search.trim(), controller.signal)
        .then((result) => {
          setOrders(result.data);
          setSummary(result.summary);
        })
        .catch((requestError) => {
          if (requestError.name !== "AbortError") {
            setOrders([]);
            setSummary(null);
            setError(requestError.message);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, reloadKey]);

  async function handleStatusChange(orderId, status) {
    setUpdatingOrderId(orderId);
    setError("");
    setNotice("");

    try {
      const result = await updateOrderStatus(orderId, status);
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId ? { ...order, status: result.data.status } : order,
        ),
      );
      setNotice("Order status updated.");
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingOrderId("");
    }
  }

  async function handleGeneratePlan(orderId) {
    setGeneratingOrderId(orderId);
    setError("");
    setNotice("");

    try {
      const result = await createAiPlan(orderId);
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId
            ? { ...order, latest_ai_checklist: result.data.checklist }
            : order,
        ),
      );
      setNotice("AI preparation checklist generated. It is not saved in the current database schema.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setGeneratingOrderId("");
    }
  }

  function handleOrderCreated() {
    setShowOrderForm(false);
    setSearch("");
    setNotice("Order added.");
    setReloadKey((key) => key + 1);
  }

  const summaryValues = summary
    ? {
        active: summary.active,
        dueSoon: summary.due_soon,
        ready: summary.ready,
      }
    : { active: "—", dueSoon: "—", ready: "—" };

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <a className="brand" href="/" aria-label="Bayotas Tailoring home">
            <span className="brand-mark" aria-hidden="true">
              <img className="brand-logo" src={bayotasLogo} alt="" />
            </span>
            <span>Bayotas Tailoring</span>
          </a>
          <div className="topbar-actions">
            <span className="topbar-label">
              <i className="bi bi-shield-check" aria-hidden="true" />
              Authorized workspace
            </span>
            <button className="small-button" type="button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="page-main">
        {authError && (
          <p className="message message-error" role="alert">
            {authError}
          </p>
        )}
        <div className="page-heading">
          <div>
            <p className="eyebrow">Shop management</p>
            <h1>Workshop overview</h1>
            <p className="page-subtitle">
              Keep tailoring work moving with a clear view of orders, due dates, and next steps.
            </p>
          </div>
          <button
            className="button button-primary"
            type="button"
            onClick={() => setShowOrderForm(true)}
          >
            <i className="bi bi-plus-lg" aria-hidden="true" />
            New order
          </button>
        </div>

        {error && (
          <p className="message message-error" role="alert">
            <i className="bi bi-exclamation-circle me-2" aria-hidden="true" />
            {error}
          </p>
        )}
        {notice && !error && (
          <p className="message message-success" role="status">
            <i className="bi bi-check-circle me-2" aria-hidden="true" />
            {notice}
          </p>
        )}

        <div className="summary-grid">
          <SummaryCard
            icon="bi-clipboard2-check"
            label="Active orders"
            value={loading && !summary ? "…" : summaryValues.active}
            highlight
          />
          <SummaryCard
            icon="bi-calendar2-week"
            label="Due in the next 3 days"
            value={loading && !summary ? "…" : summaryValues.dueSoon}
          />
          <SummaryCard
            icon="bi-bag-check"
            label="Ready for collection"
            value={loading && !summary ? "…" : summaryValues.ready}
          />
        </div>

        <p className="privacy-note">
          <i className="bi bi-shield-lock" aria-hidden="true" />
          <span>
            Use fictional client codes only. Do not enter names, phone numbers, exact body
            measurements, or other real personal data.
          </span>
        </p>

        <section className="orders-panel" aria-labelledby="orders-heading">
          <div className="orders-toolbar">
            <h2 id="orders-heading">Tailoring orders</h2>
            <div className="toolbar-actions">
              <label className="search-field">
                <span className="visually-hidden">Search orders</span>
                <i className="bi bi-search" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search code or garment"
                  maxLength={80}
                  aria-label="Search order code, client code, or garment"
                />
              </label>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                disabled={loading}
                aria-label="Refresh orders"
              >
                <i className="bi bi-arrow-clockwise" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          {loading && orders.length === 0 ? (
            <div className="empty-state" role="status">
              <i className="bi bi-arrow-repeat" aria-hidden="true" />
              <strong>Loading orders</strong>
              <span>Connecting to the workshop database…</span>
            </div>
          ) : error && orders.length === 0 ? (
            <div className="empty-state">
              <i className="bi bi-database-exclamation" aria-hidden="true" />
              <strong>Orders are unavailable</strong>
              <span>Check the API and database configuration, then refresh.</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <i className="bi bi-journal-plus" aria-hidden="true" />
              <strong>{search ? "No matching orders" : "No orders yet"}</strong>
              <span>
                {search
                  ? "Try another order code, client code, or garment."
                  : "Add an order to start tracking workshop work. No sample records are preloaded."}
              </span>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Garment / service</th>
                    <th scope="col">Due date</th>
                    <th scope="col">Status</th>
                    <th scope="col">Work prep</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <OrderRow
                      key={order.id}
                      order={order}
                      updating={updatingOrderId === order.id}
                      generating={generatingOrderId === order.id}
                      onStatusChange={handleStatusChange}
                      onGeneratePlan={handleGeneratePlan}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        Bayotas Tailoring Shop Management System · Initial capstone MVP
      </footer>

      {showOrderForm && (
        <OrderForm
          onClose={() => setShowOrderForm(false)}
          onCreated={handleOrderCreated}
        />
      )}
    </>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setLoadingSession(false);
      return undefined;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (active) {
          setSession(data.session);
          if (error) {
            setAuthError("Unable to read the Supabase sign-in session.");
          }
          setLoadingSession(false);
        }
      })
      .catch(() => {
        if (active) {
          setAuthError("Unable to read the Supabase sign-in session.");
          setLoadingSession(false);
        }
      });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthError("");
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError("Sign out could not be completed. Try again.");
      } else {
        setSession(null);
        setAuthError("");
      }
    } catch {
      setAuthError("Sign out could not be completed. Try again.");
    }
  }

  if (!supabase) {
    return <AuthScreen configurationMissing />;
  }
  if (loadingSession) {
    return (
      <main className="auth-main">
        <div className="empty-state" role="status">
          <i className="bi bi-arrow-repeat" aria-hidden="true" />
          <strong>Checking sign-in</strong>
        </div>
      </main>
    );
  }
  if (!session) {
    return <AuthScreen message={authError} />;
  }

  return <Dashboard onSignOut={handleSignOut} authError={authError} />;
}
