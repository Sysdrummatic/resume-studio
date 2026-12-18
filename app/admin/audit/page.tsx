import type { Metadata } from "next";
import { requireStaffActor } from "../../lib/auth-server";
import { hasCapability } from "../../lib/rbac";
import { queryTable } from "../../lib/supabase-http";
import AuditLogsClient from "./audit-logs-client";
import { getRequestAppI18n } from "../../i18n/server";
import { Panel } from "../../components/design-system/primitives";
import "../admin.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type AuditLog = {
  id: string;
  actor_user_id: string;
  action: string;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

type ContentSafetyFlag = {
  id: string;
  user_id: string;
  document_id: string | null;
  locale: string | null;
  rule: string;
  match_hash: string;
  source: string;
  created_at: string;
};

export default async function AuditLogsPage() {
  const { locale, dictionary } = await getRequestAppI18n();
  const text = dictionary.admin.text;
  const actor = await requireStaffActor();

  if (!hasCapability(actor.role, "admin.audit.read")) {
    return null;
  }

  const [logsResult, contentSafetyFlagsResult] = await Promise.all([
    queryTable<AuditLog>({
      table: "admin_audit_logs",
      select: "id,actor_user_id,action,target_user_id,metadata,created_at",
      accessToken: actor.accessToken,
      query: "order=created_at.desc&limit=100",
    }),
    queryTable<ContentSafetyFlag>({
      table: "content_safety_flags",
      select: "id,user_id,document_id,locale,rule,match_hash,source,created_at",
      accessToken: actor.accessToken,
      query: "order=created_at.desc&limit=50",
    }),
  ]);

  const contentSafetyFlags = contentSafetyFlagsResult.data || [];

  return (
    <div className="ocv-page ocv-page--wide">
      <header className="admin-head">
        <div className="ocv-page-head">
          <h1 className="ocv-title">{text["Audit Log Explorer"]}</h1>
          <p className="ocv-lead">{text["Monitor administrative actions with metadata-only filters and inspection tools."]}</p>
        </div>
      </header>

      <AuditLogsClient initialLogs={logsResult.data || []} />

      <Panel as="section" className="admin-section" aria-labelledby="content-safety-flags">
        <div className="ocv-page-head">
          <h2 id="content-safety-flags" className="ocv-heading">
            {text["Content Safety Flags"]}
          </h2>
          <p className="ocv-meta">{text["Content safety explanation"]}</p>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{text.Timestamp}</th>
                <th>{text.User}</th>
                <th>{text.Locale}</th>
                <th>{text.Rule}</th>
                <th>{text["Match Hash"]}</th>
              </tr>
            </thead>
            <tbody>
              {contentSafetyFlags.length === 0 ? (
                <tr>
                  <td colSpan={5} className="admin-table__empty">
                    {text["No content safety flags recorded."]}
                  </td>
                </tr>
              ) : (
                contentSafetyFlags.map((flag) => (
                  <tr key={flag.id}>
                    <td className="admin-table__num">{new Date(flag.created_at).toLocaleString(locale)}</td>
                    <td className="admin-table__num">{flag.user_id.slice(0, 8)}…</td>
                    <td>{flag.locale || "-"}</td>
                    <td className="admin-table__num">{flag.rule}</td>
                    <td className="admin-table__hash">{flag.match_hash}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
