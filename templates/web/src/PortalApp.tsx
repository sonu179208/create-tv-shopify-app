import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  LogOut,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';

type PortalModule = 'orders' | 'stores' | 'staff';
type StaffRole = 'super_admin' | 'ops_manager' | 'store_staff';

type PortalRoute =
  | { module: 'orders'; mode: 'list' }
  | { module: 'orders'; mode: 'detail'; id: number }
  | { module: 'stores'; mode: 'list' }
  | { module: 'stores'; mode: 'create' }
  | { module: 'stores'; mode: 'edit'; id: number }
  | { module: 'staff'; mode: 'list' }
  | { module: 'staff'; mode: 'create' }
  | { module: 'staff'; mode: 'edit'; id: number };

function routeFromPath(pathname: string): PortalRoute {
  const clean = pathname.replace(/\/+$/, '') || '/portal';
  if (clean === '/portal/stores') return { module: 'stores', mode: 'list' };
  if (clean === '/portal/stores/new') return { module: 'stores', mode: 'create' };
  const storeEditMatch = clean.match(/^\/portal\/stores\/(\d+)\/edit$/);
  if (storeEditMatch) return { module: 'stores', mode: 'edit', id: Number(storeEditMatch[1]) };

  if (clean === '/portal/staff') return { module: 'staff', mode: 'list' };
  if (clean === '/portal/staff/new') return { module: 'staff', mode: 'create' };
  const staffEditMatch = clean.match(/^\/portal\/staff\/(\d+)\/edit$/);
  if (staffEditMatch) return { module: 'staff', mode: 'edit', id: Number(staffEditMatch[1]) };

  const orderDetailMatch = clean.match(/^\/portal\/orders\/(\d+)$/);
  if (orderDetailMatch) return { module: 'orders', mode: 'detail', id: Number(orderDetailMatch[1]) };

  return { module: 'orders', mode: 'list' };
}

function pathFromRoute(route: PortalRoute): string {
  if (route.module === 'stores') {
    if (route.mode === 'create') return '/portal/stores/new';
    if (route.mode === 'edit') return `/portal/stores/${route.id}/edit`;
    return '/portal/stores';
  }
  if (route.module === 'staff') {
    if (route.mode === 'create') return '/portal/staff/new';
    if (route.mode === 'edit') return `/portal/staff/${route.id}/edit`;
    return '/portal/staff';
  }
  if (route.mode === 'detail') return `/portal/orders/${route.id}`;
  return '/portal';
}

function getInitials(name?: string | null): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatRoleLabel(role: StaffRole): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'ops_manager') return 'Ops Manager';
  return 'Store Staff';
}

