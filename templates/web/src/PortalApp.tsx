import React, { useCallback, useEffect, useState } from 'react';
import { Eye, LogOut, Pencil, Plus, RefreshCw, Search, ShoppingCart, Trash2, Users } from 'lucide-react';

type PortalView = 'orders' | 'staff';
type StaffRole = 'super_admin' | 'ops_manager' | 'store_staff';

function portalViewFromPath(pathname: string): PortalView {
  return pathname.startsWith('/portal/staff') ? 'staff' : 'orders';
}

interface StaffUser {
  id: number;
  email: string;
  name: string;
  role: StaffRole;
  shop_domain: string | null;
  is_active?: boolean;
  created_at?: string;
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
  const [view, setView] = useState<PortalView>(() => portalViewFromPath(window.location.pathname));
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

  // Staff management state (Create, Update, Delete)
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffMsg, setStaffMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('ops_manager');
  const [newShopDomain, setNewShopDomain] = useState('');
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('ops_manager');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const canManageStaff = Boolean(user && (user.role === 'super_admin' || user.role === 'ops_manager'));

  const switchView = useCallback((next: PortalView) => {
    setView(next);
    const nextPath = next === 'staff' ? '/portal/staff' : '/portal';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setView(portalViewFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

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

  const loadStaff = useCallback(async () => {
    if (!canManageStaff) return;
    setStaffLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!user?.shop_domain && selectedShop) qs.set('shop_domain', selectedShop);
      const res = await api<{ staff: StaffUser[] }>(`/api/portal/staff?${qs.toString()}`);
      setStaffList(res.staff || []);
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStaffLoading(false);
    }
  }, [canManageStaff, user, selectedShop]);

  useEffect(() => {
    if (user && view === 'orders') {
      loadOrders();
    } else if (user && view === 'staff' && canManageStaff) {
      loadStaff();
    }
  }, [user, view, canManageStaff, loadOrders, loadStaff]);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffMsg(null);
    try {
      await api('/api/portal/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
          shop_domain: user?.shop_domain || newShopDomain || selectedShop || null,
        }),
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setStaffMsg({ tone: 'ok', text: 'Staff user created successfully.' });
      await loadStaff();
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  }

  function startEdit(s: StaffUser) {
    setEditingStaff(s);
    setEditName(s.name);
    setEditEmail(s.email);
    setEditRole(s.role);
    setEditActive(s.is_active !== false);
    setEditPassword('');
    setConfirmDeleteId(null);
  }

  async function handleUpdateStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff) return;
    setStaffMsg(null);
    try {
      const payload: Record<string, unknown> = {
        name: editName,
        email: editEmail,
        role: editRole,
        is_active: editActive,
      };
      if (editPassword.trim()) payload.password = editPassword.trim();
      await api(`/api/portal/staff/${editingStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingStaff(null);
      setEditPassword('');
      setStaffMsg({ tone: 'ok', text: 'Staff user updated successfully.' });
      await loadStaff();
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  }

  async function handleDeleteStaff(id: number) {
    setStaffMsg(null);
    try {
      await api(`/api/portal/staff/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (editingStaff?.id === id) setEditingStaff(null);
      setStaffMsg({ tone: 'ok', text: 'Staff user deleted.' });
      await loadStaff();
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  }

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

        <button className={`nav-btn ${view === 'orders' ? 'active' : ''}`} onClick={() => switchView('orders')}>
          <ShoppingCart size={16} /> Orders
        </button>

        {canManageStaff && (
          <button className={`nav-btn ${view === 'staff' ? 'active' : ''}`} onClick={() => switchView('staff')}>
            <Users size={16} /> Staff
          </button>
        )}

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
        {view === 'staff' && canManageStaff ? (
          <>
            <div className="topbar">
              <h1>Staff Management ({staffList.length})</h1>
              <div className="controls">
                <button className="btn btn-secondary" onClick={loadStaff} disabled={staffLoading}>
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>
            </div>

            {staffMsg && (
              <div
                className="panel"
                style={{
                  background: staffMsg.tone === 'err' ? '#fee2e2' : '#dcfce7',
                  borderColor: staffMsg.tone === 'err' ? '#fecaca' : '#bbf7d0',
                  color: staffMsg.tone === 'err' ? '#991b1b' : '#166534',
                }}
              >
                {staffMsg.text}
              </div>
            )}

            <div className="panel">
              <div className="panel-header">
                <h2>Create Staff User</h2>
              </div>
              <form className="controls" onSubmit={handleCreateStaff}>
                <input required placeholder="Full Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <input required type="email" placeholder="Email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                <input required minLength={6} type="password" placeholder="Password (min 6)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                <select value={newRole} onChange={(e) => setNewRole(e.target.value as StaffRole)}>
                  <option value="ops_manager">Ops Manager</option>
                  <option value="store_staff">Store Staff</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                {!user.shop_domain && shops.length > 0 && (
                  <select value={newShopDomain} onChange={(e) => setNewShopDomain(e.target.value)}>
                    <option value="">All Stores (Global)</option>
                    {shops.map((s) => (
                      <option key={s.shop_domain} value={s.shop_domain}>{s.shop_domain}</option>
                    ))}
                  </select>
                )}
                <button type="submit" className="btn btn-primary">
                  <Plus size={14} /> Create Staff
                </button>
              </form>
            </div>

            {editingStaff && (
              <div className="panel">
                <div className="panel-header">
                  <h2>Update Staff User: {editingStaff.name}</h2>
                  <button className="btn btn-secondary" onClick={() => setEditingStaff(null)}>Cancel</button>
                </div>
                <form className="controls" onSubmit={handleUpdateStaff}>
                  <input required placeholder="Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <input required type="email" placeholder="Email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value as StaffRole)}>
                    <option value="ops_manager">Ops Manager</option>
                    <option value="store_staff">Store Staff</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <input type="password" minLength={6} placeholder="New Password (optional)" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
                    Active
                  </label>
                  <button type="submit" className="btn btn-primary">Save Changes</button>
                </form>
              </div>
            )}

            <div className="panel">
              {staffLoading ? (
                <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading staff users...</p>
              ) : staffList.length === 0 ? (
                <p style={{ color: 'var(--muted)', fontSize: 13 }}>No staff users found.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Store</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.map((s) => (
                      <tr key={s.id}>
                        <td><strong>{s.name}</strong></td>
                        <td>{s.email}</td>
                        <td>{s.shop_domain || 'All Stores'}</td>
                        <td>{s.role}</td>
                        <td>
                          <span className={`badge ${s.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                            {s.is_active !== false ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <div className="controls">
                            <button className="btn btn-secondary" onClick={() => startEdit(s)}>
                              <Pencil size={13} /> Edit
                            </button>
                            {s.id !== user.id && (
                              confirmDeleteId === s.id ? (
                                <>
                                  <button className="btn btn-primary" style={{ background: '#dc2626' }} onClick={() => handleDeleteStaff(s.id)}>
                                    Confirm Delete
                                  </button>
                                  <button className="btn btn-secondary" onClick={() => setConfirmDeleteId(null)}>
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button className="btn btn-secondary" style={{ color: '#dc2626' }} onClick={() => setConfirmDeleteId(s.id)}>
                                  <Trash2 size={13} /> Delete
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
        <>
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
        </>
        )}
      </main>
    </div>
  );
}
