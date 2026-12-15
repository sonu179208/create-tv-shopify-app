import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  LogOut,
  MapPin,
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
  shiprocket_pickup_location: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  latitude: string | null;
  longitude: string | null;
  google_maps_url: string | null;
  is_active: boolean;
  created_at?: string;
}

interface StoreFormValues {
  name: string;
  shop_domain: string;
  code: string;
  wondersoft_store_id: string;
  shiprocket_pickup_location: string;
  email: string;
  phone: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  latitude: string;
  longitude: string;
  google_maps_url: string;
  is_active: boolean;
}

const EMPTY_STORE_FORM: StoreFormValues = {
  name: '',
  shop_domain: '',
  code: '',
  wondersoft_store_id: '',
  shiprocket_pickup_location: '',
  email: '',
  phone: '',
  address_line_1: '',
  address_line_2: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  latitude: '',
  longitude: '',
  google_maps_url: '',
  is_active: true,
};

function storeToFormValues(st: PortalStore): StoreFormValues {
  return {
    name: st.name || '',
    shop_domain: st.shop_domain || '',
    code: st.code || '',
    wondersoft_store_id: st.wondersoft_store_id || '',
    shiprocket_pickup_location: st.shiprocket_pickup_location || '',
    email: st.email || '',
    phone: st.phone || '',
    address_line_1: st.address_line_1 || st.address || '',
    address_line_2: st.address_line_2 || '',
    city: st.city || '',
    state: st.state || '',
    pincode: st.pincode || '',
    country: st.country || 'India',
    latitude: st.latitude || '',
    longitude: st.longitude || '',
    google_maps_url: st.google_maps_url || '',
    is_active: st.is_active !== false,
  };
}

function resolveStoreMapUrl(st: Pick<PortalStore, 'google_maps_url' | 'latitude' | 'longitude'>): string | null {
  if (st.google_maps_url?.trim()) return st.google_maps_url.trim();
  if (st.latitude?.trim() && st.longitude?.trim()) {
    return `https://www.google.com/maps?q=${encodeURIComponent(`${st.latitude.trim()},${st.longitude.trim()}`)}`;
  }
  return null;
}