interface PortalStore {
  id: number;
  shop_domain: string;
  name: string;
  code: string | null;
  wondersoft_store_id: string | null;
  location_id: string | null;
  shiprocket_pickup_location: string | null;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at?: string;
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

function AlertBanner({
  tone,
  text,
  onDismiss,
}: {
  tone: 'ok' | 'err';
  text: string;
  onDismiss?: () => void;
}) {
  return (
    <div className={`alert-banner ${tone === 'err' ? 'alert-error' : 'alert-success'}`}>
      <div className="alert-banner-left">
        {tone === 'err' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
        <span>{text}</span>
      </div>
      {onDismiss && (
        <button type="button" className="alert-dismiss" aria-label="Dismiss message" onClick={onDismiss}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [route, setRoute] = useState<PortalRoute>(() => routeFromPath(window.location.pathname));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedShop, setSelectedShop] = useState('');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Orders DB listing & detail state
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [financialFilter, setFinancialFilter] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const pageSize = 25;

  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState('');
  const [orderDetail, setOrderDetail] = useState<{
    order: Record<string, unknown>;
    lineItems: Array<Record<string, unknown>>;
  } | null>(null);

  // Staff management state (List + dedicated Create & Edit pages)
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffMsg, setStaffMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [staffSaving, setStaffSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('ops_manager');
  const [newShopDomain, setNewShopDomain] = useState('');
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [staffEditLoading, setStaffEditLoading] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('ops_manager');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Stores management state (List + dedicated Create & Edit pages)
  const [storesList, setStoresList] = useState<PortalStore[]>([]);
  const [storeSearch, setStoreSearch] = useState('');
  const [storesLoading, setStoresLoading] = useState(false);
  const [storeMsg, setStoreMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [storeSaving, setStoreSaving] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [storeShopDomain, setStoreShopDomain] = useState('');
  const [storeCode, setStoreCode] = useState('');
  const [wondersoftStoreId, setWondersoftStoreId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [shiprocketPickup, setShiprocketPickup] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeAddress, setStoreAddress] = useState('');

  const [editingStore, setEditingStore] = useState<PortalStore | null>(null);
  const [storeEditLoading, setStoreEditLoading] = useState(false);
  const [editStoreName, setEditStoreName] = useState('');
  const [editStoreShopDomain, setEditStoreShopDomain] = useState('');
  const [editStoreCode, setEditStoreCode] = useState('');
  const [editWondersoftStoreId, setEditWondersoftStoreId] = useState('');
  const [editLocationId, setEditLocationId] = useState('');
  const [editShiprocketPickup, setEditShiprocketPickup] = useState('');
  const [editStorePhone, setEditStorePhone] = useState('');
  const [editStoreAddress, setEditStoreAddress] = useState('');
  const [editStoreActive, setEditStoreActive] = useState(true);
  const [confirmDeleteStoreId, setConfirmDeleteStoreId] = useState<number | null>(null);

  const canManageStaff = Boolean(user && (user.role === 'super_admin' || user.role === 'ops_manager'));
  const activeModule: PortalModule = route.module;

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    if (!q) return storesList;
    return storesList.filter((st) =>
      [st.name, st.wondersoft_store_id, st.location_id, st.code, st.shiprocket_pickup_location, st.shop_domain]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [storesList, storeSearch]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffList.filter((s) => {
      if (staffRoleFilter && s.role !== staffRoleFilter) return false;
      if (!q) return true;
      return [s.name, s.email, s.shop_domain, s.role]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [staffList, staffSearch, staffRoleFilter]);

  const navigate = useCallback((next: PortalRoute, clearFlash = false) => {
    setRoute(next);
    setMobileMenuOpen(false);
    if (clearFlash) {
      setStoreMsg(null);
      setStaffMsg(null);
      setErrorMsg('');
    }
    const nextPath = pathFromRoute(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(window.location.pathname));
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

  const loadOrderDetail = useCallback(
    async (orderId: number) => {
      if (!user) return;
      setOrderDetailLoading(true);
      setOrderDetailError('');
      try {
        const data = await api<{ order: Record<string, unknown>; lineItems: Array<Record<string, unknown>> }>(
          `/api/portal/orders/${orderId}`,
        );
        setOrderDetail(data);
      } catch (err) {
        setOrderDetail(null);
        setOrderDetailError(err instanceof Error ? err.message : String(err));
      } finally {
        setOrderDetailLoading(false);
      }
    },
    [user],
  );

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

  const loadSingleStaff = useCallback(
    async (id: number) => {
      if (!canManageStaff) return;
      setStaffEditLoading(true);
      setStaffMsg(null);
      try {
        const res = await api<{ user: StaffUser }>(`/api/portal/staff/${id}`);
        const u = res.user;
        setEditingStaff(u);
        setEditName(u.name);
        setEditEmail(u.email);
        setEditRole(u.role);
        setEditActive(u.is_active !== false);
        setEditPassword('');
      } catch (err) {
        setEditingStaff(null);
        setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setStaffEditLoading(false);
      }
    },
    [canManageStaff],
  );

  const loadStores = useCallback(async () => {
    if (!canManageStaff) return;
    setStoresLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!user?.shop_domain && selectedShop) qs.set('shop_domain', selectedShop);
      const res = await api<{ stores: PortalStore[] }>(`/api/portal/stores?${qs.toString()}`);
      setStoresList(res.stores || []);
    } catch (err) {
      setStoreMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStoresLoading(false);
    }
  }, [canManageStaff, user, selectedShop]);

  const loadSingleStore = useCallback(
    async (id: number) => {
      if (!canManageStaff) return;
      setStoreEditLoading(true);
      setStoreMsg(null);
      try {
        const res = await api<{ store: PortalStore }>(`/api/portal/stores/${id}`);
        const st = res.store;
        setEditingStore(st);
        setEditStoreName(st.name);
        setEditStoreShopDomain(st.shop_domain || '');
        setEditStoreCode(st.code || '');
        setEditWondersoftStoreId(st.wondersoft_store_id || '');
        setEditLocationId(st.location_id || '');
        setEditShiprocketPickup(st.shiprocket_pickup_location || '');
        setEditStorePhone(st.phone || '');
        setEditStoreAddress(st.address || '');
        setEditStoreActive(st.is_active !== false);
      } catch (err) {
        setEditingStore(null);
        setStoreMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setStoreEditLoading(false);
      }
    },
    [canManageStaff],
  );

  useEffect(() => {
    if (!user) return;
    if (route.module === 'orders') {
      if (route.mode === 'list') loadOrders();
      if (route.mode === 'detail') loadOrderDetail(route.id);
    } else if (route.module === 'stores' && canManageStaff) {
      if (route.mode === 'list') loadStores();
      if (route.mode === 'edit') loadSingleStore(route.id);
    } else if (route.module === 'staff' && canManageStaff) {
      if (route.mode === 'list') loadStaff();
      if (route.mode === 'edit') loadSingleStaff(route.id);
    }
  }, [user, route, canManageStaff, loadOrders, loadOrderDetail, loadStores, loadSingleStore, loadStaff, loadSingleStaff]);

  function openCreateStorePage() {
    setStoreMsg(null);
    setStoreName('');
    setStoreCode('');
    setWondersoftStoreId('');
    setLocationId('');
    setShiprocketPickup('');
    setStorePhone('');
    setStoreAddress('');
    setStoreShopDomain(user?.shop_domain || selectedShop || shops[0]?.shop_domain || '');
    navigate({ module: 'stores', mode: 'create' });
  }

  function openEditStorePage(st: PortalStore) {
    setStoreMsg(null);
    setConfirmDeleteStoreId(null);
    setEditingStore(st);
    setEditStoreName(st.name);
    setEditStoreShopDomain(st.shop_domain || '');
    setEditStoreCode(st.code || '');
    setEditWondersoftStoreId(st.wondersoft_store_id || '');
    setEditLocationId(st.location_id || '');
    setEditShiprocketPickup(st.shiprocket_pickup_location || '');
    setEditStorePhone(st.phone || '');
    setEditStoreAddress(st.address || '');
    setEditStoreActive(st.is_active !== false);
    navigate({ module: 'stores', mode: 'edit', id: st.id });
  }

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    setStoreMsg(null);
    setStoreSaving(true);
    try {
      await api('/api/portal/stores', {
        method: 'POST',
        body: JSON.stringify({
          name: storeName,
          shop_domain: user?.shop_domain || storeShopDomain || selectedShop || shops[0]?.shop_domain || '',
          code: storeCode || null,
          wondersoft_store_id: wondersoftStoreId || null,
          location_id: locationId || null,
          shiprocket_pickup_location: shiprocketPickup || null,
          phone: storePhone || null,
          address: storeAddress || null,
        }),
      });
      setStoreName('');
      setStoreCode('');
      setWondersoftStoreId('');
      setLocationId('');
      setShiprocketPickup('');
      setStorePhone('');
      setStoreAddress('');
      setStoreMsg({ tone: 'ok', text: 'Store created successfully.' });
      navigate({ module: 'stores', mode: 'list' });
    } catch (err) {
      setStoreMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStoreSaving(false);
    }
  }

  async function handleUpdateStore(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStore) return;
    setStoreMsg(null);
    setStoreSaving(true);
    try {
      await api(`/api/portal/stores/${editingStore.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editStoreName,
          shop_domain: user?.shop_domain || editStoreShopDomain,
          code: editStoreCode || null,
          wondersoft_store_id: editWondersoftStoreId || null,
          location_id: editLocationId || null,
          shiprocket_pickup_location: editShiprocketPickup || null,
          phone: editStorePhone || null,
          address: editStoreAddress || null,
          is_active: editStoreActive,
        }),
      });
      setEditingStore(null);
      setStoreMsg({ tone: 'ok', text: 'Store updated successfully.' });
      navigate({ module: 'stores', mode: 'list' });
    } catch (err) {
      setStoreMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStoreSaving(false);
    }
  }

  async function handleDeleteStore(id: number) {
    setStoreMsg(null);
    try {
      await api(`/api/portal/stores/${id}`, { method: 'DELETE' });
      setConfirmDeleteStoreId(null);
      setStoreMsg({ tone: 'ok', text: 'Store deleted.' });
      await loadStores();
    } catch (err) {
      setStoreMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  }

  function openCreateStaffPage() {
    setStaffMsg(null);
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('ops_manager');
    setNewShopDomain(user?.shop_domain || selectedShop || '');
    navigate({ module: 'staff', mode: 'create' });
  }

  function openEditStaffPage(s: StaffUser) {
    setStaffMsg(null);
    setConfirmDeleteId(null);
    setEditingStaff(s);
    setEditName(s.name);
    setEditEmail(s.email);
    setEditRole(s.role);
    setEditActive(s.is_active !== false);
    setEditPassword('');
    navigate({ module: 'staff', mode: 'edit', id: s.id });
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffMsg(null);
    setStaffSaving(true);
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
      navigate({ module: 'staff', mode: 'list' });
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStaffSaving(false);
    }
  }

  async function handleUpdateStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff) return;
    setStaffMsg(null);
    setStaffSaving(true);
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
      navigate({ module: 'staff', mode: 'list' });
    } catch (err) {
      setStaffMsg({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setStaffSaving(false);
    }
  }

  async function handleDeleteStaff(id: number) {
    setStaffMsg(null);
    try {
      await api(`/api/portal/staff/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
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

  if (!authChecked) {
    return (
      <div className="login-wrap">
        <div style={{ color: 'var(--muted)', fontSize: 14, fontWeight: 500 }}>Loading Staff Portal...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-wrap">
        <form className="login-box" onSubmit={handleLogin}>
          <div className="login-brand">
            <span className="brand-mark">TV</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>TechVantra Base</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Staff Operations Portal</div>
            </div>
          </div>
          <h1>Sign in to your account</h1>
          <p>Use the staff credentials configured in your Shopify App.</p>
          {loginError && <AlertBanner tone="err" text={loginError} />}
          <div className="field">
            <label>Staff Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@company.com" />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={loginLoading}>
            {loginLoading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="layout">
      <header className="mobile-header">
        <div className="mobile-header-left">
          <button
            type="button"
            className="menu-toggle-btn"
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
          <span className="mobile-brand-title">TechVantra Base</span>
        </div>
        <span className="mobile-view-pill">{activeModule}</span>
      </header>

      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand-row">
          <div className="brand-lockup">
            <span className="brand-mark">TV</span>
            <div className="brand">
              TechVantra Base
              <small>Staff Orders Portal</small>
            </div>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="nav-section-label">Workspace</div>

        <button
          className={`nav-btn ${activeModule === 'orders' ? 'active' : ''}`}
          onClick={() => navigate({ module: 'orders', mode: 'list' }, true)}
        >
          <ShoppingCart size={16} /> Orders
        </button>

        {canManageStaff && (
          <>
            <button
              className={`nav-btn ${activeModule === 'stores' ? 'active' : ''}`}
              onClick={() => navigate({ module: 'stores', mode: 'list' }, true)}
            >
              <Store size={16} /> Stores
            </button>
            <button
              className={`nav-btn ${activeModule === 'staff' ? 'active' : ''}`}
              onClick={() => navigate({ module: 'staff', mode: 'list' }, true)}
            >
              <Users size={16} /> Staff
            </button>
          </>
        )}

        <div className="sidebar-footer">
          <div className="user-pill">
            <span className="avatar-circle">{getInitials(user.name)}</span>
            <div className="user-meta">
              <div className="user-meta-name">{user.name}</div>
              <div className="user-meta-sub">{user.email}</div>
              <div className="user-meta-sub">{formatRoleLabel(user.role)}</div>
            </div>
          </div>
          <button
            className="nav-btn"
            onClick={() => {
              setMobileMenuOpen(false);
              handleLogout();
            }}
          >
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="main">
        {route.module === 'stores' && canManageStaff ? (
          route.mode === 'create' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                    <ArrowLeft size={14} /> Back to Stores
                  </button>
                  <div className="page-title-block">
                    <h1>Create Store</h1>
                    <p className="page-subtitle">Configure a retail store with Wondersoft Store ID, Location ID, and pickup mapping.</p>
                  </div>
                </div>
              </div>

              {storeMsg && <AlertBanner tone={storeMsg.tone} text={storeMsg.text} onDismiss={() => setStoreMsg(null)} />}

              <div className="panel">
                <div className="panel-header">
                  <h2>Store & Mapping Details</h2>
                </div>
                <form className="form-grid" onSubmit={handleCreateStore}>
                  <div className="form-field">
                    <label>
                      Store Name <span className="req-star">*</span>
                    </label>
                    <input required placeholder="e.g. Mumbai Flagship Store" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>Store Code</label>
                    <input placeholder="e.g. MUM-01" value={storeCode} onChange={(e) => setStoreCode(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>Wondersoft Store ID</label>
                    <input placeholder="e.g. WS-MUM-01" value={wondersoftStoreId} onChange={(e) => setWondersoftStoreId(e.target.value)} />
                    <span className="field-hint">POS store identifier configured in Wondersoft.</span>
                  </div>
                  <div className="form-field">
                    <label>Location ID</label>
                    <input placeholder="e.g. LOC-987654" value={locationId} onChange={(e) => setLocationId(e.target.value)} />
                    <span className="field-hint">Shopify / POS location ID for inventory routing.</span>
                  </div>
                  <div className="form-field">
                    <label>Shiprocket Pickup Location</label>
                    <input placeholder="Exact Shiprocket pickup warehouse name" value={shiprocketPickup} onChange={(e) => setShiprocketPickup(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>Phone</label>
                    <input placeholder="+91 98765 43210" value={storePhone} onChange={(e) => setStorePhone(e.target.value)} />
                  </div>
                  <div className="form-field full-span">
                    <label>Address</label>
                    <input placeholder="Street, area, city, pincode" value={storeAddress} onChange={(e) => setStoreAddress(e.target.value)} />
                  </div>
                  {!user.shop_domain && shops.length > 0 && (
                    <div className="form-field">
                      <label>Shopify Store</label>
                      <select value={storeShopDomain || shops[0]?.shop_domain || ''} onChange={(e) => setStoreShopDomain(e.target.value)}>
                        {shops.map((s) => (
                          <option key={s.shop_domain} value={s.shop_domain}>{s.shop_domain}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={storeSaving}>
                      <Plus size={14} /> {storeSaving ? 'Creating...' : 'Create Store'}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : route.mode === 'edit' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                    <ArrowLeft size={14} /> Back to Stores
                  </button>
                  <div className="page-title-block">
                    <h1>Update Store {editingStore ? `— ${editingStore.name}` : `#${route.id}`}</h1>
                    <p className="page-subtitle">Edit Wondersoft Store ID, Location ID, Shiprocket pickup, and store status.</p>
                  </div>
                </div>
              </div>

              {storeMsg && <AlertBanner tone={storeMsg.tone} text={storeMsg.text} onDismiss={() => setStoreMsg(null)} />}

              <div className="panel">
                {storeEditLoading ? (
                  <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Loading store details...</p>
                ) : !editingStore ? (
                  <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Store not found.</p>
                ) : (
                  <form className="form-grid" onSubmit={handleUpdateStore}>
                    <div className="form-field">
                      <label>
                        Store Name <span className="req-star">*</span>
                      </label>
                      <input required placeholder="Store Name" value={editStoreName} onChange={(e) => setEditStoreName(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Store Code</label>
                      <input placeholder="Store Code" value={editStoreCode} onChange={(e) => setEditStoreCode(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Wondersoft Store ID</label>
                      <input placeholder="Wondersoft Store ID" value={editWondersoftStoreId} onChange={(e) => setEditWondersoftStoreId(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Location ID</label>
                      <input placeholder="Location ID" value={editLocationId} onChange={(e) => setEditLocationId(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Shiprocket Pickup Location</label>
                      <input placeholder="Shiprocket Pickup" value={editShiprocketPickup} onChange={(e) => setEditShiprocketPickup(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Phone</label>
                      <input placeholder="Phone" value={editStorePhone} onChange={(e) => setEditStorePhone(e.target.value)} />
                    </div>
                    <div className="form-field full-span">
                      <label>Address</label>
                      <input placeholder="Address" value={editStoreAddress} onChange={(e) => setEditStoreAddress(e.target.value)} />
                    </div>
                    {!user.shop_domain && shops.length > 0 && (
                      <div className="form-field">
                        <label>Shopify Store</label>
                        <select value={editStoreShopDomain} onChange={(e) => setEditStoreShopDomain(e.target.value)}>
                          <option value="">All / Unassigned</option>
                          {shops.map((s) => (
                            <option key={s.shop_domain} value={s.shop_domain}>{s.shop_domain}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="form-field">
                      <label>Store Status</label>
                      <label className="checkbox-field">
                        <input type="checkbox" checked={editStoreActive} onChange={(e) => setEditStoreActive(e.target.checked)} />
                        Active store
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="btn btn-primary" disabled={storeSaving}>
                        {storeSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="topbar">
                <div className="page-title-block">
                  <div className="page-title-row">
                    <h1>Stores & Locations</h1>
                    <span className="count-pill">{storesList.length}</span>
                  </div>
                  <p className="page-subtitle">Manage retail outlets, Wondersoft Store IDs, Location IDs, and Shiprocket pickup points.</p>
                </div>
                <div className="controls">
                  <button className="btn btn-primary" onClick={openCreateStorePage}>
                    <Plus size={15} /> Create Store
                  </button>
                  <button className="btn btn-secondary" onClick={loadStores} disabled={storesLoading}>
                    <RefreshCw size={14} /> Refresh
                  </button>
                </div>
              </div>

              {storeMsg && <AlertBanner tone={storeMsg.tone} text={storeMsg.text} onDismiss={() => setStoreMsg(null)} />}

              <div className="panel table-panel">
                {storesList.length > 0 && (
                  <div className="panel-toolbar">
                    <div className="search-input-wrap">
                      <Search size={15} />
                      <input
                        placeholder="Search store name, Wondersoft ID, Location ID..."
                        value={storeSearch}
                        onChange={(e) => setStoreSearch(e.target.value)}
                      />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Showing {filteredStores.length} of {storesList.length} stores
                    </span>
                  </div>
                )}

                {storesLoading ? (
                  <div className="empty-state">
                    <p>Loading stores...</p>
                  </div>
                ) : storesList.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Store size={24} />
                    </div>
                    <h3>No stores configured yet</h3>
                    <p>
                      Use the <strong>Create Store</strong> button above to add your first store with Wondersoft Store ID and Location ID.
                    </p>
                  </div>
                ) : filteredStores.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Search size={22} />
                    </div>
                    <h3>No matching stores</h3>
                    <p>No stores matched "{storeSearch}". Clear your search to see all stores.</p>
                  </div>
                ) : (
                  <>
                    <div className="desktop-table table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Store</th>
                            <th>Wondersoft Store ID</th>
                            <th>Location ID</th>
                            <th>Code</th>
                            <th>Shiprocket Pickup</th>
                            <th>Shopify Store</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStores.map((st) => (
                            <tr key={st.id}>
                              <td>
                                <strong>{st.name}</strong>
                                {(st.phone || st.address) && (
                                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                                    {[st.phone, st.address].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                              </td>
                              <td>{st.wondersoft_store_id ? <span className="code-chip">{st.wondersoft_store_id}</span> : '—'}</td>
                              <td>{st.location_id ? <span className="code-chip">{st.location_id}</span> : '—'}</td>
                              <td>{st.code ? <span className="code-chip">{st.code}</span> : '—'}</td>
                              <td>{st.shiprocket_pickup_location || '—'}</td>
                              <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{st.shop_domain || '—'}</td>
                              <td>
                                <span className={`badge ${st.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                                  {st.is_active !== false ? 'Active' : 'Disabled'}
                                </span>
                              </td>
                              <td>
                                <div className="controls">
                                  <button className="btn btn-secondary btn-sm" onClick={() => openEditStorePage(st)}>
                                    <Pencil size={13} /> Edit
                                  </button>
                                  {confirmDeleteStoreId === st.id ? (
                                    <>
                                      <button className="btn btn-danger btn-sm" onClick={() => handleDeleteStore(st.id)}>
                                        Confirm
                                      </button>
                                      <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDeleteStoreId(null)}>
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button className="btn btn-ghost-danger btn-sm" onClick={() => setConfirmDeleteStoreId(st.id)}>
                                      <Trash2 size={13} /> Delete
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="mobile-cards">
                      {filteredStores.map((st) => (
                        <div key={st.id} className="mobile-card">
                          <div className="mobile-card-head">
                            <div>
                              <div className="mobile-card-title">{st.name}</div>
                              {(st.phone || st.address) && (
                                <div className="mobile-card-sub">{[st.phone, st.address].filter(Boolean).join(' • ')}</div>
                              )}
                            </div>
                            <span className={`badge ${st.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                              {st.is_active !== false ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <div className="mobile-kv-grid">
                            <div>
                              <div className="mobile-kv-label">Wondersoft Store ID</div>
                              <div className="mobile-kv-val">{st.wondersoft_store_id || '—'}</div>
                            </div>
                            <div>
                              <div className="mobile-kv-label">Location ID</div>
                              <div className="mobile-kv-val">{st.location_id || '—'}</div>
                            </div>
                            <div>
                              <div className="mobile-kv-label">Code</div>
                              <div className="mobile-kv-val">{st.code || '—'}</div>
                            </div>
                            <div>
                              <div className="mobile-kv-label">Shiprocket Pickup</div>
                              <div className="mobile-kv-val">{st.shiprocket_pickup_location || '—'}</div>
                            </div>
                            <div>
                              <div className="mobile-kv-label">Shopify Store</div>
                              <div className="mobile-kv-val">{st.shop_domain || '—'}</div>
                            </div>
                          </div>
                          <div className="mobile-card-actions">
                            <button className="btn btn-secondary btn-sm" onClick={() => openEditStorePage(st)}>
                              <Pencil size={13} /> Edit
                            </button>
                            {confirmDeleteStoreId === st.id ? (
                              <>
                                <button className="btn btn-danger btn-sm" onClick={() => handleDeleteStore(st.id)}>
                                  Confirm Delete
                                </button>
                                <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDeleteStoreId(null)}>
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button className="btn btn-ghost-danger btn-sm" onClick={() => setConfirmDeleteStoreId(st.id)}>
                                <Trash2 size={13} /> Delete
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )
        ) : route.module === 'staff' && canManageStaff ? (
          route.mode === 'create' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                    <ArrowLeft size={14} /> Back to Staff
                  </button>
                  <div className="page-title-block">
                    <h1>Create Staff User</h1>
                    <p className="page-subtitle">Provision a new account for the Staff Orders Portal.</p>
                  </div>
                </div>
              </div>

              {staffMsg && <AlertBanner tone={staffMsg.tone} text={staffMsg.text} onDismiss={() => setStaffMsg(null)} />}

              <div className="panel">
                <div className="panel-header">
                  <h2>Account Details</h2>
                </div>
                <form className="form-grid" onSubmit={handleCreateStaff}>
                  <div className="form-field">
                    <label>
                      Full Name <span className="req-star">*</span>
                    </label>
                    <input required placeholder="e.g. Rahul Sharma" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>
                      Email <span className="req-star">*</span>
                    </label>
                    <input required type="email" placeholder="rahul@company.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>
                      Password <span className="req-star">*</span>
                    </label>
                    <input required minLength={6} type="password" placeholder="Minimum 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>Role</label>
                    <select value={newRole} onChange={(e) => setNewRole(e.target.value as StaffRole)}>
                      <option value="ops_manager">Ops Manager</option>
                      <option value="store_staff">Store Staff</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </div>
                  {!user.shop_domain && shops.length > 0 && (
                    <div className="form-field">
                      <label>Store Scope</label>
                      <select value={newShopDomain} onChange={(e) => setNewShopDomain(e.target.value)}>
                        <option value="">All Stores (Global)</option>
                        {shops.map((s) => (
                          <option key={s.shop_domain} value={s.shop_domain}>{s.shop_domain}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={staffSaving}>
                      <Plus size={14} /> {staffSaving ? 'Creating...' : 'Create Staff'}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : route.mode === 'edit' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                    <ArrowLeft size={14} /> Back to Staff
                  </button>
                  <div className="page-title-block">
                    <h1>Update Staff User {editingStaff ? `— ${editingStaff.name}` : `#${route.id}`}</h1>
                    <p className="page-subtitle">Modify role permissions, credentials, or account status.</p>
                  </div>
                </div>
              </div>

              {staffMsg && <AlertBanner tone={staffMsg.tone} text={staffMsg.text} onDismiss={() => setStaffMsg(null)} />}

              <div className="panel">
                {staffEditLoading ? (
                  <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Loading staff user...</p>
                ) : !editingStaff ? (
                  <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Staff user not found.</p>
                ) : (
                  <form className="form-grid" onSubmit={handleUpdateStaff}>
                    <div className="form-field">
                      <label>
                        Full Name <span className="req-star">*</span>
                      </label>
                      <input required placeholder="Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>
                        Email <span className="req-star">*</span>
                      </label>
                      <input required type="email" placeholder="Email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Role</label>
                      <select value={editRole} onChange={(e) => setEditRole(e.target.value as StaffRole)}>
                        <option value="ops_manager">Ops Manager</option>
                        <option value="store_staff">Store Staff</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label>New Password</label>
                      <input type="password" minLength={6} placeholder="Leave blank to keep existing" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Account Status</label>
                      <label className="checkbox-field">
                        <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
                        Active account
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="btn btn-primary" disabled={staffSaving}>
                        {staffSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="topbar">
                <div className="page-title-block">
                  <div className="page-title-row">
                    <h1>Staff Management</h1>
                    <span className="count-pill">{staffList.length}</span>
                  </div>
                  <p className="page-subtitle">Manage team members, portal access roles, and store assignments.</p>
                </div>
                <div className="controls">
                  <button className="btn btn-primary" onClick={openCreateStaffPage}>
                    <Plus size={15} /> Create Staff
                  </button>
                  <button className="btn btn-secondary" onClick={loadStaff} disabled={staffLoading}>
                    <RefreshCw size={14} /> Refresh
                  </button>
                </div>
              </div>

              {staffMsg && <AlertBanner tone={staffMsg.tone} text={staffMsg.text} onDismiss={() => setStaffMsg(null)} />}

              <div className="panel table-panel">
                {staffList.length > 0 && (
                  <div className="panel-toolbar">
                    <div className="controls filter-controls" style={{ flex: '1 1 auto' }}>
                      <div className="search-input-wrap">
                        <Search size={15} />
                        <input
                          placeholder="Search name, email, store..."
                          value={staffSearch}
                          onChange={(e) => setStaffSearch(e.target.value)}
                        />
                      </div>
                      <select value={staffRoleFilter} onChange={(e) => setStaffRoleFilter(e.target.value)}>
                        <option value="">All Roles</option>
                        <option value="super_admin">Super Admin</option>
                        <option value="ops_manager">Ops Manager</option>
                        <option value="store_staff">Store Staff</option>
                      </select>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Showing {filteredStaff.length} of {staffList.length} members
                    </span>
                  </div>
                )}

                {staffLoading ? (
                  <div className="empty-state">
                    <p>Loading staff users...</p>
                  </div>
                ) : staffList.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Users size={24} />
                    </div>
                    <h3>No staff members yet</h3>
                    <p>
                      Use the <strong>Create Staff</strong> button above to invite team members to the portal.
                    </p>
                  </div>
                ) : filteredStaff.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Search size={22} />
                    </div>
                    <h3>No matching staff members</h3>
                    <p>Adjust your search or role filter to view team members.</p>
                  </div>
                ) : (
                  <>
                    <div className="desktop-table table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Member</th>
                            <th>Store</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStaff.map((s) => (
                            <tr key={s.id}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <span className="avatar-circle light">{getInitials(s.name)}</span>
                                  <div>
                                    <strong>{s.name}</strong>
                                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{s.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{s.shop_domain || 'All Stores'}</td>
                              <td>
                                <span className={`badge ${s.role === 'super_admin' ? 'badge-info' : 'badge-neutral'}`}>
                                  {formatRoleLabel(s.role)}
                                </span>
                              </td>
                              <td>
                                <span className={`badge ${s.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                                  {s.is_active !== false ? 'Active' : 'Disabled'}
                                </span>
                              </td>
                              <td>
                                <div className="controls">
                                  <button className="btn btn-secondary btn-sm" onClick={() => openEditStaffPage(s)}>
                                    <Pencil size={13} /> Edit
                                  </button>
                                  {s.id !== user.id && (
                                    confirmDeleteId === s.id ? (
                                      <>
                                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteStaff(s.id)}>
                                          Confirm
                                        </button>
                                        <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDeleteId(null)}>
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <button className="btn btn-ghost-danger btn-sm" onClick={() => setConfirmDeleteId(s.id)}>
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
                    </div>

                    <div className="mobile-cards">
                      {filteredStaff.map((s) => (
                        <div key={s.id} className="mobile-card">
                          <div className="mobile-card-head">
                            <div>
                              <div className="mobile-card-title">{s.name}</div>
                              <div className="mobile-card-sub">{s.email}</div>
                            </div>
                            <span className={`badge ${s.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                              {s.is_active !== false ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <div className="mobile-kv-grid">
                            <div>
                              <div className="mobile-kv-label">Role</div>
                              <div className="mobile-kv-val">{formatRoleLabel(s.role)}</div>
                            </div>
                            <div>
                              <div className="mobile-kv-label">Store</div>
                              <div className="mobile-kv-val">{s.shop_domain || 'All Stores'}</div>
                            </div>
                          </div>
                          <div className="mobile-card-actions">
                            <button className="btn btn-secondary btn-sm" onClick={() => openEditStaffPage(s)}>
                              <Pencil size={13} /> Edit
                            </button>
                            {s.id !== user.id && (
                              confirmDeleteId === s.id ? (
                                <>
                                  <button className="btn btn-danger btn-sm" onClick={() => handleDeleteStaff(s.id)}>
                                    Confirm Delete
                                  </button>
                                  <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDeleteId(null)}>
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button className="btn btn-ghost-danger btn-sm" onClick={() => setConfirmDeleteId(s.id)}>
                                  <Trash2 size={13} /> Delete
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )
        ) : route.module === 'orders' && route.mode === 'detail' ? (
          <>
            <div className="topbar">
              <div className="topbar-title-group">
                <button className="btn btn-secondary" onClick={() => navigate({ module: 'orders', mode: 'list' })}>
                  <ArrowLeft size={14} /> Back to Orders
                </button>
                <div className="page-title-block">
                  <h1>Order {orderDetail ? String(orderDetail.order.name) : `#${route.id}`}</h1>
                  <p className="page-subtitle">Synced Shopify order summary and purchased line items.</p>
                </div>
              </div>
              {orderDetail && (
                <div className="controls">
                  <StatusBadge value={String(orderDetail.order.financial_status || '')} />
                  <StatusBadge value={String(orderDetail.order.fulfillment_status || '')} />
                </div>
              )}
            </div>

            {orderDetailError && <AlertBanner tone="err" text={orderDetailError} />}

            {orderDetailLoading ? (
              <div className="panel">
                <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Loading order details...</p>
              </div>
            ) : orderDetail ? (
              <>
                <div className="grid-cards">
                  <div className="card">
                    <div className="card-label">Total</div>
                    <div className="card-value">
                      {String(orderDetail.order.currency || '')} {String(orderDetail.order.total_price || '0')}
                    </div>
                  </div>
                  <div className="card">
                    <div className="card-label">Customer Contact</div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8, wordBreak: 'break-word' }}>
                      {String(orderDetail.order.email || orderDetail.order.phone || '—')}
                    </div>
                  </div>
                  <div className="card">
                    <div className="card-label">Shop Domain</div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8, wordBreak: 'break-word' }}>
                      {String(orderDetail.order.shop_domain || '—')}
                    </div>
                  </div>
                  <div className="card">
                    <div className="card-label">Order Date</div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>
                      {orderDetail.order.shopify_created_at
                        ? new Date(String(orderDetail.order.shopify_created_at)).toLocaleString()
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="panel table-panel">
                  <div className="panel-toolbar">
                    <strong style={{ fontSize: 15 }}>Line Items ({orderDetail.lineItems.length})</strong>
                  </div>
                  <div className="desktop-table table-wrap">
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
                              <strong>{String(li.title)}</strong> {li.variant_title ? `(${String(li.variant_title)})` : ''}
                            </td>
                            <td>{li.sku ? <span className="code-chip">{String(li.sku)}</span> : '—'}</td>
                            <td>{String(li.quantity)}</td>
                            <td>{String(li.price)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mobile-cards">
                    {orderDetail.lineItems.map((li) => (
                      <div key={String(li.id)} className="mobile-card">
                        <div className="mobile-card-title">
                          {String(li.title)} {li.variant_title ? `(${String(li.variant_title)})` : ''}
                        </div>
                        <div className="mobile-kv-grid">
                          <div>
                            <div className="mobile-kv-label">SKU</div>
                            <div className="mobile-kv-val">{String(li.sku || '—')}</div>
                          </div>
                          <div>
                            <div className="mobile-kv-label">Qty × Price</div>
                            <div className="mobile-kv-val">
                              {String(li.quantity)} × {String(li.price)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </>
        ) : (
          <>
            <div className="topbar">
              <div className="page-title-block">
                <div className="page-title-row">
                  <h1>Orders</h1>
                  <span className="count-pill">{total}</span>
                </div>
                <p className="page-subtitle">Real-time synced orders from Shopify webhooks and historical imports.</p>
              </div>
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

            {errorMsg && <AlertBanner tone="err" text={errorMsg} onDismiss={() => setErrorMsg('')} />}

            <div className="panel table-panel">
              <div className="panel-toolbar">
                <div className="controls filter-controls" style={{ flex: '1 1 auto' }}>
                  <div className="search-input-wrap">
                    <Search size={15} />
                    <input
                      placeholder="Search order #, email, phone..."
                      value={search}
                      onChange={(e) => {
                        setPage(0);
                        setSearch(e.target.value);
                      }}
                    />
                  </div>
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
                <div className="empty-state">
                  <p>Loading orders from database...</p>
                </div>
              ) : orders.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <ShoppingCart size={24} />
                  </div>
                  <h3>No orders found</h3>
                  <p>Sync historical orders or wait for incoming Shopify webhooks to see them listed here.</p>
                </div>
              ) : (
                <>
                  <div className="desktop-table table-wrap">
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
                          <tr
                            key={o.id}
                            className="clickable"
                            onClick={() => navigate({ module: 'orders', mode: 'detail', id: o.id })}
                          >
                            <td><strong>{o.name}</strong></td>
                            <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>
                              {o.shopify_created_at ? new Date(o.shopify_created_at).toLocaleString() : '—'}
                            </td>
                            <td>{o.email || o.phone || '—'}</td>
                            <td>{String(o.items_count)}</td>
                            <td><StatusBadge value={o.financial_status} /></td>
                            <td><StatusBadge value={o.fulfillment_status} /></td>
                            <td><strong>{o.currency} {o.total_price}</strong></td>
                            <td>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate({ module: 'orders', mode: 'detail', id: o.id });
                                }}
                              >
                                <Eye size={13} /> View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mobile-cards">
                    {orders.map((o) => (
                      <div
                        key={o.id}
                        className="mobile-card clickable"
                        onClick={() => navigate({ module: 'orders', mode: 'detail', id: o.id })}
                      >
                        <div className="mobile-card-head">
                          <div>
                            <div className="mobile-card-title">{o.name}</div>
                            <div className="mobile-card-sub">
                              {o.shopify_created_at ? new Date(o.shopify_created_at).toLocaleString() : '—'}
                            </div>
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>
                            {o.currency} {o.total_price}
                          </div>
                        </div>
                        <div className="mobile-kv-grid">
                          <div>
                            <div className="mobile-kv-label">Customer</div>
                            <div className="mobile-kv-val">{o.email || o.phone || '—'}</div>
                          </div>
                          <div>
                            <div className="mobile-kv-label">Items</div>
                            <div className="mobile-kv-val">{String(o.items_count)}</div>
                          </div>
                          <div>
                            <div className="mobile-kv-label">Payment</div>
                            <div className="mobile-kv-val"><StatusBadge value={o.financial_status} /></div>
                          </div>
                          <div>
                            <div className="mobile-kv-label">Fulfillment</div>
                            <div className="mobile-kv-val"><StatusBadge value={o.fulfillment_status} /></div>
                          </div>
                        </div>
                        <div className="mobile-card-actions">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate({ module: 'orders', mode: 'detail', id: o.id });
                            }}
                          >
                            <Eye size={13} /> View Order
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {total > pageSize && (
                <div className="pagination-bar">
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Page {page + 1} of {totalPages}
                  </span>
                  <div className="controls">
                    <button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                      Previous
                    </button>
                    <button className="btn btn-secondary btn-sm" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
