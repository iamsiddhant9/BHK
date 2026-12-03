import { useEffect, useState } from 'react';
import {
  fetchAdminActivity,
  fetchAdminReports,
  fetchAdminVerifications,
  resolveAdminReport,
  reviewVerification,
  type AdminActivitySummary,
  type ReportItem,
  type VerificationItem,
} from '../api/moderation';

export function AdminPage() {
  const [activity, setActivity] = useState<AdminActivitySummary | null>(null);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = async () => {
    setLoading(true);
    setError(null);
    try {
      const [act, vers, reps] = await Promise.all([
        fetchAdminActivity(),
        fetchAdminVerifications(),
        fetchAdminReports(),
      ]);
      setActivity(act);
      setVerifications(vers);
      setReports(reps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load moderation queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdmin();
  }, []);

  const handleVerify = async (id: string, action: 'approve' | 'reject') => {
    const updated = await reviewVerification(
      id,
      action,
      action === 'reject' ? 'Insufficient ownership documentation.' : ''
    );
    setVerifications((prev) => prev.map((v) => (v.id === id ? updated : v)));
    void fetchAdminActivity().then(setActivity);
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
    void fetchAdminActivity().then(setActivity);
  };

  return (
    <section className="bhk-stack">
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Moderation &amp; Verification</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
          Review owner verification requests, reported listings/users, and platform freshness.
        </p>
      </div>

      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      {loading ? (
        <div className="bhk-card">
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>Loading admin console...</p>
        </div>
      ) : (
        <>
          {activity && (
            <div className="bhk-shortcut-grid" style={{ marginTop: 0 }}>
              <div className="bhk-card">
                <strong>Listings</strong>
                <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 6 }}>
                  {activity.active_properties} active · {activity.verified_properties} verified ·{' '}
                  {activity.expired_properties} expired
                </div>
              </div>
              <div className="bhk-card">
                <strong>Community &amp; Queue</strong>
                <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 6 }}>
                  {activity.total_users} users · {activity.pending_verifications} pending
                  verifications · {activity.open_reports} open reports
                </div>
              </div>
            </div>
          )}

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
                  <div>
                    <strong>{ver.property_title}</strong> ·{' '}
                    <span className="bhk-tag-warm">{ver.status}</span>
                    <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
                      {ver.requested_by_email} · {ver.verification_type} · {ver.evidence_notes}
                    </div>
                  </div>
                  {ver.status === 'pending' && (
                    <div className="bhk-inline-badges">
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
        </>
      )}
    </section>
  );
}