function formatStoreLocality(st: PortalStore): string {
  const parts = [st.city, st.state, st.pincode].map((v) => (v || '').trim()).filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return st.address || '';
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

function StoreFormFields({
  form,
  setForm,
  shops,
  userShopDomain,
  allowUnassignedShop,
}: {
  form: StoreFormValues;
  setForm: React.Dispatch<React.SetStateAction<StoreFormValues>>;
  shops: Shop[];
  userShopDomain: string | null;
  allowUnassignedShop?: boolean;
}) {
  const update = <K extends keyof StoreFormValues>(key: K, val: StoreFormValues[K]) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const mapPreview = resolveStoreMapUrl(form);

  return (
    <div className="polaris-two-col">
      <div className="polaris-col">
        <div className="panel">
          <div className="panel-header">
            <h2>Store details</h2>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label>
                Store name <span className="req-star">*</span>
              </label>
              <input
                required
                placeholder="e.g. Mumbai Flagship Store"
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Store code</label>
              <input
                placeholder="e.g. MUM-01"
                value={form.code}
                onChange={(e) => update('code', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Wondersoft store ID</label>
              <input
                placeholder="e.g. 2"
                value={form.wondersoft_store_id}
                onChange={(e) => update('wondersoft_store_id', e.target.value)}
              />
              <span className="field-hint">Wondersoft POS location ID for inventory & order sync.</span>
            </div>
            <div className="form-field">
              <label>Shiprocket pickup location</label>
              <input
                placeholder="Exact Shiprocket pickup warehouse name"
                value={form.shiprocket_pickup_location}
                onChange={(e) => update('shiprocket_pickup_location', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>Address & map coordinates</h2>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label>Address line 1</label>
              <input
                placeholder="Building, street, shop no."
                value={form.address_line_1}
                onChange={(e) => update('address_line_1', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Address line 2</label>
              <input
                placeholder="Area, landmark, locality"
                value={form.address_line_2}
                onChange={(e) => update('address_line_2', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>City</label>
              <input
                placeholder="e.g. Mumbai"
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>State</label>
              <input
                placeholder="e.g. Maharashtra"
                value={form.state}
                onChange={(e) => update('state', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Pincode / Postal code</label>
              <input
                placeholder="e.g. 400053"
                value={form.pincode}
                onChange={(e) => update('pincode', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Country</label>
              <input
                placeholder="e.g. India"
                value={form.country}
                onChange={(e) => update('country', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Latitude</label>
              <input
                placeholder="e.g. 19.0760"
                value={form.latitude}
                onChange={(e) => update('latitude', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Longitude</label>
              <input
                placeholder="e.g. 72.8777"
                value={form.longitude}
                onChange={(e) => update('longitude', e.target.value)}
              />
            </div>
            <div className="form-field full-span">
              <label>Google Maps link</label>
              <input
                type="url"
                placeholder="https://maps.google.com/?q=19.0760,72.8777"
                value={form.google_maps_url}
                onChange={(e) => update('google_maps_url', e.target.value)}
              />
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                {form.latitude.trim() && form.longitude.trim() && !form.google_maps_url.trim() && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      update(
                        'google_maps_url',
                        `https://www.google.com/maps?q=${encodeURIComponent(`${form.latitude.trim()},${form.longitude.trim()}`)}`,
                      )
                    }
                  >
                    <MapPin size={12} /> Generate link from Lat/Lng
                  </button>
                )}
                {mapPreview && (
                  <a className="inline-link" style={{ fontSize: 12 }} href={mapPreview} target="_blank" rel="noreferrer">
                    <ExternalLink size={12} /> Preview on Google Maps
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="polaris-col">
        <div className="panel">
          <div className="panel-header">
            <h2>Status</h2>
          </div>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
            <div className="form-field">
              <label>Store status</label>
              <select
                value={form.is_active ? 'active' : 'inactive'}
                onChange={(e) => update('is_active', e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            {!userShopDomain && shops.length > 0 && (
              <div className="form-field">
                <label>Shopify store</label>
                <select
                  value={form.shop_domain || (allowUnassignedShop ? '' : shops[0]?.shop_domain || '')}
                  onChange={(e) => update('shop_domain', e.target.value)}
                >
                  {allowUnassignedShop && <option value="">All / Unassigned</option>}
                  {shops.map((s) => (
                    <option key={s.shop_domain} value={s.shop_domain}>
                      {s.shop_domain}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>Contact</h2>
          </div>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
            <div className="form-field">
              <label>Email ID</label>
              <input
                type="email"
                placeholder="store@company.com"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Phone</label>
              <input
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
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
  const [createStoreForm, setCreateStoreForm] = useState<StoreFormValues>(EMPTY_STORE_FORM);

  const [editingStore, setEditingStore] = useState<PortalStore | null>(null);
  const [storeEditLoading, setStoreEditLoading] = useState(false);
  const [editStoreForm, setEditStoreForm] = useState<StoreFormValues>(EMPTY_STORE_FORM);
  const [confirmDeleteStoreId, setConfirmDeleteStoreId] = useState<number | null>(null);

  const canManageStaff = Boolean(user && (user.role === 'super_admin' || user.role === 'ops_manager'));
  const activeModule: PortalModule = route.module;

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    if (!q) return storesList;
    return storesList.filter((st) =>
      [
        st.name,
        st.wondersoft_store_id,
        st.code,
        st.shiprocket_pickup_location,
        st.email,
        st.phone,
        st.city,
        st.state,
        st.pincode,
        st.shop_domain,
      ]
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
        setEditStoreForm(storeToFormValues(st));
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
    setCreateStoreForm({
      ...EMPTY_STORE_FORM,
      shop_domain: user?.shop_domain || selectedShop || shops[0]?.shop_domain || '',
    });
    navigate({ module: 'stores', mode: 'create' });
  }

  function openEditStorePage(st: PortalStore) {
    setStoreMsg(null);
    setConfirmDeleteStoreId(null);
    setEditingStore(st);
    setEditStoreForm(storeToFormValues(st));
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
          name: createStoreForm.name,
          shop_domain: user?.shop_domain || createStoreForm.shop_domain || selectedShop || shops[0]?.shop_domain || '',
          code: createStoreForm.code || null,
          wondersoft_store_id: createStoreForm.wondersoft_store_id || null,
          shiprocket_pickup_location: createStoreForm.shiprocket_pickup_location || null,
          email: createStoreForm.email || null,
          phone: createStoreForm.phone || null,
          address_line_1: createStoreForm.address_line_1 || null,
          address_line_2: createStoreForm.address_line_2 || null,
          city: createStoreForm.city || null,
          state: createStoreForm.state || null,
          pincode: createStoreForm.pincode || null,
          country: createStoreForm.country || null,
          latitude: createStoreForm.latitude || null,
          longitude: createStoreForm.longitude || null,
          google_maps_url: createStoreForm.google_maps_url || null,
          is_active: createStoreForm.is_active,
        }),
      });
      setCreateStoreForm(EMPTY_STORE_FORM);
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
          name: editStoreForm.name,
          shop_domain: user?.shop_domain || editStoreForm.shop_domain,
          code: editStoreForm.code || null,
          wondersoft_store_id: editStoreForm.wondersoft_store_id || null,
          shiprocket_pickup_location: editStoreForm.shiprocket_pickup_location || null,
          email: editStoreForm.email || null,
          phone: editStoreForm.phone || null,
          address_line_1: editStoreForm.address_line_1 || null,
          address_line_2: editStoreForm.address_line_2 || null,
          city: editStoreForm.city || null,
          state: editStoreForm.state || null,
          pincode: editStoreForm.pincode || null,
          country: editStoreForm.country || null,
          latitude: editStoreForm.latitude || null,
          longitude: editStoreForm.longitude || null,
          google_maps_url: editStoreForm.google_maps_url || null,
          is_active: editStoreForm.is_active,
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
      <header className="admin-topbar">
        <div className="admin-topbar-left">
          <button
            type="button"
            className="menu-toggle-btn"
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={18} />
          </button>
          <div className="brand-lockup">
            <span className="brand-mark">TV</span>
            <span className="brand">TechVantra Base</span>
            <span className="brand-subpill">Staff Portal</span>
          </div>
        </div>

        <div className="admin-topbar-right">
          <div className="topbar-user">
            <span className="avatar-circle">{getInitials(user.name)}</span>
            <div>
              <div className="topbar-user-name">{user.name}</div>
            </div>
            <span className="topbar-user-role">• {formatRoleLabel(user.role)}</span>
          </div>
          <button
            type="button"
            className="topbar-signout-btn"
            onClick={() => {
              setMobileMenuOpen(false);
              handleLogout();
            }}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </header>

      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="drawer-header-mobile">
          <div className="brand-lockup">
            <span className="brand-mark">TV</span>
            <strong style={{ fontSize: 14, color: '#1a1a1a' }}>TechVantra Base</strong>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="nav-section-label">Portal</div>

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
          <div className="sidebar-account-box">
            <div style={{ fontWeight: 600, color: '#1a1a1a', fontSize: 12.5 }}>{user.name}</div>
            <div style={{ fontSize: 11, color: '#616161', wordBreak: 'break-word' }}>{user.email}</div>
            <div style={{ fontSize: 11, color: '#616161', marginTop: 2 }}>{formatRoleLabel(user.role)}</div>
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="page-inner">
        {route.module === 'stores' && canManageStaff ? (
          route.mode === 'create' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button
                    type="button"
                    className="back-icon-btn"
                    title="Back to Stores"
                    aria-label="Back to Stores"
                    onClick={() => navigate({ module: 'stores', mode: 'list' })}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="page-title-block">
                    <h1>Add store</h1>
                  </div>
                </div>
                <div className="controls">
                  <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                    Discard
                  </button>
                  <button type="submit" form="store-create-form" className="btn btn-primary" disabled={storeSaving}>
                    {storeSaving ? 'Saving...' : 'Save store'}
                  </button>
                </div>
              </div>

              {storeMsg && <AlertBanner tone={storeMsg.tone} text={storeMsg.text} onDismiss={() => setStoreMsg(null)} />}

              <form id="store-create-form" onSubmit={handleCreateStore}>
                <StoreFormFields
                  form={createStoreForm}
                  setForm={setCreateStoreForm}
                  shops={shops}
                  userShopDomain={user.shop_domain}
                />
              </form>
            </div>
          ) : route.mode === 'edit' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button
                    type="button"
                    className="back-icon-btn"
                    title="Back to Stores"
                    aria-label="Back to Stores"
                    onClick={() => navigate({ module: 'stores', mode: 'list' })}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="page-title-block">
                    <h1>{editingStore ? editingStore.name : `Store #${route.id}`}</h1>
                  </div>
                  {editingStore && (
                    <span className={`badge ${editStoreForm.is_active ? 'badge-success' : 'badge-danger'}`}>
                      {editStoreForm.is_active ? 'Active' : 'Inactive'}
                    </span>
                  )}
                </div>
                {editingStore && (
                  <div className="controls">
                    <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'stores', mode: 'list' })}>
                      Discard
                    </button>
                    <button type="submit" form="store-edit-form" className="btn btn-primary" disabled={storeSaving}>
                      {storeSaving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                )}
              </div>

              {storeMsg && <AlertBanner tone={storeMsg.tone} text={storeMsg.text} onDismiss={() => setStoreMsg(null)} />}

              {storeEditLoading ? (
                <div className="panel"><p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Loading store details...</p></div>
              ) : !editingStore ? (
                <div className="panel"><p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Store not found.</p></div>
              ) : (
                <form id="store-edit-form" onSubmit={handleUpdateStore}>
                  <StoreFormFields
                    form={editStoreForm}
                    setForm={setEditStoreForm}
                    shops={shops}
                    userShopDomain={user.shop_domain}
                    allowUnassignedShop
                  />
                </form>
              )}
            </div>
          ) : (
            <>
              <div className="topbar">
                <div className="page-title-block">
                  <div className="page-title-row">
                    <h1>Stores & Locations</h1>
                    <span className="count-pill">{storesList.length}</span>
                  </div>
                  <p className="page-subtitle">Manage retail stores, Wondersoft Store IDs, addresses, coordinates, and Shiprocket pickup points.</p>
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
                        placeholder="Search store name, Wondersoft ID, city, email..."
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
                      Use the <strong>Create Store</strong> button above to add your store with Wondersoft Store ID, address, and map coordinates.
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
                            <th>Code</th>
                            <th>Contact</th>
                            <th>City / State & Map</th>
                            <th>Shiprocket Pickup</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStores.map((st) => {
                            const mapUrl = resolveStoreMapUrl(st);
                            const locality = formatStoreLocality(st);
                            return (
                              <tr key={st.id}>
                                <td>
                                  <strong>{st.name}</strong>
                                  {st.shop_domain && (
                                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{st.shop_domain}</div>
                                  )}
                                </td>
                                <td>{st.wondersoft_store_id ? <span className="code-chip">{st.wondersoft_store_id}</span> : '—'}</td>
                                <td>{st.code ? <span className="code-chip">{st.code}</span> : '—'}</td>
                                <td>
                                  <div>{st.email || '—'}</div>
                                  {st.phone && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{st.phone}</div>}
                                </td>
                                <td>
                                  <div>{locality || '—'}</div>
                                  {mapUrl && (
                                    <a className="inline-link" style={{ fontSize: 12, marginTop: 2 }} href={mapUrl} target="_blank" rel="noreferrer">
                                      <MapPin size={12} /> View Map
                                    </a>
                                  )}
                                </td>
                                <td>{st.shiprocket_pickup_location || '—'}</td>
                                <td>
                                  <span className={`badge ${st.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                                    {st.is_active !== false ? 'Active' : 'Inactive'}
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
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="mobile-cards">
                      {filteredStores.map((st) => {
                        const mapUrl = resolveStoreMapUrl(st);
                        const locality = formatStoreLocality(st);
                        return (
                          <div key={st.id} className="mobile-card">
                            <div className="mobile-card-head">
                              <div>
                                <div className="mobile-card-title">{st.name}</div>
                                {(st.email || st.phone) && (
                                  <div className="mobile-card-sub">{[st.email, st.phone].filter(Boolean).join(' • ')}</div>
                                )}
                              </div>
                              <span className={`badge ${st.is_active !== false ? 'badge-success' : 'badge-danger'}`}>
                                {st.is_active !== false ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <div className="mobile-kv-grid">
                              <div>
                                <div className="mobile-kv-label">Wondersoft Store ID</div>
                                <div className="mobile-kv-val">{st.wondersoft_store_id || '—'}</div>
                              </div>
                              <div>
                                <div className="mobile-kv-label">Code</div>
                                <div className="mobile-kv-val">{st.code || '—'}</div>
                              </div>
                              <div>
                                <div className="mobile-kv-label">Address</div>
                                <div className="mobile-kv-val">{st.address || locality || '—'}</div>
                              </div>
                              <div>
                                <div className="mobile-kv-label">Shiprocket Pickup</div>
                                <div className="mobile-kv-val">{st.shiprocket_pickup_location || '—'}</div>
                              </div>
                              {mapUrl && (
                                <div>
                                  <div className="mobile-kv-label">Google Maps</div>
                                  <div className="mobile-kv-val">
                                    <a className="inline-link" href={mapUrl} target="_blank" rel="noreferrer">
                                      <MapPin size={12} /> Open Map
                                    </a>
                                  </div>
                                </div>
                              )}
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
                        );
                      })}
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
                  <button
                    type="button"
                    className="back-icon-btn"
                    title="Back to Staff"
                    aria-label="Back to Staff"
                    onClick={() => navigate({ module: 'staff', mode: 'list' })}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="page-title-block">
                    <h1>Add staff member</h1>
                  </div>
                </div>
                <div className="controls">
                  <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                    Discard
                  </button>
                  <button type="submit" form="staff-create-form" className="btn btn-primary" disabled={staffSaving}>
                    {staffSaving ? 'Saving...' : 'Save staff'}
                  </button>
                </div>
              </div>

              {staffMsg && <AlertBanner tone={staffMsg.tone} text={staffMsg.text} onDismiss={() => setStaffMsg(null)} />}

              <form id="staff-create-form" onSubmit={handleCreateStaff}>
                <div className="polaris-two-col">
                  <div className="polaris-col">
                    <div className="panel">
                      <div className="panel-header">
                        <h2>Account details</h2>
                      </div>
                      <div className="form-grid">
                        <div className="form-field">
                          <label>Full name <span className="req-star">*</span></label>
                          <input required placeholder="e.g. Rahul Sharma" value={newName} onChange={(e) => setNewName(e.target.value)} />
                        </div>
                        <div className="form-field">
                          <label>Email <span className="req-star">*</span></label>
                          <input required type="email" placeholder="rahul@company.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                        </div>
                        <div className="form-field full-span">
                          <label>Password <span className="req-star">*</span></label>
                          <input required minLength={6} type="password" placeholder="Minimum 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="polaris-col">
                    <div className="panel">
                      <div className="panel-header">
                        <h2>Permissions & store</h2>
                      </div>
                      <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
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
                            <label>Store scope</label>
                            <select value={newShopDomain} onChange={(e) => setNewShopDomain(e.target.value)}>
                              <option value="">All Stores (Global)</option>
                              {shops.map((s) => (
                                <option key={s.shop_domain} value={s.shop_domain}>{s.shop_domain}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          ) : route.mode === 'edit' ? (
            <div className="form-container">
              <div className="topbar">
                <div className="topbar-title-group">
                  <button
                    type="button"
                    className="back-icon-btn"
                    title="Back to Staff"
                    aria-label="Back to Staff"
                    onClick={() => navigate({ module: 'staff', mode: 'list' })}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="page-title-block">
                    <h1>{editingStaff ? editingStaff.name : `Staff #${route.id}`}</h1>
                  </div>
                  {editingStaff && (
                    <span className={`badge ${editActive ? 'badge-success' : 'badge-danger'}`}>
                      {editActive ? 'Active' : 'Inactive'}
                    </span>
                  )}
                </div>
                {editingStaff && (
                  <div className="controls">
                    <button type="button" className="btn btn-secondary" onClick={() => navigate({ module: 'staff', mode: 'list' })}>
                      Discard
                    </button>
                    <button type="submit" form="staff-edit-form" className="btn btn-primary" disabled={staffSaving}>
                      {staffSaving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                )}
              </div>

              {staffMsg && <AlertBanner tone={staffMsg.tone} text={staffMsg.text} onDismiss={() => setStaffMsg(null)} />}

              {staffEditLoading ? (
                <div className="panel"><p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Loading staff user...</p></div>
              ) : !editingStaff ? (
                <div className="panel"><p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>Staff user not found.</p></div>
              ) : (
                <form id="staff-edit-form" onSubmit={handleUpdateStaff}>
                  <div className="polaris-two-col">
                    <div className="polaris-col">
                      <div className="panel">
                        <div className="panel-header">
                          <h2>Account details</h2>
                        </div>
                        <div className="form-grid">
                          <div className="form-field">
                            <label>Full name <span className="req-star">*</span></label>
                            <input required placeholder="Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
                          </div>
                          <div className="form-field">
                            <label>Email <span className="req-star">*</span></label>
                            <input required type="email" placeholder="Email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                          </div>
                          <div className="form-field full-span">
                            <label>New password</label>
                            <input type="password" minLength={6} placeholder="Leave blank to keep existing" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="polaris-col">
                      <div className="panel">
                        <div className="panel-header">
                          <h2>Permissions & status</h2>
                        </div>
                        <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
                          <div className="form-field">
                            <label>Role</label>
                            <select value={editRole} onChange={(e) => setEditRole(e.target.value as StaffRole)}>
                              <option value="ops_manager">Ops Manager</option>
                              <option value="store_staff">Store Staff</option>
                              <option value="super_admin">Super Admin</option>
                            </select>
                          </div>
                          <div className="form-field">
                            <label>Account status</label>
                            <select value={editActive ? 'active' : 'inactive'} onChange={(e) => setEditActive(e.target.value === 'active')}>
                              <option value="active">Active</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </form>
              )}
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
                <button
                  type="button"
                  className="back-icon-btn"
                  title="Back to Orders"
                  aria-label="Back to Orders"
                  onClick={() => navigate({ module: 'orders', mode: 'list' })}
                >
                  <ArrowLeft size={18} />
                </button>
                <div className="page-title-block">
                  <h1>Order {orderDetail ? String(orderDetail.order.name) : `#${route.id}`}</h1>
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
        </div>
      </main>
    </div>
  );
}
