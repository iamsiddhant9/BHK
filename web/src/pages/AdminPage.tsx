import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchAdminOperationsFeed,
  fetchAdminOverview,
  fetchAdminProperties,
  fetchAdminReports,
  fetchAdminUsers,
  fetchAdminVerifications,
  resolveAdminReport,
  reviewVerification,
  updateAdminProperty,
  updateAdminUser,
  type AdminAnalyticsOverview,
  type AdminManagedProperty,
  type AdminManagedUser,
  type AdminOperationsFeed,
  type AdminUserJourney,
  type ReportItem,
  type SwotInsight,
  type VerificationItem,
} from '../api/moderation';
import { FunnelBars, TrendSvgChart, formatDuration } from '../components/AdminCharts';

type AdminTab = 'bi' | 'trends' | 'journeys' | 'manage' | 'moderation';

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function SwotPanel({
  title,
  kind,
  items,
}: {
  title: string;
  kind: 'strength' | 'weakness' | 'opportunity' | 'risk';
  items: SwotInsight[];
}) {
  return (
    <div className={`bhk-swot-box ${kind}`}>
      <div className="bhk-inline-badges" style={{ justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 16 }}>{title}</strong>
        <span className="bhk-tag-warm">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
          No major signals flagged in this category.
        </p>
      ) : (
        items.map((item) => (
          <div key={item.title} className="bhk-swot-item">
            <div className="bhk-inline-badges" style={{ justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 14 }}>{item.title}</strong>
              <span className="bhk-tag-warm">{item.metric}</span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', margin: '4px 0' }}>
              {item.detail}
            </p>
            <div style={{ fontSize: 12, color: 'var(--bhk-text-primary)', fontWeight: 600 }}>
              Action: {item.action}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('bi');
  const [daysWindow, setDaysWindow] = useState<number>(14);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [overview, setOverview] = useState<AdminAnalyticsOverview | null>(null);
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [properties, setProperties] = useState<AdminManagedProperty[]>([]);
  const [feed, setFeed] = useState<AdminOperationsFeed | null>(null);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & interactive drilldown
  const [journeySearch, setJourneySearch] = useState('');
  const [journeyRoleFilter, setJourneyRoleFilter] = useState('all');
  const [selectedJourneyKey, setSelectedJourneyKey] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [onlySignedInUsers, setOnlySignedInUsers] = useState(false);
  const [propSearch, setPropSearch] = useState('');
  const [debouncedPropSearch, setDebouncedPropSearch] = useState('');
  const [propStatusFilter, setPropStatusFilter] = useState('');
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedUserSearch(userSearch), 250);
    return () => window.clearTimeout(id);
  }, [userSearch]);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedPropSearch(propSearch), 250);
    return () => window.clearTimeout(id);
  }, [propSearch]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [ov, usr, props, ops, vers, reps] = await Promise.all([
          fetchAdminOverview(daysWindow),
          fetchAdminUsers({ q: debouncedUserSearch, role: userRoleFilter }),
          fetchAdminProperties({ q: debouncedPropSearch, status: propStatusFilter }),
          fetchAdminOperationsFeed(),
          fetchAdminVerifications(),
          fetchAdminReports(),
        ]);
        setOverview(ov);
        setUsers(usr);
        setProperties(props);
        setFeed(ops);
        setVerifications(vers);
        setReports(reps);
        setSelectedJourneyKey((prev) => prev || (ov.user_journeys[0]?.visitor_key ?? null));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load admin dashboard.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [daysWindow, debouncedPropSearch, propStatusFilter, userRoleFilter, debouncedUserSearch]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadAll(true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadAll]);

  const filteredJourneys = useMemo(() => {
    const list = overview?.user_journeys || [];
    const q = journeySearch.trim().toLowerCase();
    return list.filter((j) => {
      if (journeyRoleFilter !== 'all' && j.role !== journeyRoleFilter) return false;
      if (!q) return true;
      return (
        j.email.toLowerCase().includes(q) ||
        j.full_name.toLowerCase().includes(q) ||
        j.top_page.toLowerCase().includes(q) ||
        j.last_page.toLowerCase().includes(q)
      );
    });
  }, [overview, journeySearch, journeyRoleFilter]);

  const selectedJourney: AdminUserJourney | null = useMemo(() => {
    if (!filteredJourneys.length) return null;
    return (
      filteredJourneys.find((j) => j.visitor_key === selectedJourneyKey) || filteredJourneys[0]
    );
  }, [filteredJourneys, selectedJourneyKey]);

  const handleUserUpdate = async (
    userId: string,
    payload: { role?: 'seeker' | 'owner' | 'admin'; is_active?: boolean; phone_verified?: boolean }
  ) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await updateAdminUser(userId, payload);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
      setNotice('User account updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handlePropertyUpdate = async (
    propertyId: string,
    payload: { is_verified?: boolean; availability_status?: string; reconfirm?: boolean }
  ) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await updateAdminProperty(propertyId, payload);
      setProperties((prev) => prev.map((p) => (p.id === propertyId ? { ...p, ...updated } : p)));
      setNotice('Listing updated.');
      void fetchAdminOverview(daysWindow).then(setOverview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update listing.');
    }
  };

  const handleVerify = async (id: string, action: 'approve' | 'reject') => {
    const updated = await reviewVerification(
      id,
      action,
      action === 'reject'
        ? rejectNotes[id] || 'Insufficient ownership documentation.'
        : ''
    );
    setVerifications((prev) => prev.map((v) => (v.id === id ? updated : v)));
    setNotice(`Verification ${action === 'approve' ? 'approved' : 'rejected'}.`);
    void fetchAdminOverview(daysWindow).then(setOverview);
  };

  const handleResolveReport = async (
    id: string,
    action: 'remove_property' | 'deactivate_user' | 'dismiss'
  ) => {
    const updated = await resolveAdminReport(id, {
      status: action === 'dismiss' ? 'dismissed' : 'resolved_action_taken',
      resolution_notes:
        action === 'dismiss' ? 'Reviewed and dismissed.' : `Action taken: ${action}`,
      remove_property: action === 'remove_property',
      deactivate_user: action === 'deactivate_user',
    });
    setReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
    setNotice('Moderation report resolved.');
    void fetchAdminOverview(daysWindow).then(setOverview);
  };

  const handleExportCsv = () => {
    if (!overview) return;
    if (activeTab === 'journeys') {
      downloadCsv(
        'bhk-user-journeys.csv',
        overview.user_journeys.map((j) => ({
          email: j.email,
          name: j.full_name,
          role: j.role,
          visits: j.total_visits,
          total_stay_seconds: j.total_stay_seconds,
          avg_stay_seconds: j.avg_stay_seconds,
          top_page: j.top_page,
          last_page: j.last_page,
          device: j.device_type,
          last_seen_at: j.last_seen_at,
        }))
      );
      return;
    }
    if (activeTab === 'manage') {
      downloadCsv('bhk-users.csv', users as unknown as Array<Record<string, unknown>>);
      return;
    }
    downloadCsv('bhk-page-stats.csv', overview.page_stats as unknown as Array<Record<string, unknown>>);
  };

  const summary = overview?.summary;
  const habitPct =
    summary && summary.total_users
      ? Math.round((summary.users_with_habits / summary.total_users) * 100)
      : 0;
  const verifiedPct =
    summary && summary.active_properties
      ? Math.round((summary.verified_properties / summary.active_properties) * 100)
      : 0;

  return (
    <section className="bhk-stack">
      <div className="bhk-admin-topbar">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 26 }}>Admin &amp; Business Command Center</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            Real-time page dwell analytics, user journeys, business SWOT strengths/weaknesses, and full platform control.
          </p>
        </div>

        <div className="bhk-admin-controls">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              className={`bhk-chip-btn ${daysWindow === d ? 'active' : ''}`}
              onClick={() => setDaysWindow(d)}
            >
              {d}d
            </button>
          ))}
          <button
            type="button"
            className={`bhk-chip-btn ${autoRefresh ? 'active' : ''}`}
            onClick={() => setAutoRefresh((v) => !v)}
          >
            <span className="bhk-live-dot" />
            {autoRefresh ? 'Live 20s' : 'Paused'}
          </button>
          <button type="button" className="bhk-btn-outline" onClick={() => void loadAll(false)}>
            Refresh
          </button>
          <button type="button" className="bhk-btn-primary" onClick={handleExportCsv}>
            Export CSV
          </button>
        </div>
      </div>

      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}
      {notice && <div className="bhk-alert bhk-alert-success">{notice}</div>}

      {loading && !overview ? (
        <div className="bhk-card">
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>Loading platform telemetry...</p>
        </div>
      ) : (
        <>
          {summary && (
            <div className="bhk-admin-kpi-grid">
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Total People Visited ({daysWindow}d)</span>
                <span className="bhk-admin-kpi-value">{summary.unique_visitors}</span>
                <span className="bhk-admin-kpi-sub">
                  {summary.all_time_visitors} all-time · {summary.signed_in_visitors} signed-in ·{' '}
                  {summary.guest_visitors} guests
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Live Active Visitors</span>
                <span className="bhk-admin-kpi-value">
                  <span className="bhk-live-dot" />
                  {summary.active_now_count}
                </span>
                <span className="bhk-admin-kpi-sub">
                  {summary.total_page_views} views ({summary.all_time_page_views} total) · avg{' '}
                  {formatDuration(summary.avg_session_seconds)}
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Sign-In Accounts</span>
                <span className="bhk-admin-kpi-value">{summary.total_users}</span>
                <span className="bhk-admin-kpi-sub">
                  {summary.signed_in_accounts} signed in · {summary.seekers_count} seekers ·{' '}
                  {summary.owners_count} owners · {habitPct}% habits
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Inventory Health</span>
                <span className="bhk-admin-kpi-value">{summary.active_properties}</span>
                <span className="bhk-admin-kpi-sub">
                  {verifiedPct}% verified · {summary.expired_properties} expired · {summary.removed_properties} removed
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Demand &amp; Conversion</span>
                <span className="bhk-admin-kpi-value">{summary.total_enquiries}</span>
                <span className="bhk-admin-kpi-sub">
                  enquiries · {summary.active_matches} matches · {summary.total_groups} groups
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">AI Flat Hunter &amp; Chat</span>
                <span className="bhk-admin-kpi-value">{summary.total_ai_searches}</span>
                <span className="bhk-admin-kpi-sub">
                  AI prompts · {summary.total_messages} chat messages
                </span>
              </div>
              <div className="bhk-admin-kpi-card">
                <span className="bhk-admin-kpi-label">Moderation Attention</span>
                <span className="bhk-admin-kpi-value">
                  {summary.pending_verifications + summary.open_reports}
                </span>
                <span className="bhk-admin-kpi-sub">
                  {summary.pending_verifications} verifications · {summary.open_reports} open reports
                </span>
              </div>
            </div>
          )}

          <div className="bhk-admin-tabs" role="tablist">
            {(
              [
                ['bi', 'Business Health & SWOT'],
                ['trends', 'Trends & Page Dwell'],
                ['journeys', 'User Stay & Journeys'],
                ['manage', `Accounts & Listings (${users.length})`],
                ['moderation', `Moderation (${(summary?.pending_verifications || 0) + (summary?.open_reports || 0)})`],
              ] as Array<[AdminTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`bhk-admin-tab ${activeTab === key ? 'active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'bi' && overview && (
            <div className="bhk-stack">
              <div className="bhk-swot-grid">
                <SwotPanel title="Strengths" kind="strength" items={overview.swot.strengths} />
                <SwotPanel title="Weaknesses & Bottlenecks" kind="weakness" items={overview.swot.weaknesses} />
                <SwotPanel title="Growth Opportunities" kind="opportunity" items={overview.swot.opportunities} />
                <SwotPanel title="Operational Risks" kind="risk" items={overview.swot.risks} />
              </div>

              <div className="bhk-shortcut-grid" style={{ marginTop: 0 }}>
                <div className="bhk-card">
                  <h2 style={{ marginTop: 0, fontSize: 18 }}>Conversion Funnel</h2>
                  <FunnelBars stages={overview.funnel} />
                </div>
                <div className="bhk-card">
                  <h2 style={{ marginTop: 0, fontSize: 18 }}>AI Flat Hunter Intelligence</h2>
                  <div className="bhk-inline-badges" style={{ marginBottom: 10 }}>
                    <span className="bhk-tag-warm">{overview.ai_insights.total_queries} total prompts</span>
                    <span className="bhk-tag-warm">{overview.ai_insights.gemini_live_pct}% Gemini AI</span>
                    <span className="bhk-tag-warm">{overview.ai_insights.zero_result_pct}% zero-match</span>
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 0 }}>
                    Avg asked budget: <strong>INR {overview.ai_insights.avg_requested_budget.toLocaleString('en-IN')}</strong> ·
                    Avg market rent: <strong>INR {overview.ai_insights.avg_market_rent.toLocaleString('en-IN')}</strong>
                  </p>
                  {overview.ai_insights.top_localities.length > 0 && (
                    <div className="bhk-inline-badges" style={{ marginBottom: 10 }}>
                      {overview.ai_insights.top_localities.map((item) => (
                        <span key={item.locality} className="bhk-tag-warm">
                          {item.locality} ({item.count})
                        </span>
                      ))}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                    {overview.ai_insights.recent_queries.slice(0, 4).map((q) => (
                      <div key={q.id} style={{ padding: '5px 0', borderTop: '1px solid var(--bhk-border-subtle)' }}>
                        <strong>{q.user_email}:</strong> “{q.raw_query}” ({q.result_count} hits)
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Locality Supply vs. Demand Matrix</h2>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Locality</th>
                        <th>Active Flats</th>
                        <th>Verified</th>
                        <th>Avg Rent</th>
                        <th>Enquiries</th>
                        <th>AI Searches</th>
                        <th>Detail Views</th>
                        <th>Demand / Supply</th>
                        <th>Signal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.locality_insights.map((loc) => (
                        <tr key={loc.id}>
                          <td><strong>{loc.name}</strong></td>
                          <td>{loc.active_listings}</td>
                          <td>{loc.verified_listings}</td>
                          <td>{loc.avg_rent ? `INR ${loc.avg_rent.toLocaleString('en-IN')}` : '—'}</td>
                          <td>{loc.enquiries}</td>
                          <td>{loc.ai_searches}</td>
                          <td>{loc.page_views}</td>
                          <td>{loc.demand_supply_ratio}</td>
                          <td>
                            <span
                              className="bhk-tag-warm"
                              style={{
                                backgroundColor:
                                  loc.market_status === 'Undersupplied'
                                    ? 'var(--bhk-danger-bg)'
                                    : loc.market_status === 'Balanced'
                                      ? 'var(--bhk-verified-bg)'
                                      : 'var(--bhk-surface-muted)',
                                color:
                                  loc.market_status === 'Undersupplied'
                                    ? 'var(--bhk-danger-text)'
                                    : loc.market_status === 'Balanced'
                                      ? 'var(--bhk-verified-text)'
                                      : 'var(--bhk-text-secondary)',
                              }}
                            >
                              {loc.market_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bhk-card">
                <div className="bhk-list-header" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>
                      Sign-In Accounts ({users.length})
                    </h2>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                      Accounts ordered by most recent sign-in ({summary?.signed_in_accounts ?? 0} signed in)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    onClick={() => setActiveTab('manage')}
                  >
                    Manage all accounts →
                  </button>
                </div>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Method</th>
                        <th>Last Sign-In</th>
                        <th>Visits &amp; Stay</th>
                        <th>Last Seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.slice(0, 12).map((u) => (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{u.email}</div>
                            {u.phone_number && (
                              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--bhk-text-primary)' }}>
                                {u.phone_number}
                              </div>
                            )}
                          </td>
                          <td><span className="bhk-tag-warm">{u.role}</span></td>
                          <td style={{ fontSize: 12 }}>{u.auth_method || 'Password'}</td>
                          <td style={{ fontSize: 12 }}>
                            <strong>{formatRelativeTime(u.last_login ?? null)}</strong>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.total_visits}x · {formatDuration(u.total_stay_seconds)}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.last_page} ({formatRelativeTime(u.last_seen_at)})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'trends' && overview && (
            <div className="bhk-stack">
              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Platform Trends ({overview.window_days} days)</h2>
                <TrendSvgChart data={overview.trends} />
              </div>

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>
                  Live Visitors Right Now ({overview.active_visitors_now.length})
                </h2>
                {overview.active_visitors_now.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--bhk-text-secondary)', fontSize: 13 }}>
                    No active page heartbeats in the last 3 minutes (visit any page in another tab to watch live dwell timers tick).
                  </p>
                ) : (
                  <div className="bhk-table-wrap">
                    <table className="bhk-admin-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Role</th>
                          <th>Current Page</th>
                          <th>Route</th>
                          <th>Staying For</th>
                          <th>Device</th>
                          <th>Last Heartbeat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.active_visitors_now.map((v) => (
                          <tr key={v.visit_id}>
                            <td>
                              <strong>{v.full_name}</strong>
                              <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{v.email}</div>
                            </td>
                            <td><span className="bhk-tag-warm">{v.role}</span></td>
                            <td><strong>{v.page_name}</strong></td>
                            <td><code>{v.path}</code></td>
                            <td><strong>{formatDuration(v.duration_seconds)}</strong></td>
                            <td>{v.device_type}</td>
                            <td>{formatRelativeTime(v.last_heartbeat_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Page-by-Page Dwell &amp; Bounce Breakdown</h2>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Page</th>
                        <th>Visits</th>
                        <th>Unique Users</th>
                        <th>Sessions</th>
                        <th>Avg Stay Time</th>
                        <th>Max Stay</th>
                        <th>Total Time</th>
                        <th>Bounce (&lt;10s)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.page_stats.map((p) => (
                        <tr key={p.page_name}>
                          <td>
                            <strong>{p.page_name}</strong>
                            <div style={{ fontSize: 11, color: 'var(--bhk-text-muted)' }}>{p.sample_path}</div>
                          </td>
                          <td>{p.visits}</td>
                          <td>{p.unique_users}</td>
                          <td>{p.unique_sessions}</td>
                          <td><strong>{formatDuration(p.avg_seconds)}</strong></td>
                          <td>{formatDuration(p.max_seconds)}</td>
                          <td>{formatDuration(p.total_seconds)}</td>
                          <td>{p.bounce_rate_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bhk-card">
                <div className="bhk-list-header" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>
                      Sign-In Accounts ({users.length})
                    </h2>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                      Accounts ordered by most recent sign-in ({summary?.signed_in_accounts ?? 0} signed in)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    onClick={() => setActiveTab('manage')}
                  >
                    Manage all accounts →
                  </button>
                </div>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Method</th>
                        <th>Last Sign-In</th>
                        <th>Visits &amp; Stay</th>
                        <th>Last Seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.slice(0, 12).map((u) => (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{u.email}</div>
                            {u.phone_number && (
                              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--bhk-text-primary)' }}>
                                {u.phone_number}
                              </div>
                            )}
                          </td>
                          <td><span className="bhk-tag-warm">{u.role}</span></td>
                          <td style={{ fontSize: 12 }}>{u.auth_method || 'Password'}</td>
                          <td style={{ fontSize: 12 }}>
                            <strong>{formatRelativeTime(u.last_login ?? null)}</strong>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.total_visits}x · {formatDuration(u.total_stay_seconds)}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.last_page} ({formatRelativeTime(u.last_seen_at)})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'journeys' && overview && (
            <div className="bhk-stack">
              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>
                  Which User Stayed on Which Page &amp; For How Long
                </h2>
                <div className="bhk-admin-filter-row">
                  <input
                    className="bhk-input"
                    style={{ maxWidth: 280 }}
                    placeholder="Filter by email, name, or page..."
                    value={journeySearch}
                    onChange={(e) => setJourneySearch(e.target.value)}
                  />
                  {['all', 'seeker', 'owner', 'admin', 'guest'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`bhk-chip-btn ${journeyRoleFilter === r ? 'active' : ''}`}
                      onClick={() => setJourneyRoleFilter(r)}
                    >
                      {r === 'all' ? 'All Roles' : r}
                    </button>
                  ))}
                </div>

                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Visits</th>
                        <th>Total Time</th>
                        <th>Avg / Page</th>
                        <th>Top Page</th>
                        <th>Last Page</th>
                        <th>Device</th>
                        <th>Last Seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredJourneys.map((j) => (
                        <tr
                          key={j.visitor_key}
                          className={`clickable-row ${selectedJourney?.visitor_key === j.visitor_key ? 'selected-row' : ''}`}
                          onClick={() => setSelectedJourneyKey(j.visitor_key)}
                        >
                          <td>
                            <strong>{j.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{j.email}</div>
                          </td>
                          <td>
                            <span className="bhk-tag-warm">{j.role}</span>
                            {j.is_live_now && <span className="bhk-live-dot" style={{ marginLeft: 6 }} title="Online now" />}
                          </td>
                          <td>{j.total_visits}</td>
                          <td><strong>{formatDuration(j.total_stay_seconds)}</strong></td>
                          <td>{formatDuration(j.avg_stay_seconds)}</td>
                          <td>{j.top_page}</td>
                          <td>{j.last_page}</td>
                          <td>{j.device_type}</td>
                          <td>{formatRelativeTime(j.last_seen_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedJourney && (
                <div className="bhk-shortcut-grid" style={{ marginTop: 0 }}>
                  <div className="bhk-card">
                    <h3 style={{ marginTop: 0, fontSize: 16 }}>
                      Time Per Page — {selectedJourney.full_name} ({selectedJourney.email})
                    </h3>
                    <div className="bhk-funnel-list">
                      {selectedJourney.pages_breakdown.map((pb) => {
                        const pct = selectedJourney.total_stay_seconds
                          ? Math.round((pb.total_seconds / selectedJourney.total_stay_seconds) * 100)
                          : 0;
                        return (
                          <div key={pb.page_name} className="bhk-funnel-row">
                            <div className="bhk-funnel-label">
                              <span>
                                <strong>{pb.page_name}</strong> ({pb.visits}x)
                              </span>
                              <strong>
                                {formatDuration(pb.total_seconds)} ({pct}%)
                              </strong>
                            </div>
                            <div className="bhk-funnel-track">
                              <div className="bhk-funnel-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bhk-card">
                    <h3 style={{ marginTop: 0, fontSize: 16 }}>Recent Navigation Timeline</h3>
                    {selectedJourney.recent_steps.map((step) => (
                      <div key={step.id} className="bhk-owner-listing-row">
                        <div>
                          <strong>{step.page_name}</strong>{' '}
                          <code style={{ fontSize: 11 }}>{step.path}</code>
                          <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                            {step.referrer_path ? `From ${step.referrer_path} · ` : ''}
                            {step.device_type} · {formatRelativeTime(step.entered_at)}
                          </div>
                        </div>
                        <span className="bhk-tag-warm">
                          {step.is_live ? 'LIVE ' : ''}
                          {formatDuration(step.duration_seconds)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Latest Granular Page Visit Log</h2>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Page</th>
                        <th>Route</th>
                        <th>From</th>
                        <th>Time Stayed</th>
                        <th>Device</th>
                        <th>Entered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.recent_visits.slice(0, 25).map((rv) => (
                        <tr key={rv.id}>
                          <td>{rv.user_email}</td>
                          <td><strong>{rv.page_name}</strong></td>
                          <td><code>{rv.path}</code></td>
                          <td><code>{rv.referrer_path || 'direct'}</code></td>
                          <td><strong>{formatDuration(rv.duration_seconds)}</strong></td>
                          <td>{rv.device_type}</td>
                          <td>{formatRelativeTime(rv.entered_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bhk-card">
                <div className="bhk-list-header" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>
                      Sign-In Accounts ({users.length})
                    </h2>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                      Accounts ordered by most recent sign-in ({summary?.signed_in_accounts ?? 0} signed in)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    onClick={() => setActiveTab('manage')}
                  >
                    Manage all accounts →
                  </button>
                </div>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Method</th>
                        <th>Last Sign-In</th>
                        <th>Visits &amp; Stay</th>
                        <th>Last Seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.slice(0, 12).map((u) => (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{u.email}</div>
                            {u.phone_number && (
                              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--bhk-text-primary)' }}>
                                {u.phone_number}
                              </div>
                            )}
                          </td>
                          <td><span className="bhk-tag-warm">{u.role}</span></td>
                          <td style={{ fontSize: 12 }}>{u.auth_method || 'Password'}</td>
                          <td style={{ fontSize: 12 }}>
                            <strong>{formatRelativeTime(u.last_login ?? null)}</strong>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.total_visits}x · {formatDuration(u.total_stay_seconds)}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.last_page} ({formatRelativeTime(u.last_seen_at)})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manage' && (
            <div className="bhk-stack">
              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Manage Users ({users.length})</h2>
                <div className="bhk-admin-filter-row">
                  <input
                    className="bhk-input"
                    style={{ maxWidth: 280 }}
                    placeholder="Search user email, name, or phone..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                  {['', 'seeker', 'owner', 'admin'].map((r) => (
                    <button
                      key={r || 'all'}
                      type="button"
                      className={`bhk-chip-btn ${userRoleFilter === r ? 'active' : ''}`}
                      onClick={() => setUserRoleFilter(r)}
                    >
                      {r || 'All Roles'}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`bhk-chip-btn ${onlySignedInUsers ? 'active' : ''}`}
                    onClick={() => setOnlySignedInUsers((v) => !v)}
                  >
                    Only Signed-In ({users.filter((u) => Boolean(u.last_login)).length})
                  </button>
                </div>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Sign-In &amp; Method</th>
                        <th>Status</th>
                        <th>Habits / Phone</th>
                        <th>Activity</th>
                        <th>Stay Time</th>
                        <th>Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users
                        .filter((u) => !onlySignedInUsers || Boolean(u.last_login))
                        .map((u) => (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>{u.email}</div>
                            {u.phone_number && (
                              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--bhk-text-primary)' }}>
                                {u.phone_number}
                              </div>
                            )}
                          </td>
                          <td>
                            <select
                              className="bhk-input"
                              style={{ padding: '6px 8px', width: 105 }}
                              value={u.role}
                              onChange={(e) =>
                                void handleUserUpdate(u.id, {
                                  role: e.target.value as 'seeker' | 'owner' | 'admin',
                                })
                              }
                            >
                              <option value="seeker">seeker</option>
                              <option value="owner">owner</option>
                              <option value="admin">admin</option>
                            </select>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            <strong>{formatRelativeTime(u.last_login ?? null)}</strong>
                            <div style={{ color: 'var(--bhk-text-muted)' }}>{u.auth_method || 'Password'}</div>
                          </td>
                          <td>
                            <span
                              className="bhk-tag-warm"
                              style={{
                                backgroundColor: u.is_active ? 'var(--bhk-verified-bg)' : 'var(--bhk-danger-bg)',
                                color: u.is_active ? 'var(--bhk-verified-text)' : 'var(--bhk-danger-text)',
                              }}
                            >
                              {u.is_active ? 'active' : 'suspended'}
                            </span>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.has_habits ? 'Habits OK' : 'No habits'} ·{' '}
                            {u.phone_verified ? 'Phone OK' : 'Unverified'}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {u.listings_count} flats · {u.enquiries_count} enq
                          </td>
                          <td style={{ fontSize: 12 }}>
                            <strong>{formatDuration(u.total_stay_seconds)}</strong> ({u.total_visits}x)
                            <div style={{ color: 'var(--bhk-text-muted)' }}>Last: {u.last_page}</div>
                          </td>
                          <td>
                            <div className="bhk-inline-badges">
                              <button
                                type="button"
                                className="bhk-btn-outline"
                                style={{ padding: '6px 10px', fontSize: 12 }}
                                onClick={() => void handleUserUpdate(u.id, { is_active: !u.is_active })}
                              >
                                {u.is_active ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Manage Listings ({properties.length})</h2>
                <div className="bhk-admin-filter-row">
                  <input
                    className="bhk-input"
                    style={{ maxWidth: 300 }}
                    placeholder="Search title, locality, owner name, phone, or email..."
                    value={propSearch}
                    onChange={(e) => setPropSearch(e.target.value)}
                  />
                  {['', 'active', 'expired', 'removed'].map((st) => (
                    <button
                      key={st || 'all'}
                      type="button"
                      className={`bhk-chip-btn ${propStatusFilter === st ? 'active' : ''}`}
                      onClick={() => setPropStatusFilter(st)}
                    >
                      {st || 'All Statuses'}
                    </button>
                  ))}
                </div>
                <div className="bhk-table-wrap">
                  <table className="bhk-admin-table">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Owner</th>
                        <th>Rent</th>
                        <th>Status</th>
                        <th>Verified</th>
                        <th>Engagement</th>
                        <th>Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {properties.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <Link to={`/flats/${p.id}`} style={{ fontWeight: 700, color: 'var(--bhk-text-primary)' }}>
                              {p.title}
                            </Link>
                            <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                              {p.locality_name} · {p.bhk_type.toUpperCase()}
                            </div>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            <div style={{ fontWeight: 700, color: 'var(--bhk-text-primary)' }}>
                              {p.owner_name || p.owner_email}
                            </div>
                            {p.owner_phone && (
                              <div style={{ fontWeight: 600, color: 'var(--bhk-text-primary)', marginTop: 2 }}>
                                <a href={`tel:${p.owner_phone}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                                  {p.owner_phone}
                                </a>
                              </div>
                            )}
                            <div style={{ color: 'var(--bhk-text-muted)', marginTop: 2 }}>{p.owner_email}</div>
                          </td>
                          <td>INR {p.monthly_rent.toLocaleString('en-IN')}</td>
                          <td><span className="bhk-tag-warm">{p.availability_status}</span></td>
                          <td>
                            <span
                              className="bhk-tag-warm"
                              style={{
                                backgroundColor: p.is_verified ? 'var(--bhk-verified-bg)' : 'var(--bhk-surface-muted)',
                                color: p.is_verified ? 'var(--bhk-verified-text)' : 'var(--bhk-text-secondary)',
                              }}
                            >
                              {p.is_verified ? 'Verified' : 'Unverified'}
                            </span>
                          </td>
                          <td style={{ fontSize: 12 }}>{p.enquiries_count} enq · {p.saved_count} saved</td>
                          <td>
                            <div className="bhk-inline-badges">
                              <button
                                type="button"
                                className="bhk-btn-outline"
                                style={{ padding: '6px 10px', fontSize: 12 }}
                                onClick={() => void handlePropertyUpdate(p.id, { is_verified: !p.is_verified })}
                              >
                                {p.is_verified ? 'Unverify' : 'Verify'}
                              </button>
                              <button
                                type="button"
                                className="bhk-btn-outline"
                                style={{ padding: '6px 10px', fontSize: 12 }}
                                onClick={() => void handlePropertyUpdate(p.id, { reconfirm: true })}
                              >
                                +30d Active
                              </button>
                              <button
                                type="button"
                                className="bhk-btn-outline"
                                style={{ padding: '6px 10px', fontSize: 12 }}
                                onClick={() =>
                                  void handlePropertyUpdate(p.id, {
                                    availability_status:
                                      p.availability_status === 'removed' ? 'active' : 'removed',
                                  })
                                }
                              >
                                {p.availability_status === 'removed' ? 'Restore' : 'Remove'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {feed && (
                <div className="bhk-shortcut-grid" style={{ marginTop: 0 }}>
                  <div className="bhk-card">
                    <h3 style={{ marginTop: 0, fontSize: 16 }}>Recent Property Enquiries ({feed.enquiries.length})</h3>
                    {feed.enquiries.map((e) => (
                      <div key={e.id} className="bhk-owner-listing-row">
                        <div>
                          <strong>{e.property_title}</strong> · <span className="bhk-tag-warm">{e.status}</span>
                          <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                            {e.seeker_email} — {e.message}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="bhk-card">
                    <h3 style={{ marginTop: 0, fontSize: 16 }}>Flat Groups &amp; Matches</h3>
                    {feed.groups.map((g) => (
                      <div key={g.id} className="bhk-owner-listing-row">
                        <div>
                          <strong>{g.name}</strong> · <span className="bhk-tag-warm">{g.status}</span>
                          <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                            {g.locality_name} · {g.target_bhk.toUpperCase()} · {g.member_count}/{g.target_size} members
                          </div>
                        </div>
                      </div>
                    ))}
                    {feed.matches.slice(0, 5).map((m) => (
                      <div key={m.id} className="bhk-owner-listing-row">
                        <div style={{ fontSize: 13 }}>
                          <strong>{m.user_a}</strong> &amp; <strong>{m.user_b}</strong>
                        </div>
                        <span className="bhk-tag-warm">{m.compatibility_score}% match</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'moderation' && (
            <div className="bhk-stack">
              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>
                  Verification Requests ({verifications.length})
                </h2>
                {verifications.length === 0 ? (
                  <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
                    No verification requests yet.
                  </p>
                ) : (
                  verifications.map((ver) => (
                    <div key={ver.id} className="bhk-owner-listing-row">
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <strong>{ver.property_title}</strong> ·{' '}
                        <span className="bhk-tag-warm">{ver.status}</span>
                        <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
                          {ver.requested_by_email} · {ver.verification_type} · {ver.evidence_notes}
                        </div>
                      </div>
                      {ver.status === 'pending' && (
                        <div className="bhk-inline-badges">
                          <input
                            className="bhk-input"
                            style={{ width: 200, padding: '6px 10px' }}
                            placeholder="Optional rejection reason"
                            value={rejectNotes[ver.id] || ''}
                            onChange={(e) =>
                              setRejectNotes((prev) => ({ ...prev, [ver.id]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="bhk-btn-primary"
                            style={{ padding: '8px 14px' }}
                            onClick={() => void handleVerify(ver.id, 'approve')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="bhk-btn-outline"
                            onClick={() => void handleVerify(ver.id, 'reject')}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="bhk-card">
                <h2 style={{ marginTop: 0, fontSize: 18 }}>Moderation Reports ({reports.length})</h2>
                {reports.length === 0 ? (
                  <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
                    No reports filed.
                  </p>
                ) : (
                  reports.map((rep) => (
                    <div key={rep.id} className="bhk-owner-listing-row">
                      <div>
                        <strong>{rep.target_summary}</strong> ·{' '}
                        <span className="bhk-tag-warm">{rep.status}</span>
                        <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
                          {rep.reason} — {rep.details || 'No extra details'} (by {rep.reporter_email})
                        </div>
                      </div>
                      {rep.status === 'open' && (
                        <div className="bhk-inline-badges">
                          {rep.target_type === 'property' && (
                            <button
                              type="button"
                              className="bhk-btn-primary"
                              style={{ padding: '8px 14px' }}
                              onClick={() => void handleResolveReport(rep.id, 'remove_property')}
                            >
                              Remove listing
                            </button>
                          )}
                          {rep.target_type === 'user' && (
                            <button
                              type="button"
                              className="bhk-btn-primary"
                              style={{ padding: '8px 14px' }}
                              onClick={() => void handleResolveReport(rep.id, 'deactivate_user')}
                            >
                              Suspend user
                            </button>
                          )}
                          <button
                            type="button"
                            className="bhk-btn-outline"
                            onClick={() => void handleResolveReport(rep.id, 'dismiss')}
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
