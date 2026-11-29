"use client";

import { useState } from "react";
import { StatusToast, useStatusToast } from "../../components/status-toast";
import { useAppI18n } from "../../components/app-i18n-provider";
import { formatAppMessage } from "../../i18n/locale";
import { Button, Modal, Panel, Select, TextInput } from "../../components/design-system/primitives";

type AuditLog = {
  id: string;
  actor_user_id: string;
  action: string;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

type Props = {
  initialLogs: AuditLog[];
};

type AuditFilterState = {
  actorUserId: string;
  targetUserId: string;
  action: string;
  actorRole: string;
  dateFrom: string;
  dateTo: string;
};

const EMPTY_FILTERS: AuditFilterState = {
  actorUserId: "",
  targetUserId: "",
  action: "",
  actorRole: "",
  dateFrom: "",
  dateTo: "",
};

function buildQuery(filters: AuditFilterState): string {
  const params = new URLSearchParams();
  if (filters.actorUserId) params.set("actorUserId", filters.actorUserId);
  if (filters.targetUserId) params.set("targetUserId", filters.targetUserId);
  if (filters.action) params.set("action", filters.action);
  if (filters.actorRole) params.set("actorRole", filters.actorRole);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export default function AuditLogsClient({ initialLogs }: Props) {
  const { locale, dictionary } = useAppI18n();
  const text = dictionary.admin.text;
  const [logs, setLogs] = useState<AuditLog[]>(initialLogs);
  const [filters, setFilters] = useState<AuditFilterState>(EMPTY_FILTERS);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast, showToast, closeToast } = useStatusToast();

  async function loadLogs(query = "") {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/admin/audit${query}`, { method: "GET" });
      const payload = (await response.json()) as { error?: string; logs?: AuditLog[] };
      if (!response.ok || payload.error) {
        showToast(payload.error || text["Failed to load audit logs."], "error");
        return;
      }

      setLogs(payload.logs || []);
      setExpandedId(null);
      closeToast();
    } catch {
      showToast(text["Failed to load audit logs."], "error");
    } finally {
      setIsLoading(false);
    }
  }

  async function applyFilters() {
    await loadLogs(buildQuery(filters));
  }

  function updateFilter<Key extends keyof AuditFilterState>(key: Key, value: AuditFilterState[Key]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    void loadLogs();
  }

  const expandedLog = logs.find((item) => item.id === expandedId);

  return (
    <>
      <StatusToast toast={toast} onClose={closeToast} />

      <Panel
        as="section"
        className="admin-filters"
        aria-label={text.Filters}
      >
        <p className="ocv-label admin-filters__head">{text.Filters}</p>
        <TextInput
          label={text["Actor ID"]}
          value={filters.actorUserId}
          onChange={(event) => updateFilter("actorUserId", event.target.value)}
        />
        <TextInput
          label={text["Target User ID"]}
          value={filters.targetUserId}
          onChange={(event) => updateFilter("targetUserId", event.target.value)}
        />
        <TextInput
          label={text["Action Type"]}
          value={filters.action}
          onChange={(event) => updateFilter("action", event.target.value)}
        />
        <Select label={text["Actor Role"]} value={filters.actorRole} onChange={(event) => updateFilter("actorRole", event.target.value)}>
          <option value="">{text.Any}</option>
          <option value="admin">admin</option>
          <option value="manager">manager</option>
          <option value="user">user</option>
          <option value="recruiter">recruiter</option>
        </Select>
        <TextInput
          label={text["Date From"]}
          type="datetime-local"
          value={filters.dateFrom}
          onChange={(event) => updateFilter("dateFrom", event.target.value)}
        />
        <TextInput
          label={text["Date To"]}
          type="datetime-local"
          value={filters.dateTo}
          onChange={(event) => updateFilter("dateTo", event.target.value)}
        />
        <div className="admin-filters__actions">
          <Button variant="primary" size="small" busy={isLoading} onClick={() => void applyFilters()}>
            {isLoading ? text["Loading…"] : text.Apply}
          </Button>
          <Button size="small" disabled={isLoading} onClick={clearFilters}>
            {text.Clear}
          </Button>
        </div>
      </Panel>

      <Panel className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{text.Timestamp}</th>
              <th>{text.Action}</th>
              <th>{text.Actor}</th>
              <th>{text.Role}</th>
              <th>{text.Target}</th>
              <th className="admin-table__right">{text.Metadata}</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-table__empty">
                  {text["No audit logs found."]}
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td className="admin-table__num">{new Date(log.created_at).toLocaleString(locale)}</td>
                  <td className="admin-table__num">{log.action}</td>
                  <td className="admin-table__num">{log.actor_user_id.slice(0, 8)}…</td>
                  <td>{String(log.metadata?.actorRole || "-")}</td>
                  <td className="admin-table__num">{log.target_user_id ? `${log.target_user_id.slice(0, 8)}…` : "-"}</td>
                  <td className="admin-table__right">
                    <Button size="small" variant="quiet" onClick={() => setExpandedId(log.id)}>
                      {text.Inspect}
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Panel>

      <Modal
        open={Boolean(expandedLog)}
        title={formatAppMessage(text["Log Metadata: {id}"], { id: expandedId ?? "" })}
        closeLabel={text.Close}
        onClose={() => setExpandedId(null)}
        footer={
          <Button variant="primary" onClick={() => setExpandedId(null)}>
            {text.Close}
          </Button>
        }
      >
        <pre className="admin-code" tabIndex={0}>
          {JSON.stringify(expandedLog?.metadata, null, 2)}
        </pre>
      </Modal>
    </>
  );
}
