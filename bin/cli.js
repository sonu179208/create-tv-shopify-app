#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execSync, spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
const __cliDir = path.dirname(fileURLToPath(import.meta.url));
const sdkTemplatesDir = path.resolve(__cliDir, '../templates');
function parseArgs(argv) {
    const args = argv.slice(2);
    const flags = {};
    const positional = [];
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a.startsWith('--')) {
            const key = a.slice(2);
            const next = args[i + 1];
            if (!next || next.startsWith('--')) {
                flags[key] = true;
            }
            else {
                flags[key] = next;
                i++;
            }
        }
        else {
            positional.push(a);
        }
    }
    return {
        command: positional[0] || 'help',
        target: positional[1],
        flags,
    };
}
function printHelp() {
    console.log(`
TechVantra Base Shopify App CLI (@sonu179208/shopify-base)

Usage:
  tv-shopify-base create <app-name> [options]
  tv-shopify-base init <app-name> [options]

Options:
  --domain <url>        App public HTTPS URL (default: https://<app-name>.shopifydev.me)
  --portal <url>        External staff portal URL (default: <domain>/portal)
  --port <number>       Server port (default: 3010)
  --no-wondersoft       Disable Wondersoft connector
  --no-shiprocket       Disable Shiprocket connector
  --no-install          Skip npm install after scaffolding
  --link-shopify        Run "shopify app config link" after scaffolding
  --yes, -y             Accept defaults without interactive prompts
`);
}
function buildEmbeddedAppTsx(appTitle, hasWondersoft, hasShiprocket) {
    return `import React, { useCallback, useEffect, useState } from 'react';

type AppPage = 'setup' | 'connectors' | 'webhooks' | 'sync' | 'staff';
type StaffRole = 'super_admin' | 'ops_manager' | 'store_staff';

function pageFromPath(pathname: string): AppPage {
  if (pathname.startsWith('/staff')) return 'staff';
  if (pathname.startsWith('/connectors')) return 'connectors';
  if (pathname.startsWith('/webhooks')) return 'webhooks';
  if (pathname.startsWith('/sync')) return 'sync';
  return 'setup';
}

function pathForPage(page: AppPage): string {
  return page === 'setup' ? '/' : \`/\${page}\`;
}

interface ConnectorView {
  connectorType: 'wondersoft' | 'shiprocket';
  enabled: boolean;
  configured: boolean;
  fields: Record<string, string>;
  hasPassword: boolean;
  hasApiKey: boolean;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
}

interface StaffUser {
  id: number;
  name: string;
  email: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
}

interface SyncJob {
  id: number;
  resource_type: string;
  preset: string;
  status: string;
  processed_count: number;
  created_count: number;
  updated_count: number;
  error_count: number;
  error_message?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
  created_at: string;
}

interface WebhookEvent {
  id: number;
  topic: string;
  status: string;
  received_at: string;
}

interface StatusPayload {
  shop: {
    shop_domain: string;
    scopes: string;
    is_active: boolean;
    onboarding_step?: number;
    onboarding_completed?: boolean;
    onboarding_steps?: Record<string, boolean>;
  } | null;
  counts: { orders: number; products: number; customers: number; staff: number };
  connectors: ConnectorView[];
  webhookSettings: { orders: boolean; products: boolean; customers: boolean };
  syncJobs: SyncJob[];
  recentWebhooks: WebhookEvent[];
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const host = params.get('host');
  const shopParam = params.get('shop') || '';
  const isEmbedded = Boolean(host && window.shopify);

  const [page, setPage] = useState<AppPage>(() => pageFromPath(window.location.pathname));
  const [setupStep, setSetupStep] = useState<number>(1);
  const [installShop, setInstallShop] = useState(shopParam);
  const [statusData, setStatusData] = useState<StatusPayload | null>(null);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [banner, setBanner] = useState<{ tone: 'success' | 'critical' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Sync controls
  const [syncResource, setSyncResource] = useState<'all' | 'orders' | 'products' | 'customers'>('all');
  const [syncPreset, setSyncPreset] = useState<'full' | 'today' | 'last_7_days' | 'last_30_days' | 'last_60_days' | 'last_90_days' | 'date_range'>('full');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Wondersoft form
  const [wsUrl, setWsUrl] = useState('');
  const [wsUser, setWsUser] = useState('');
  const [wsPass, setWsPass] = useState('');
  const [wsEnabled, setWsEnabled] = useState(true);

  // Shiprocket form
  const [srUrl, setSrUrl] = useState('https://apiv2.shiprocket.in');
  const [srEmail, setSrEmail] = useState('');
  const [srPass, setSrPass] = useState('');
  const [srKey, setSrKey] = useState('');
  const [srPickup, setSrPickup] = useState('');
  const [srEnabled, setSrEnabled] = useState(true);

  // Staff Create form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('ops_manager');

  // Staff Edit / Delete states
  const [editingStaffId, setEditingStaffId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('ops_manager');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const navigateTo = useCallback((nextPage: AppPage) => {
    setPage(nextPage);
    const nextPath = pathForPage(nextPage);
    if (window.location.pathname !== nextPath) {
      const nextUrl = \`\${nextPath}\${window.location.search}\`;
      window.history.pushState({}, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const fetchEmbedded = useCallback(async (url: string, init?: RequestInit) => {
    const token = await window.shopify?.idToken();
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: \`Bearer \${token}\` } : {}),
        ...(init?.headers || {}),
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || json.message || \`HTTP \${res.status}\`);
    return json;
  }, []);

  const loadAll = useCallback(async () => {
    if (!isEmbedded) return;
    const [status, staffRes] = await Promise.all([
      fetchEmbedded('/api/shopify/status') as Promise<StatusPayload>,
      fetchEmbedded('/api/shopify/staff') as Promise<{ staff: StaffUser[] }>,
    ]);
    setStatusData(status);
    setStaffList(staffRes.staff || []);
    if (status.shop?.onboarding_step) {
      setSetupStep(status.shop.onboarding_step);
    }

    const ws = status.connectors.find((c) => c.connectorType === 'wondersoft');
    if (ws) {
      setWsUrl((v) => v || ws.fields.apiUrl || '');
      setWsUser((v) => v || ws.fields.username || '');
      setWsEnabled(ws.enabled);
    }
    const sr = status.connectors.find((c) => c.connectorType === 'shiprocket');
    if (sr) {
      setSrUrl((v) => v || sr.fields.apiUrl || 'https://apiv2.shiprocket.in');
      setSrEmail((v) => v || sr.fields.email || '');
      setSrPickup((v) => v || sr.fields.pickupLocation || '');
      setSrEnabled(sr.enabled);
    }
  }, [fetchEmbedded, isEmbedded]);

  useEffect(() => {
    if (isEmbedded) {
      loadAll().catch((e) => setBanner({ tone: 'critical', text: e.message }));
    }
  }, [isEmbedded, loadAll]);

  const hasActiveSyncJob = Boolean(
    statusData?.syncJobs?.some((j) => j.status === 'queued' || j.status === 'running'),
  );

  useEffect(() => {
    if (!isEmbedded || !hasActiveSyncJob) return;
    const timer = window.setInterval(() => {
      loadAll().catch(() => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isEmbedded, hasActiveSyncJob, loadAll]);

  async function updateOnboarding(payload: {
    currentStep?: number;
    completedStep?: 'connectors' | 'webhooks' | 'sync' | 'staff';
    completed?: boolean;
    reset?: boolean;
  }) {
    setBusy(true);
    setBanner(null);
    try {
      await fetchEmbedded('/api/shopify/onboarding', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (payload.currentStep) setSetupStep(payload.currentStep);
      if (payload.reset) setSetupStep(1);
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function saveConnector(type: 'wondersoft' | 'shiprocket') {
    setBusy(true);
    setBanner(null);
    try {
      const payload =
        type === 'wondersoft'
          ? { apiUrl: wsUrl, username: wsUser, password: wsPass, enabled: wsEnabled }
          : { apiUrl: srUrl, email: srEmail, password: srPass, apiKey: srKey, pickupLocation: srPickup, enabled: srEnabled };
      await fetchEmbedded(\`/api/shopify/connectors/\${type}\`, { method: 'PUT', body: JSON.stringify(payload) });
      setBanner({ tone: 'success', text: \`\${type} credentials saved.\` });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function testConnector(type: 'wondersoft' | 'shiprocket') {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetchEmbedded(\`/api/shopify/connectors/\${type}/test\`, { method: 'POST', body: '{}' });
      setBanner({ tone: res.ok ? 'success' : 'critical', text: res.message });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function triggerSync() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetchEmbedded('/api/shopify/sync/old-data', {
        method: 'POST',
        body: JSON.stringify({
          resourceType: syncResource,
          preset: syncPreset,
          startDate: syncPreset === 'date_range' ? startDate : null,
          endDate: syncPreset === 'date_range' ? endDate : null,
        }),
      });
      setBanner({ tone: 'success', text: \`Sync queued (Job #\${res.syncJobId})\` });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleWebhook(group: 'orders' | 'products' | 'customers', enabled: boolean) {
    setBusy(true);
    setBanner(null);
    try {
      await fetchEmbedded(\`/api/shopify/webhooks/settings/\${group}\`, {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      });
      setBanner({ tone: 'success', text: \`\${group} webhooks \${enabled ? 'enabled' : 'disabled'}.\` });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function createStaffUser() {
    setBusy(true);
    setBanner(null);
    try {
      await fetchEmbedded('/api/shopify/staff', {
        method: 'POST',
        body: JSON.stringify({ name: staffName, email: staffEmail, password: staffPassword, role: staffRole }),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setBanner({ tone: 'success', text: 'Staff user created in database. They can now log in at the Staff Portal.' });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  function startEditStaff(user: StaffUser) {
    setEditingStaffId(user.id);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditActive(user.is_active);
    setEditPassword('');
    setConfirmDeleteId(null);
  }

  async function saveEditStaff() {
    if (!editingStaffId) return;
    setBusy(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        name: editName,
        email: editEmail,
        role: editRole,
        is_active: editActive,
      };
      if (editPassword.trim()) payload.password = editPassword.trim();
      await fetchEmbedded(\`/api/shopify/staff/\${editingStaffId}\`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingStaffId(null);
      setEditPassword('');
      setBanner({ tone: 'success', text: 'Staff user updated successfully.' });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleStaffActive(user: StaffUser) {
    setBusy(true);
    setBanner(null);
    try {
      await fetchEmbedded(\`/api/shopify/staff/\${user.id}\`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function deleteStaffUser(id: number) {
    setBusy(true);
    setBanner(null);
    try {
      await fetchEmbedded(\`/api/shopify/staff/\${id}\`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (editingStaffId === id) setEditingStaffId(null);
      setBanner({ tone: 'success', text: 'Staff user deleted.' });
      await loadAll();
    } catch (e) {
      setBanner({ tone: 'critical', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  function renderConnectorSections() {
    return (
      <>
        ${hasWondersoft
        ? `<s-section heading="Wondersoft ERP Connector">
          <s-stack direction="block" gap="base">
            <s-switch label="Enable Wondersoft" name="wsEnabled" checked={wsEnabled} onChange={(e: Event) => setWsEnabled((e.target as HTMLInputElement).checked)} />
            <s-text-field label="API URL" name="wsUrl" value={wsUrl} placeholder="https://store.eshopaid.com/RestserviceAPI/eshopaidservice.svc" onInput={(e: Event) => setWsUrl((e.target as HTMLInputElement).value)} />
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-text-field label="Username" name="wsUser" value={wsUser} onInput={(e: Event) => setWsUser((e.target as HTMLInputElement).value)} />
              <s-password-field label="Password" name="wsPass" value={wsPass} placeholder="Enter password to update" onInput={(e: Event) => setWsPass((e.target as HTMLInputElement).value)} />
            </s-grid>
            <s-stack direction="inline" gap="base">
              <s-button variant="primary" disabled={busy} onClick={() => saveConnector('wondersoft')}>Save Wondersoft</s-button>
              <s-button variant="secondary" disabled={busy} onClick={() => testConnector('wondersoft')}>Test Connection</s-button>
            </s-stack>
          </s-stack>
        </s-section>`
        : ''}
        ${hasShiprocket
        ? `<s-section heading="Shiprocket Connector">
          <s-stack direction="block" gap="base">
            <s-switch label="Enable Shiprocket" name="srEnabled" checked={srEnabled} onChange={(e: Event) => setSrEnabled((e.target as HTMLInputElement).checked)} />
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-text-field label="API URL" name="srUrl" value={srUrl} onInput={(e: Event) => setSrUrl((e.target as HTMLInputElement).value)} />
              <s-text-field label="Default Pickup Location" name="srPickup" value={srPickup} onInput={(e: Event) => setSrPickup((e.target as HTMLInputElement).value)} />
              <s-email-field label="API Email / Username" name="srEmail" value={srEmail} onInput={(e: Event) => setSrEmail((e.target as HTMLInputElement).value)} />
              <s-password-field label="API Password" name="srPass" value={srPass} placeholder="Enter password to update" onInput={(e: Event) => setSrPass((e.target as HTMLInputElement).value)} />
              <s-password-field label="API Key (Optional)" name="srKey" value={srKey} onInput={(e: Event) => setSrKey((e.target as HTMLInputElement).value)} />
            </s-grid>
            <s-stack direction="inline" gap="base">
              <s-button variant="primary" disabled={busy} onClick={() => saveConnector('shiprocket')}>Save Shiprocket</s-button>
              <s-button variant="secondary" disabled={busy} onClick={() => testConnector('shiprocket')}>Test Connection</s-button>
            </s-stack>
          </s-stack>
        </s-section>`
        : ''}
      </>
    );
  }

  function renderWebhookSection() {
    return (
      <s-section heading="Enable / Disable Shopify Webhooks">
        <s-stack direction="block" gap="base">
          <s-switch label="Orders Webhooks (orders/create, updated, cancelled, paid, fulfilled)" name="whOrders" checked={statusData?.webhookSettings.orders ?? true} onChange={(e: Event) => toggleWebhook('orders', (e.target as HTMLInputElement).checked)} />
          <s-switch label="Products Webhooks (products/create, update, delete)" name="whProducts" checked={statusData?.webhookSettings.products ?? true} onChange={(e: Event) => toggleWebhook('products', (e.target as HTMLInputElement).checked)} />
          <s-switch label="Customers Webhooks (customers/create, update, delete)" name="whCustomers" checked={statusData?.webhookSettings.customers ?? true} onChange={(e: Event) => toggleWebhook('customers', (e.target as HTMLInputElement).checked)} />
        </s-stack>
      </s-section>
    );
  }

  function renderSyncSection() {
    const jobs = statusData?.syncJobs || [];
    const latestFailed = jobs[0]?.status === 'failed' ? jobs[0] : null;
    return (
      <>
        <s-section heading="First-Time & Historical Sync">
          <s-stack direction="block" gap="base">
            <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
              <s-box padding="base" background="subdued" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Orders</s-text>
                  <s-heading>{String(statusData?.counts.orders ?? 0)}</s-heading>
                </s-stack>
              </s-box>
              <s-box padding="base" background="subdued" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Products</s-text>
                  <s-heading>{String(statusData?.counts.products ?? 0)}</s-heading>
                </s-stack>
              </s-box>
              <s-box padding="base" background="subdued" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Customers</s-text>
                  <s-heading>{String(statusData?.counts.customers ?? 0)}</s-heading>
                </s-stack>
              </s-box>
            </s-grid>

            <s-grid gridTemplateColumns="1fr 1fr auto auto" gap="base" alignItems="end">
              <s-select label="Resource" name="syncResource" value={syncResource} onChange={(e: Event) => setSyncResource((e.target as HTMLSelectElement).value as typeof syncResource)}>
                <s-option value="all">All (Products, Customers, Orders)</s-option>
                <s-option value="orders">Orders</s-option>
                <s-option value="products">Products</s-option>
                <s-option value="customers">Customers</s-option>
              </s-select>
              <s-select label="Sync Range" name="syncPreset" value={syncPreset} onChange={(e: Event) => setSyncPreset((e.target as HTMLSelectElement).value as typeof syncPreset)}>
                <s-option value="full">Full Sync (All History)</s-option>
                <s-option value="today">Today</s-option>
                <s-option value="last_7_days">Last 7 Days</s-option>
                <s-option value="last_30_days">Last 30 Days</s-option>
                <s-option value="last_60_days">Last 60 Days</s-option>
                <s-option value="last_90_days">Last 90 Days</s-option>
                <s-option value="date_range">Custom Date Range</s-option>
              </s-select>
              <s-button variant="primary" disabled={busy} onClick={triggerSync}>Start Sync</s-button>
              <s-button variant="secondary" disabled={busy} onClick={() => loadAll()}>Refresh Status</s-button>
            </s-grid>

            {syncPreset === 'date_range' && (
              <s-grid gridTemplateColumns="1fr 1fr" gap="base">
                <s-date-field label="Start Date" name="startDate" value={startDate} onChange={(e: Event) => setStartDate((e.target as HTMLInputElement).value)} />
                <s-date-field label="End Date" name="endDate" value={endDate} onChange={(e: Event) => setEndDate((e.target as HTMLInputElement).value)} />
              </s-grid>
            )}
          </s-stack>
        </s-section>

        <s-section heading="Sync Status & Recent Jobs">
          <s-stack direction="block" gap="base">
            {latestFailed?.error_message && (
              <s-banner heading={\`Latest Sync Job #\${latestFailed.id} Failed\`} tone="critical">
                {latestFailed.error_message}
              </s-banner>
            )}

            {jobs.length === 0 ? (
              <s-text color="subdued">No sync jobs started yet. Click Start Sync above to pull existing data from Shopify.</s-text>
            ) : (
              <s-table variant="auto">
                <s-table-header-row>
                  <s-table-header listSlot="primary">Job</s-table-header>
                  <s-table-header>Resource</s-table-header>
                  <s-table-header>Range</s-table-header>
                  <s-table-header>Status</s-table-header>
                  <s-table-header>Processed</s-table-header>
                  <s-table-header>Created / Updated</s-table-header>
                  <s-table-header>Details</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {jobs.map((j) => {
                    const tone =
                      j.status === 'completed'
                        ? 'success'
                        : j.status === 'failed'
                          ? 'critical'
                          : j.status === 'running'
                            ? 'info'
                            : 'neutral';
                    return (
                      <s-table-row key={j.id}>
                        <s-table-cell>#{j.id}</s-table-cell>
                        <s-table-cell>{j.resource_type}</s-table-cell>
                        <s-table-cell>{j.preset || 'full'}</s-table-cell>
                        <s-table-cell>
                          <s-badge tone={tone}>{j.status}</s-badge>
                        </s-table-cell>
                        <s-table-cell>{String(j.processed_count)}</s-table-cell>
                        <s-table-cell>{String(j.created_count)} / {String(j.updated_count)}</s-table-cell>
                        <s-table-cell>
                          {j.error_message
                            ? j.error_message.slice(0, 120)
                            : j.finished_at
                              ? \`Finished \${new Date(j.finished_at).toLocaleString()}\`
                              : j.started_at
                                ? 'Running...'
                                : 'Queued'}
                        </s-table-cell>
                      </s-table-row>
                    );
                  })}
                </s-table-body>
              </s-table>
            )}
          </s-stack>
        </s-section>
      </>
    );
  }

  function renderStaffSection() {
    return (
      <s-section heading="Staff Management (Create, Update & Delete)">
        <s-stack direction="block" gap="base">
          <s-box padding="base" background="subdued" border="base" borderRadius="base">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-text type="strong">External Staff Login URL:</s-text>
              <s-link href={\`\${window.location.origin}/portal\`} target="_blank">
                {\`\${window.location.origin}/portal\`}
              </s-link>
            </s-stack>
          </s-box>

          <s-box padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="base">
              <s-heading>Create New Staff User</s-heading>
              <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr auto" gap="base" alignItems="end">
                <s-text-field label="Name" name="staffName" value={staffName} onInput={(e: Event) => setStaffName((e.target as HTMLInputElement).value)} />
                <s-email-field label="Email" name="staffEmail" value={staffEmail} onInput={(e: Event) => setStaffEmail((e.target as HTMLInputElement).value)} />
                <s-password-field label="Password" name="staffPassword" value={staffPassword} onInput={(e: Event) => setStaffPassword((e.target as HTMLInputElement).value)} />
                <s-select label="Role" name="staffRole" value={staffRole} onChange={(e: Event) => setStaffRole((e.target as HTMLSelectElement).value as StaffRole)}>
                  <s-option value="ops_manager">Ops Manager</s-option>
                  <s-option value="store_staff">Store Staff</s-option>
                  <s-option value="super_admin">Super Admin</s-option>
                </s-select>
                <s-button variant="primary" disabled={busy} onClick={createStaffUser}>Create Staff</s-button>
              </s-grid>
            </s-stack>
          </s-box>

          {editingStaffId !== null && (
            <s-box padding="base" background="subdued" border="base" borderRadius="base">
              <s-stack direction="block" gap="base">
                <s-heading>Update Staff User (#{editingStaffId})</s-heading>
                <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr" gap="base" alignItems="end">
                  <s-text-field label="Name" name="editName" value={editName} onInput={(e: Event) => setEditName((e.target as HTMLInputElement).value)} />
                  <s-email-field label="Email" name="editEmail" value={editEmail} onInput={(e: Event) => setEditEmail((e.target as HTMLInputElement).value)} />
                  <s-select label="Role" name="editRole" value={editRole} onChange={(e: Event) => setEditRole((e.target as HTMLSelectElement).value as StaffRole)}>
                    <s-option value="ops_manager">Ops Manager</s-option>
                    <s-option value="store_staff">Store Staff</s-option>
                    <s-option value="super_admin">Super Admin</s-option>
                  </s-select>
                  <s-password-field label="New Password (Optional)" name="editPassword" value={editPassword} placeholder="Leave blank to keep" onInput={(e: Event) => setEditPassword((e.target as HTMLInputElement).value)} />
                </s-grid>
                <s-stack direction="inline" gap="base" alignItems="center">
                  <s-switch label="Account Active" name="editActive" checked={editActive} onChange={(e: Event) => setEditActive((e.target as HTMLInputElement).checked)} />
                  <s-button variant="primary" disabled={busy} onClick={saveEditStaff}>Save Changes</s-button>
                  <s-button variant="secondary" disabled={busy} onClick={() => setEditingStaffId(null)}>Cancel</s-button>
                </s-stack>
              </s-stack>
            </s-box>
          )}

          <s-table variant="auto">
            <s-table-header-row>
              <s-table-header listSlot="primary">Name</s-table-header>
              <s-table-header>Email</s-table-header>
              <s-table-header>Role</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Actions</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {staffList.map((u) => (
                <s-table-row key={u.id}>
                  <s-table-cell>{u.name}</s-table-cell>
                  <s-table-cell>{u.email}</s-table-cell>
                  <s-table-cell>{u.role}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={u.is_active ? 'success' : 'critical'}>{u.is_active ? 'Active' : 'Disabled'}</s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small">
                      <s-button variant="secondary" disabled={busy} onClick={() => startEditStaff(u)}>Edit</s-button>
                      <s-button variant="secondary" disabled={busy} onClick={() => toggleStaffActive(u)}>{u.is_active ? 'Disable' : 'Enable'}</s-button>
                      {confirmDeleteId === u.id ? (
                        <>
                          <s-button variant="primary" tone="critical" disabled={busy} onClick={() => deleteStaffUser(u.id)}>Confirm Delete</s-button>
                          <s-button variant="secondary" disabled={busy} onClick={() => setConfirmDeleteId(null)}>Cancel</s-button>
                        </>
                      ) : (
                        <s-button variant="secondary" tone="critical" disabled={busy} onClick={() => setConfirmDeleteId(u.id)}>Delete</s-button>
                      )}
                    </s-stack>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-stack>
      </s-section>
    );
  }

  function renderOnboardingWizard() {
    const stepsCompleted = statusData?.shop?.onboarding_steps || {};
    const stepDefs: Array<{ num: number; key: 'connectors' | 'webhooks' | 'sync' | 'staff'; title: string; desc: string }> = [
      { num: 1, key: 'connectors', title: '1. Connect Integrations', desc: 'Configure Wondersoft / Shiprocket credentials' },
      { num: 2, key: 'webhooks', title: '2. Configure Webhooks', desc: 'Enable Orders, Products & Customers webhooks' },
      { num: 3, key: 'sync', title: '3. Initial Data Sync', desc: 'Sync existing Shopify orders, products & customers' },
      { num: 4, key: 'staff', title: '4. Create Staff Access', desc: 'Create staff logins for external Orders Portal' },
    ];
    const completedCount = stepDefs.filter((s) => Boolean(stepsCompleted[s.key])).length;
    const allDone = Boolean(statusData?.shop?.onboarding_completed);
    const maxUnlockedStep = !stepsCompleted.connectors
      ? 1
      : !stepsCompleted.webhooks
        ? 2
        : !stepsCompleted.sync
          ? 3
          : 4;
    const activeStep = Math.min(Math.max(setupStep, 1), maxUnlockedStep);

    if (allDone) {
      return (
        <>
          <s-banner heading="App Setup Complete" tone="success">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-text>All onboarding steps are completed. Use the sidebar or tabs above to manage Connections, Webhooks, Sync, or Staff Users.</s-text>
              <s-button variant="secondary" disabled={busy} onClick={() => updateOnboarding({ reset: true })}>
                Re-open Setup Steps
              </s-button>
            </s-stack>
          </s-banner>
          <s-section heading="Store Overview">
            <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr" gap="base">
              <s-box padding="base" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Orders</s-text>
                  <s-heading>{String(statusData?.counts.orders ?? 0)}</s-heading>
                </s-stack>
              </s-box>
              <s-box padding="base" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Products</s-text>
                  <s-heading>{String(statusData?.counts.products ?? 0)}</s-heading>
                </s-stack>
              </s-box>
              <s-box padding="base" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Synced Customers</s-text>
                  <s-heading>{String(statusData?.counts.customers ?? 0)}</s-heading>
                </s-stack>
              </s-box>
              <s-box padding="base" border="base" borderRadius="base">
                <s-stack direction="block" gap="small">
                  <s-text color="subdued">Active Staff</s-text>
                  <s-heading>{String(statusData?.counts.staff ?? 0)}</s-heading>
                </s-stack>
              </s-box>
            </s-grid>
          </s-section>
        </>
      );
    }

    return (
      <>
        <s-section heading={\`Setup Guide — Complete Steps One by One (\${completedCount}/4 Completed)\`}>
          <s-stack direction="block" gap="base">
            <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr" gap="base">
              {stepDefs.map((s) => {
                const isDone = Boolean(stepsCompleted[s.key]);
                const isUnlocked = s.num <= maxUnlockedStep;
                const isCurrent = activeStep === s.num;
                return (
                  <s-box key={s.key} padding="base" background={isCurrent ? 'subdued' : 'base'} border="base" borderRadius="base">
                    <s-stack direction="block" gap="small">
                      <s-stack direction="inline" gap="small" alignItems="center">
                        <s-badge tone={isDone ? 'success' : isCurrent ? 'info' : 'neutral'}>
                          {isDone ? 'Completed' : isCurrent ? 'Current' : isUnlocked ? 'Unlocked' : 'Locked'}
                        </s-badge>
                      </s-stack>
                      <s-text type="strong">{s.title}</s-text>
                      <s-text color="subdued">{s.desc}</s-text>
                      {isUnlocked ? (
                        <s-button
                          variant={isCurrent ? 'primary' : 'secondary'}
                          onClick={() => updateOnboarding({ currentStep: s.num })}
                        >
                          {isCurrent ? \`Step \${s.num} Active\` : \`Open Step \${s.num}\`}
                        </s-button>
                      ) : (
                        <s-button variant="secondary" disabled>
                          Complete Step {s.num - 1} First
                        </s-button>
                      )}
                    </s-stack>
                  </s-box>
                );
              })}
            </s-grid>
          </s-stack>
        </s-section>

        {activeStep === 1 && (
          <>
            {renderConnectorSections()}
            <s-section>
              <s-stack direction="inline" gap="base">
                <s-button variant="primary" disabled={busy} onClick={() => updateOnboarding({ completedStep: 'connectors', currentStep: 2 })}>
                  Complete Step 1 & Continue to Step 2
                </s-button>
              </s-stack>
            </s-section>
          </>
        )}

        {activeStep === 2 && (
          <>
            {renderWebhookSection()}
            <s-section>
              <s-stack direction="inline" gap="base">
                <s-button variant="secondary" disabled={busy} onClick={() => updateOnboarding({ currentStep: 1 })}>Back to Step 1</s-button>
                <s-button variant="primary" disabled={busy} onClick={() => updateOnboarding({ completedStep: 'webhooks', currentStep: 3 })}>
                  Complete Step 2 & Continue to Step 3
                </s-button>
              </s-stack>
            </s-section>
          </>
        )}

        {activeStep === 3 && (
          <>
            {renderSyncSection()}
            <s-section>
              <s-stack direction="inline" gap="base">
                <s-button variant="secondary" disabled={busy} onClick={() => updateOnboarding({ currentStep: 2 })}>Back to Step 2</s-button>
                <s-button variant="primary" disabled={busy} onClick={() => updateOnboarding({ completedStep: 'sync', currentStep: 4 })}>
                  Complete Step 3 & Continue to Step 4
                </s-button>
              </s-stack>
            </s-section>
          </>
        )}

        {activeStep === 4 && (
          <>
            {renderStaffSection()}
            <s-section>
              <s-stack direction="inline" gap="base">
                <s-button variant="secondary" disabled={busy} onClick={() => updateOnboarding({ currentStep: 3 })}>Back to Step 3</s-button>
                <s-button variant="primary" disabled={busy} onClick={() => updateOnboarding({ completedStep: 'staff', currentStep: 4, completed: true })}>
                  Finish Setup
                </s-button>
              </s-stack>
            </s-section>
          </>
        )}
      </>
    );
  }

  if (!isEmbedded) {
    return (
      <s-page heading="${appTitle}">
        <s-section heading="Install on a Shopify Store">
          <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="end">
            <s-text-field
              label="Shopify Store Domain"
              name="shop"
              placeholder="your-store.myshopify.com"
              value={installShop}
              onInput={(e: Event) => setInstallShop((e.target as HTMLInputElement).value)}
            />
            <s-button
              variant="primary"
              onClick={() => {
                if (!installShop.trim()) return;
                window.location.href = \`/auth/install?shop=\${encodeURIComponent(installShop.trim())}\`;
              }}
            >
              Install App
            </s-button>
          </s-grid>
        </s-section>
      </s-page>
    );
  }

  const onboardingComplete = Boolean(statusData?.shop?.onboarding_completed);

  return (
    <s-page heading="${appTitle}">
      <ui-nav-menu>
        <a href="/" rel="home" onClick={(e) => { e.preventDefault(); navigateTo('setup'); }}>Setup Guide</a>
        {onboardingComplete && (
          <>
            <a href="/connectors" onClick={(e) => { e.preventDefault(); navigateTo('connectors'); }}>Connections</a>
            <a href="/webhooks" onClick={(e) => { e.preventDefault(); navigateTo('webhooks'); }}>Webhooks</a>
            <a href="/sync" onClick={(e) => { e.preventDefault(); navigateTo('sync'); }}>Data Sync</a>
            <a href="/staff" onClick={(e) => { e.preventDefault(); navigateTo('staff'); }}>Staff Users</a>
          </>
        )}
      </ui-nav-menu>

      {banner && (
        <s-banner heading={banner.tone === 'critical' ? 'Error' : 'Notice'} tone={banner.tone} dismissible>
          {banner.text}
        </s-banner>
      )}

      {statusData && !statusData.shop && shopParam && (
        <s-banner heading="Store Authorization Required" tone="warning">
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-text>Complete OAuth once to store offline access token and register webhooks for {shopParam}.</s-text>
            <s-button
              variant="primary"
              onClick={() => window.open(\`/auth/install?shop=\${encodeURIComponent(shopParam)}\`, '_top')}
            >
              Authorize Store
            </s-button>
          </s-stack>
        </s-banner>
      )}

      {onboardingComplete && (
        <s-section>
          <s-stack direction="inline" gap="base">
            <s-button variant={page === 'setup' ? 'primary' : 'secondary'} onClick={() => navigateTo('setup')}>Overview</s-button>
            <s-button variant={page === 'connectors' ? 'primary' : 'secondary'} onClick={() => navigateTo('connectors')}>Connections</s-button>
            <s-button variant={page === 'webhooks' ? 'primary' : 'secondary'} onClick={() => navigateTo('webhooks')}>Webhooks</s-button>
            <s-button variant={page === 'sync' ? 'primary' : 'secondary'} onClick={() => navigateTo('sync')}>Data Sync</s-button>
            <s-button variant={page === 'staff' ? 'primary' : 'secondary'} onClick={() => navigateTo('staff')}>
              Staff Users ({String(statusData?.counts.staff ?? 0)})
            </s-button>
          </s-stack>
        </s-section>
      )}

      {!onboardingComplete ? (
        renderOnboardingWizard()
      ) : (
        <>
          {page === 'setup' && renderOnboardingWizard()}
          {page === 'connectors' && renderConnectorSections()}
          {page === 'webhooks' && renderWebhookSection()}
          {page === 'sync' && renderSyncSection()}
          {page === 'staff' && renderStaffSection()}
        </>
      )}
    </s-page>
  );
}
`;
}
async function scaffoldApp(opts) {
    const targetDir = path.resolve(process.cwd(), opts.appName);
    const exists = await fs.access(targetDir).then(() => true).catch(() => false);
    if (exists) {
        throw new Error(`Directory already exists: ${targetDir}`);
    }
    await fs.mkdir(path.join(targetDir, 'src', 'custom'), { recursive: true });
    await fs.mkdir(path.join(targetDir, 'web', 'src'), { recursive: true });
    const cleanDomain = opts.domain.replace(/\/+$/, '');
    const encKey = crypto.randomBytes(32).toString('hex');
    const jwtSecret = crypto.randomBytes(32).toString('hex');
    await fs.writeFile(path.join(targetDir, 'package.json'), JSON.stringify({
        name: opts.appName,
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts: {
            dev: 'npm run build:web && tsx watch src/server.ts',
            'dev:server': 'tsx watch src/server.ts',
            'dev:web': 'vite',
            'build:server': 'tsc -p tsconfig.server.json',
            'build:web': 'vite build',
            build: 'npm run build:server && npm run build:web',
            start: 'node dist/server/server.js',
        },
        dependencies: {
            '@fastify/static': '^8.1.1',
            '@sonu179208/shopify-base': 'github:sonu179208/tv-shopify-base#main',
            dotenv: '^16.4.7',
            'lucide-react': '^0.475.0',
            react: '^18.3.1',
            'react-dom': '^18.3.1',
        },
        devDependencies: {
            '@shopify/app-bridge-types': '^0.7.5',
            '@shopify/polaris-types': '^2.0.0',
            '@types/node': '^22.13.10',
            '@types/react': '^18.3.18',
            '@types/react-dom': '^18.3.5',
            '@vitejs/plugin-react': '^4.3.4',
            tsx: '^4.19.3',
            typescript: '^5.8.2',
            vite: '^6.2.1',
        },
    }, null, 2) + '\n');
    await fs.writeFile(path.join(targetDir, 'tsconfig.server.json'), JSON.stringify({
        compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            outDir: './dist/server',
            rootDir: './src',
            strict: true,
            esModuleInterop: true,
            skipLibCheck: true,
        },
        include: ['src/**/*'],
    }, null, 2) + '\n');
    await fs.writeFile(path.join(targetDir, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
            target: 'ES2022',
            lib: ['DOM', 'DOM.Iterable', 'ES2022'],
            module: 'ESNext',
            moduleResolution: 'Bundler',
            jsx: 'react-jsx',
            strict: true,
            skipLibCheck: true,
            types: ['@shopify/polaris-types', '@shopify/app-bridge-types'],
        },
        include: ['web/src/**/*'],
    }, null, 2) + '\n');
    await fs.writeFile(path.join(targetDir, 'vite.config.ts'), `import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'web/index.html'),
        portal: path.resolve(__dirname, 'web/portal.html'),
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:${opts.port}',
      '/auth': 'http://127.0.0.1:${opts.port}',
      '/webhooks': 'http://127.0.0.1:${opts.port}',
    },
  },
});
`);
    await fs.writeFile(path.join(targetDir, 'shopify.app.toml'), `name = "${opts.appName}"
client_id = "REPLACE_WITH_SHOPIFY_API_KEY"
application_url = "${cleanDomain}"
embedded = true

[build]
automatically_update_urls_on_dev = true

[access_scopes]
scopes = "read_orders,read_products,read_customers,read_inventory"

[auth]
redirect_urls = [
  "${cleanDomain}/auth/callback"
]

[webhooks]
api_version = "2026-10"

  [[webhooks.subscriptions]]
  compliance_topics = [ "customers/data_request", "customers/redact", "shop/redact" ]
  uri = "${cleanDomain}/webhooks/gdpr/customers-data-request"
`);
    await fs.writeFile(path.join(targetDir, '.env.example'), `APP_NAME="${opts.appName}"
APP_URL="${cleanDomain}"
PORTAL_URL="${opts.portalUrl}"
PORT=${opts.port}
# HOST=127.0.0.1
BIND_HOST=127.0.0.1
DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/${opts.appName.replace(/[^a-zA-Z0-9_]/g, '_')}"
REDIS_URL="redis://127.0.0.1:6379"
# Set SHOPIFY_API_KEY and SHOPIFY_API_SECRET only when NOT using "shopify app dev" (CLI injects them automatically)
# SHOPIFY_API_KEY="REPLACE_WITH_SHOPIFY_API_KEY"
# SHOPIFY_API_SECRET="REPLACE_WITH_SHOPIFY_API_SECRET"
SHOPIFY_SCOPES="read_orders,read_products,read_customers,read_inventory"
SHOPIFY_API_VERSION="2026-10"
ENCRYPTION_KEY="${encKey}"
JWT_SECRET="${jwtSecret}"
`);
    await fs.writeFile(path.join(targetDir, '.gitignore'), 'node_modules/\ndist/\n.env\n*.log\n');
    await fs.writeFile(path.join(targetDir, 'shopify.web.toml'), `name = "${opts.appName}"
roles = ["frontend", "backend"]
webhooks_path = "/webhooks/shopify"

[commands]
dev = "npm run dev"
build = "npm run build"
`);
    await fs.writeFile(path.join(targetDir, 'src', 'custom', 'hooks.ts'), `import type { ShopifyBaseHooks } from '@sonu179208/shopify-base';

export const customHooks: ShopifyBaseHooks = {
  onShopInstalled: async ({ shopDomain }) => {
    console.log(\`[custom] Shop installed: \${shopDomain}\`);
  },
  onOrderCreated: async ({ shopDomain, order }) => {
    console.log(\`[custom] Order created on \${shopDomain}: \${String(order.name || order.id)}\`);
  },
};
`);
    await fs.writeFile(path.join(targetDir, 'src', 'server.ts'), `import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { createShopifyBaseApp } from '@sonu179208/shopify-base';
import { customHooks } from './custom/hooks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function resolveWebDistDir(): Promise<string> {
  const candidates = [
    path.resolve(__dirname, '../web'),
    path.resolve(__dirname, '../dist/web'),
    path.resolve(process.cwd(), 'dist/web'),
  ];
  for (const dir of candidates) {
    try {
      await fs.access(path.join(dir, 'assets'));
      return dir;
    } catch {
      // try next candidate
    }
  }
  return path.resolve(process.cwd(), 'dist/web');
}

async function main() {
  const webDistDir = await resolveWebDistDir();
  const shopifyApiKey = process.env.SHOPIFY_API_KEY || 'REPLACE_WITH_SHOPIFY_API_KEY';
  const cliHostUrl = process.env.HOST && process.env.HOST.startsWith('http') ? process.env.HOST : '';
  const appUrl = (process.env.SHOPIFY_APP_URL || process.env.APP_URL || cliHostUrl || '${cleanDomain}').replace(/\\/+$/, '');
  const instance = await createShopifyBaseApp({
    appName: process.env.APP_NAME || '${opts.appName}',
    appUrl,
    portalUrl: process.env.PORTAL_URL || '${opts.portalUrl}',
    port: Number(process.env.BACKEND_PORT || process.env.SERVER_PORT || process.env.PORT || ${opts.port}),
    host: process.env.BIND_HOST || '127.0.0.1',
    databaseUrl: process.env.DATABASE_URL!,
    redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    shopifyApiKey,
    shopifyApiSecret: process.env.SHOPIFY_API_SECRET || 'REPLACE_WITH_SHOPIFY_API_SECRET',
    shopifyScopes: (process.env.SHOPIFY_SCOPES || 'read_orders,read_products,read_customers,read_inventory').split(','),
    shopifyApiVersion: process.env.SHOPIFY_API_VERSION || '2026-10',
    encryptionKey: process.env.ENCRYPTION_KEY!,
    jwtSecret: process.env.JWT_SECRET!,
    connectors: {
      wondersoft: ${opts.wondersoft},
      shiprocket: ${opts.shiprocket},
    },
    hooks: {
      ...customHooks,
      registerRoutes: async (app, deps) => {
        if (customHooks.registerRoutes) await customHooks.registerRoutes(app, deps);
        try {
          await fs.access(path.join(webDistDir, 'index.html'));
          await app.register(fastifyStatic, { root: path.join(webDistDir, 'assets'), prefix: '/assets/', decorateReply: false });
          const html = (await fs.readFile(path.join(webDistDir, 'index.html'), 'utf8')).replaceAll('__SHOPIFY_API_KEY__', shopifyApiKey);
          const portalHtml = await fs.readFile(path.join(webDistDir, 'portal.html'), 'utf8');
          app.get('/', async (_req, reply) => {
            reply.header('Content-Security-Policy', "frame-ancestors https://*.myshopify.com https://admin.shopify.com 'self';");
            return reply.type('text/html; charset=utf-8').send(html);
          });
          app.get('/portal', async (_req, reply) => reply.type('text/html; charset=utf-8').send(portalHtml));
          app.get('/portal/*', async (_req, reply) => reply.type('text/html; charset=utf-8').send(portalHtml));
          app.setNotFoundHandler(async (req, reply) => {
            if (req.url.startsWith('/api/') || req.url.startsWith('/webhooks/') || req.url.startsWith('/auth/')) {
              return reply.status(404).send({ error: 'Not found' });
            }
            if (req.url.startsWith('/portal')) {
              return reply.type('text/html; charset=utf-8').send(portalHtml);
            }
            reply.header('Content-Security-Policy', "frame-ancestors https://*.myshopify.com https://admin.shopify.com 'self';");
            return reply.type('text/html; charset=utf-8').send(html);
          });
        } catch {
          // web build not generated yet
        }
      },
    },
  });
  await instance.start();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`);
    await fs.writeFile(path.join(targetDir, 'web', 'index.html'), `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${opts.appName}</title>
    <meta name="shopify-api-key" content="__SHOPIFY_API_KEY__" />
    <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
    <script src="https://cdn.shopify.com/shopifycloud/polaris-2.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`);
    await fs.writeFile(path.join(targetDir, 'web', 'src', 'main.tsx'), `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
`);
    await fs.writeFile(path.join(targetDir, 'web', 'src', 'App.tsx'), buildEmbeddedAppTsx(opts.appName, opts.wondersoft, opts.shiprocket));
    await fs.copyFile(path.join(sdkTemplatesDir, 'web', 'portal.html'), path.join(targetDir, 'web', 'portal.html'));
    await fs.copyFile(path.join(sdkTemplatesDir, 'web', 'src', 'portal-main.tsx'), path.join(targetDir, 'web', 'src', 'portal-main.tsx'));
    await fs.copyFile(path.join(sdkTemplatesDir, 'web', 'src', 'PortalApp.tsx'), path.join(targetDir, 'web', 'src', 'PortalApp.tsx'));
    await fs.copyFile(path.join(sdkTemplatesDir, 'web', 'src', 'portal.css'), path.join(targetDir, 'web', 'src', 'portal.css'));
    console.log(`\n✓ Created Shopify Base App at ${targetDir}`);
    console.log(`  • Connectors: Shopify Core${opts.wondersoft ? ' + Wondersoft' : ''}${opts.shiprocket ? ' + Shiprocket' : ''}`);
    console.log(`  • Initial Webhooks: Orders, Products, Customers (+ enable/disable toggles)`);
    console.log(`  • Sync Options: Full, Today, Last 7/30/60/90 days, Custom Date Range`);
    console.log(`  • Staff Users: Create & manage DB staff accounts from Shopify Admin`);
    if (opts.installDeps) {
        console.log('\nInstalling dependencies (npm install --include=dev)...');
        execSync('npm install --include=dev', { cwd: targetDir, stdio: 'inherit' });
    }
    if (opts.linkShopify) {
        const check = spawnSync('shopify', ['version'], {
            shell: process.platform === 'win32',
            stdio: 'ignore',
        });
        let hasShopifyCli = check.status === 0;
        if (!hasShopifyCli && !opts.yes && process.stdin.isTTY) {
            const rl2 = readline.createInterface({ input, output });
            try {
                const ans = (await rl2.question('\nShopify CLI not found. Install now via "npm install -g @shopify/cli@latest"? (Y/n): '))
                    .trim()
                    .toLowerCase();
                if (ans !== 'n' && ans !== 'no') {
                    console.log('Installing @shopify/cli@latest globally...');
                    const inst = spawnSync('npm', ['install', '-g', '@shopify/cli@latest'], {
                        stdio: 'inherit',
                        shell: process.platform === 'win32',
                    });
                    hasShopifyCli = inst.status === 0;
                }
            }
            finally {
                rl2.close();
            }
        }
        if (hasShopifyCli) {
            console.log('\nLinking with Shopify CLI (shopify app config link)...');
            const linkRes = spawnSync('shopify', ['app', 'config', 'link', '--path', targetDir], {
                cwd: targetDir,
                stdio: 'inherit',
                shell: process.platform === 'win32',
            });
            if (linkRes.error || linkRes.status !== 0) {
                console.warn('Shopify CLI linking did not complete. You can re-run "shopify app config link" inside the app folder anytime.');
            }
        }
        else {
            console.warn('\nShopify CLI is not installed on this system.');
            console.warn('Option A: Install Shopify CLI -> npm install -g @shopify/cli@latest && shopify app config link');
            console.warn('Option B: Skip CLI -> create app in Shopify Partners Dashboard and set SHOPIFY_API_KEY & SHOPIFY_API_SECRET in .env');
        }
    }
    console.log(`
Next steps:
  cd ${opts.appName}
  cp .env.example .env   # Fill DATABASE_URL (and Postgres/Redis running locally)
  shopify app config link
  shopify app dev        # Runs on localhost with auto Cloudflare tunnel for dev store!
  # Or for production build:
  npm run build && npm start
`);
}
async function main() {
    const parsed = parseArgs(process.argv);
    let { command, target, flags } = parsed;
    if (command !== 'create' && command !== 'init' && command !== 'help' && command !== '--help' && command !== '-h') {
        target = command;
        command = 'create';
    }
    if (command !== 'create' && command !== 'init') {
        printHelp();
        return;
    }
    console.log('\nTechVantra Base Shopify App Generator');
    const yes = Boolean(flags.yes || flags.y);
    let appName = target || (typeof flags.name === 'string' ? flags.name : '');
    let domain = typeof flags.domain === 'string' ? flags.domain : '';
    let portalUrl = typeof flags.portal === 'string' ? flags.portal : '';
    let port = typeof flags.port === 'string' ? Number(flags.port) : 3010;
    let wondersoft = !flags['no-wondersoft'];
    let shiprocket = !flags['no-shiprocket'];
    const installDeps = !flags['no-install'];
    let linkShopify = Boolean(flags['link-shopify']);
    if (!yes && process.stdin.isTTY) {
        const rl = readline.createInterface({ input, output });
        try {
            if (!appName) {
                appName = (await rl.question('App name (e.g. my-client-app): ')).trim() || 'my-shopify-app';
            }
            if (!domain) {
                const defDomain = `https://${appName}.shopifydev.me`;
                domain = (await rl.question(`Public App URL [${defDomain}]: `)).trim() || defDomain;
            }
            if (!portalUrl) {
                const defPortal = `${domain.replace(/\/+$/, '')}/portal`;
                portalUrl = (await rl.question(`External Staff Portal URL [${defPortal}]: `)).trim() || defPortal;
            }
            if (!('no-wondersoft' in flags)) {
                const ans = (await rl.question('Include Wondersoft ERP connector? (Y/n): ')).trim().toLowerCase();
                wondersoft = ans !== 'n' && ans !== 'no';
            }
            if (!('no-shiprocket' in flags)) {
                const ans = (await rl.question('Include Shiprocket connector? (Y/n): ')).trim().toLowerCase();
                shiprocket = ans !== 'n' && ans !== 'no';
            }
            if (!('link-shopify' in flags)) {
                const ans = (await rl.question('Run "shopify app config link" after setup? (y/N): ')).trim().toLowerCase();
                linkShopify = ans === 'y' || ans === 'yes';
            }
        }
        finally {
            rl.close();
        }
    }
    else {
        appName = appName || 'my-shopify-app';
        domain = domain || `https://${appName}.shopifydev.me`;
        portalUrl = portalUrl || `${domain.replace(/\/+$/, '')}/portal`;
    }
    await scaffoldApp({
        appName,
        domain,
        portalUrl,
        port,
        wondersoft,
        shiprocket,
        installDeps,
        linkShopify,
        yes,
    });
}
main().catch((err) => {
    console.error('CLI Error:', err instanceof Error ? err.message : err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map