import React, { useCallback, useEffect, useState } from 'react';
import { Eye, LogOut, RefreshCw, Search, ShoppingCart } from 'lucide-react';

interface StaffUser {
  id: number;
  email: string;
  name: string;
  role: string;
  shop_domain: string | null;
}

interface Shop {
  shop_domain: string;
  is_active: boolean;
}

interface OrderRow {
  id: number;
  shop_domain: string;
  shopify_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  financial_status: string | null;
  fulfillment_status: string | null;
  currency: string;
  total_price: string | number;
  items_count: number | string;
  shopify_created_at: string | null;
  synced_at: string;
}

async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function StatusBadge({ value }: { value: string | null | undefined }) {
  const v = (value || 'unknown').toLowerCase();
  const cls =
    v === 'paid' || v === 'fulfilled'
      ? 'badge-success'
      : v === 'refunded' || v === 'voided' || v === 'cancelled'
        ? 'badge-danger'
        : v === 'pending' || v === 'unfulfilled' || v === 'partially_paid' || v === 'partial'
          ? 'badge-warn'
          : 'badge-neutral';
  return <span className={`badge ${cls}`}>{value || '—'}</span>;
}

export default function App() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedShop, setSelectedShop] = useState('');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Orders DB listing state
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [financialFilter, setFinancialFilter] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const pageSize = 25;

  const [orderDetail, setOrderDetail] = useState<{
    order: Record<string, unknown>;
    lineItems: Array<Record<string, unknown>>;
  } | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const me = await api<{ user: StaffUser; shops: Shop[] }>('/api/portal/auth/me');
      setUser(me.user);
      setShops(me.shops || []);
      if (me.user.shop_domain) {
        setSelectedShop(me.user.shop_domain);
      } else if (me.shops?.length && !selectedShop) {
        setSelectedShop(me.shops[0].shop_domain);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, [selectedShop]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (selectedShop) qs.set('shop_domain', selectedShop);
      if (search.trim()) qs.set('q', search.trim());
      if (financialFilter) qs.set('financial_status', financialFilter);
      if (fulfillmentFilter) qs.set('fulfillment_status', fulfillmentFilter);
      qs.set('limit', String(pageSize));
      qs.set('offset', String(page * pageSize));

      const data = await api<{ total: number; orders: OrderRow[] }>(`/api/portal/orders?${qs.toString()}`);
      setOrders(data.orders);
      setTotal(data.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [user, selectedShop, search, financialFilter, fulfillmentFilter, page]);

  useEffect(() => {
    if (user) {
      loadOrders();
    }
  }, [user, loadOrders]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await api<{ user: StaffUser }>('/api/portal/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setUser(res.user);
      await loadSession();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    await api('/api/portal/auth/logout', { method: 'POST' });
    setUser(null);
    setOrders([]);
  }

  async function openOrder(id: number) {
    const data = await api<{ order: Record<string, unknown>; lineItems: Array<Record<string, unknown>> }>(
      `/api/portal/orders/${id}`,
    );
    setOrderDetail(data);
  }

  if (!authChecked) {
    return <div className="login-wrap">Loading Staff Portal...</div>;
  }

  if (!user) {
    return (
      <div className="login-wrap">
        <form className="login-box" onSubmit={handleLogin}>
          <h1>TechVantra Orders Portal</h1>
          <p>Sign in with your Staff account created in the Shopify App.</p>
          {loginError && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 13 }}>
              {loginError}
            </div>
          )}
          <div className="field">
            <label>Staff Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@company.com" />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={loginLoading}>
            {loginLoading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          TechVantra Base
          <small>Staff Orders Portal</small>
        </div>

        <button className="nav-btn active">
          <ShoppingCart size={16} /> Orders
        </button>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: '#e2e8f0' }}>{user.name}</div>
          <div>{user.email}</div>
          <div style={{ marginTop: 2 }}>{user.role}</div>
          <button className="nav-btn" style={{ marginTop: 10, paddingLeft: 0 }} onClick={handleLogout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <h1>Orders ({total})</h1>
          <div className="controls">
            {!user.shop_domain && shops.length > 0 && (
              <select
                value={selectedShop}
                onChange={(e) => {
                  setPage(0);
                  setSelectedShop(e.target.value);
                }}
              >
                <option value="">All Stores</option>
                {shops.map((s) => (
                  <option key={s.shop_domain} value={s.shop_domain}>
                    {s.shop_domain}
                  </option>
                ))}
              </select>
            )}
            {user.shop_domain && <span className="badge badge-info">{user.shop_domain}</span>}
            <button className="btn btn-secondary" onClick={loadOrders} disabled={loading}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="panel" style={{ background: '#fee2e2', borderColor: '#fecaca', color: '#991b1b' }}>
            {errorMsg}
          </div>
        )}

        <div className="panel">
          <div className="panel-header">
            <div className="controls">
              <input
                placeholder="Search order #, email, phone..."
                value={search}
                onChange={(e) => {
                  setPage(0);
                  setSearch(e.target.value);
                }}
              />
              <select
                value={financialFilter}
                onChange={(e) => {
                  setPage(0);
                  setFinancialFilter(e.target.value);
                }}
              >
                <option value="">All Payment Status</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="refunded">Refunded</option>
              </select>
              <select
                value={fulfillmentFilter}
                onChange={(e) => {
                  setPage(0);
                  setFulfillmentFilter(e.target.value);
                }}
              >
                <option value="">All Fulfillment</option>
                <option value="unfulfilled">Unfulfilled</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="partial">Partial</option>
              </select>
              <button className="btn btn-primary" onClick={loadOrders}>
                <Search size={14} /> Filter
              </button>
            </div>
          </div>

          {loading ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading orders from database...</p>
          ) : orders.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              No orders found in database yet. Sync orders from the Shopify App to view them here.
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th>Fulfillment</th>
                  <th>Total</th>
                  <th>View</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="clickable" onClick={() => openOrder(o.id)}>
                    <td><strong>{o.name}</strong></td>
                    <td>{o.shopify_created_at ? new Date(o.shopify_created_at).toLocaleString() : '—'}</td>
                    <td>{o.email || o.phone || '—'}</td>
                    <td>{String(o.items_count)}</td>
                    <td><StatusBadge value={o.financial_status} /></td>
                    <td><StatusBadge value={o.fulfillment_status} /></td>
                    <td>{o.currency} {o.total_price}</td>
                    <td>
                      <button
                        className="btn btn-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          openOrder(o.id);
                        }}
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {total > pageSize && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                Page {page + 1} of {totalPages}
              </span>
              <div className="controls">
                <button className="btn btn-secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <button className="btn btn-secondary" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {orderDetail && (
          <div className="modal-backdrop" onClick={() => setOrderDetail(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="panel-header">
                <h2>Order {String(orderDetail.order.name)}</h2>
                <button className="btn btn-secondary" onClick={() => setOrderDetail(null)}>Close</button>
              </div>
              <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                {String(orderDetail.order.email || orderDetail.order.phone || 'No contact')} • Payment:{' '}
                {String(orderDetail.order.financial_status || '—')} • Fulfillment:{' '}
                {String(orderDetail.order.fulfillment_status || '—')}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>SKU</th>
                    <th>Qty</th>
                    <th>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {orderDetail.lineItems.map((li) => (
                    <tr key={String(li.id)}>
                      <td>
                        {String(li.title)} {li.variant_title ? `(${String(li.variant_title)})` : ''}
                      </td>
                      <td>{String(li.sku || '—')}</td>
                      <td>{String(li.quantity)}</td>
                      <td>{String(li.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
