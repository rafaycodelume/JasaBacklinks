import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const API = import.meta.env.PROD ? "" : import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
const labels = {
  pending_payment: "Pending payment",
  paid_pending_details: "Paid · awaiting details",
  completed: "Completed",
  failed: "Failed",
};
const money = (value) => Number(value || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
const date = (value) => value ? new Date(value).toLocaleString() : "—";

export default function Dashboard() {
  const [token, setToken] = useState(() => sessionStorage.getItem("jasa_admin_token") || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [expanded, setExpanded] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [emailNotice, setEmailNotice] = useState("");
  const [retrying, setRetrying] = useState("");

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ status, search: query, page: String(page) });
    fetch(`${API}/api/admin/orders?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        sessionStorage.removeItem("jasa_admin_token");
        setToken("");
        setResult(null);
        throw new Error("Session expired. Please sign in again.");
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load orders.");
      setResult(data);
    }).catch((err) => {
      if (err.name !== "AbortError") setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [token, status, query, page, refresh]);

  async function login(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok || !data.token) throw new Error(data.error || "Login failed.");
      sessionStorage.setItem("jasa_admin_token", data.token);
      setPassword("");
      setToken(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    sessionStorage.removeItem("jasa_admin_token");
    setToken("");
    setResult(null);
    setExpanded("");
    setError("");
  }

  async function retryEmails(id) {
    setRetrying(id);
    setEmailNotice("");
    try {
      const response = await fetch(`${API}/api/admin/orders/${encodeURIComponent(id)}/retry-emails`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Email retry failed.");
      setEmailNotice("Order emails sent.");
      setRefresh((n) => n + 1);
    } catch (err) {
      setEmailNotice(err.message);
    } finally {
      setRetrying("");
    }
  }

  const summary = result?.summary || [];
  const count = (key) => summary.find((row) => row._id === key)?.count || 0;
  const inputClass = "rounded-xl border border-[#dadce0] bg-white px-3 py-2.5 text-sm text-[#202124]";
  const buttonClass = "rounded-xl bg-[#1a73e8] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";

  return (
    <main className="min-h-screen bg-[#f8f9fa] px-4 py-10 text-[#202124]">
      <div className="mx-auto max-w-6xl">
        {!token ? (
          <form onSubmit={login} className="mx-auto max-w-md space-y-4 rounded-2xl border border-[#dadce0] bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-semibold">Admin dashboard</h1>
            <p className="text-sm text-[#5f6368]">Sign in with your existing admin password.</p>
            <label className="block text-sm font-medium">Password
              <input className={`${inputClass} mt-1 block w-full`} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button className={buttonClass} disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
          </form>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div><h1 className="text-3xl font-semibold">Orders dashboard</h1><p className="text-sm text-[#5f6368]">Payments and campaign details</p></div>
              <div className="flex gap-3"><Link className="text-sm text-[#1a73e8]" to="/admin">Blog admin</Link><button className={buttonClass} onClick={logout}>Sign out</button></div>
            </div>
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {Object.entries(labels).map(([key, label]) => (
                <div key={key} className="rounded-2xl border border-[#dadce0] bg-white p-4">
                  <p className="text-xs text-[#5f6368]">{label}</p>
                  <p className="mt-1 text-2xl font-semibold">{count(key)}</p>
                  <p className="text-sm text-[#5f6368]">{money(summary.find((row) => row._id === key)?.amount)}</p>
                </div>
              ))}
            </div>
            <form className="mb-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(search); setPage(1); }}>
              <input className={`${inputClass} min-w-0 flex-1`} placeholder="Search name, email, transaction or URL" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select aria-label="Order status" className={inputClass} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="all">All statuses</option>
                {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <button className={buttonClass}>Search</button>
              <button type="button" className={buttonClass} onClick={() => setRefresh((n) => n + 1)}>Refresh</button>
            </form>
            {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
            {emailNotice && <p role="status" className="mb-4 text-sm">{emailNotice}</p>}
            {loading && <p className="mb-4 text-sm">Loading orders…</p>}
            {!loading && result?.orders.length === 0 && <p>No matching orders.</p>}
            <div className="space-y-3">
              {result?.orders.map((order) => (
                <article key={order._id} className="rounded-2xl border border-[#dadce0] bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><h2 className="break-all font-semibold">{order.id}</h2><p className="break-all text-sm text-[#5f6368]">{order.customer?.email || "Email pending"} · {date(order.createdAt)}</p></div>
                    <div className="text-right"><p className="font-semibold">{money(order.totalAmount)}</p><span className="text-xs text-[#1a73e8]">{labels[order.status] || order.status}</span></div>
                  </div>
                  <p className="mt-2 text-sm text-[#5f6368]">{order.paymentMethod} · {order.totalLinks} links</p>
                  <button className="mt-3 text-sm font-semibold text-[#1a73e8]" onClick={() => setExpanded(expanded === order._id ? "" : order._id)}>{expanded === order._id ? "Hide details" : "View full details"}</button>
                  {expanded === order._id && (
                    <div className="mt-3 space-y-3 border-t border-[#e8eaed] pt-3 text-sm">
                      <dl className="grid gap-2 sm:grid-cols-2">
                        {[
                          ["Transaction ID", order.transactionId], ["Gateway order ID", order.gatewayOrderId],
                          ["Paid at", date(order.paidAt)], ["Email sent", order.emailsDispatched ? "Yes" : "No"],
                          ["Customer", order.customer?.fullName], ["Contact", [order.customer?.contactPlatform, order.customer?.contactHandle].filter(Boolean).join(" · ")],
                          ["Target URLs", order.customer?.targetUrls], ["Anchor texts", order.customer?.anchorTexts], ["Notes", order.customer?.notes],
                        ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words text-[#5f6368]">{value || "—"}</dd></div>)}
                      </dl>
                      <div><h3 className="font-semibold">Packages</h3>{order.packages?.map((pkg, index) => <p key={index}>{pkg.name} · {pkg.qty} × {money(pkg.price)} = {money(pkg.subtotal)}</p>)}</div>
                      {order.status === "completed" && order.customer?.email && !order.emailsDispatched && (
                        <button type="button" className={buttonClass} disabled={Boolean(retrying)} onClick={() => retryEmails(order.id)}>
                          {retrying === order.id ? "Sending…" : "Retry order emails"}
                        </button>
                      )}
                      <details><summary className="cursor-pointer text-[#1a73e8]">All stored fields</summary><pre className="mt-2 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#f8f9fa] p-3 text-xs">{JSON.stringify(order, null, 2)}</pre></details>
                    </div>
                  )}
                </article>
              ))}
            </div>
            {result && <div className="mt-5 flex items-center justify-between text-sm">
              <button className={buttonClass} disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
              <span>Page {page} of {result.pages} · {result.total} orders</span>
              <button className={buttonClass} disabled={page >= result.pages || loading} onClick={() => setPage(page + 1)}>Next</button>
            </div>}
          </>
        )}
      </div>
    </main>
  );
}
