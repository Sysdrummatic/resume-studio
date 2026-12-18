"use client";

import { useEffect, useMemo, useState } from "react";
import { StatusToast, useStatusToast } from "../components/status-toast";
import { APP_ROLES, type AppRole } from "../lib/auth-types";
import { hasCapability, isNonStaffRole, isStaffRole } from "../lib/rbac";
import { useAppI18n } from "../components/app-i18n-provider";
import { formatAppMessage } from "../i18n/locale";
import { Button, Modal, Panel, StatePill } from "../components/design-system/primitives";

type UserOverview = {
  id: string;
  email: string;
  displayName: string;
  role: AppRole;
  isActive: boolean;
  isTestUser: boolean;
  isOcvStaff: boolean;
  createdAt: string | null;
  storageBytes: number;
};

function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type PlatformStatsView = {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  totalResumes: number;
  totalPublicLinks: number;
  totalPublicViews: number;
  excludedTestUsers: number;
  excludedStaffUsers: number;
};

type ApiState = {
  users: UserOverview[];
  actorRole: AppRole;
  stats: PlatformStatsView | null;
};

type Props = {
  actorRole: AppRole;
  initialUsers: UserOverview[];
  initialStats: PlatformStatsView;
};

function canRoleBeAssignedByManager(role: AppRole): boolean {
  return isNonStaffRole(role);
}

export default function AdminUsersClient({ actorRole, initialUsers, initialStats }: Props) {
  const { locale, dictionary } = useAppI18n();
  const text = dictionary.admin.text;
  const [state, setState] = useState<ApiState>({
    users: initialUsers,
    actorRole,
    stats: initialStats,
  });
  const { toast, showToast, closeToast } = useStatusToast();
  const [busyUserId, setBusyUserId] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState("");

  // Initial SSR props don't include storage_bytes (that's computed by the
  // get_staff_user_overview RPC, not the service-role profile fetch on the
  // server page) - refresh once on mount to pick it up.
  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadUsers() {
    const response = await fetch("/api/admin/users", { method: "GET" });
    const payload = (await response.json()) as {
      error?: string;
      users?: UserOverview[];
      actor?: { role?: AppRole };
      stats?: ApiState["stats"];
    };

    if (!response.ok || payload.error) {
      showToast(payload.error || text["Failed to load users."], "error");
      return;
    }

    setState({
      users: payload.users || [],
      actorRole: payload.actor?.role || actorRole,
      stats: payload.stats || null,
    });
    closeToast();
  }

  const roleOptions = useMemo(() => {
    if (hasCapability(state.actorRole, "admin.users.role_write")) {
      return APP_ROLES;
    }
    return APP_ROLES.filter((role) => canRoleBeAssignedByManager(role));
  }, [state.actorRole]);

  async function handleRoleChange(userId: string, role: AppRole) {
    setBusyUserId(userId);
    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) {
      showToast(payload.error || text["Role update failed."], "error");
      setBusyUserId("");
      return;
    }
    await loadUsers();
    showToast(text["Role updated."]);
    setBusyUserId("");
  }

  async function handleActiveToggle(userId: string, nextState: boolean) {
    setBusyUserId(userId);
    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextState }),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) {
      showToast(payload.error || text["Status update failed."], "error");
      setBusyUserId("");
      return;
    }
    await loadUsers();
    showToast(text["Account status updated."]);
    setBusyUserId("");
  }

  async function handleFlagToggle(userId: string, flag: "isTestUser" | "isOcvStaff", nextState: boolean) {
    setBusyUserId(userId);
    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [flag]: nextState }),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) {
      showToast(payload.error || text["Flag update failed."], "error");
      setBusyUserId("");
      return;
    }
    await loadUsers();
    showToast(text["User flag updated."]);
    setBusyUserId("");
  }

  async function handleDeleteUser(userId: string) {
    setDeleteTargetId("");
    setBusyUserId(userId);
    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) {
      showToast(payload.error || text["Delete failed."], "error");
      setBusyUserId("");
      return;
    }
    await loadUsers();
    showToast(text["User deleted."], "error");
    setBusyUserId("");
  }

  const deleteTarget = state.users.find((user) => user.id === deleteTargetId);

  return (
    <>
      <StatusToast toast={toast} onClose={closeToast} />

      {state.stats && (
        <dl className="admin-stats">
          <div>
            <dt>{text.Users}</dt>
            <dd className="admin-stats__value">{state.stats.totalUsers}</dd>
            <dd className="admin-stats__note">
              {formatAppMessage(text["{total} total ({active} active)"], { total: state.stats.totalUsers, active: state.stats.activeUsers })}
              {state.stats.excludedTestUsers + state.stats.excludedStaffUsers > 0
                ? ` · ${formatAppMessage(text["excluded: {test} test, {staff} staff"], { test: state.stats.excludedTestUsers, staff: state.stats.excludedStaffUsers })}`
                : ""}
            </dd>
          </div>
          <div>
            <dt>{text.Resumes}</dt>
            <dd className="admin-stats__value">{state.stats.totalResumes}</dd>
          </div>
          <div>
            <dt>{text["Public Links"]}</dt>
            <dd className="admin-stats__value">{state.stats.totalPublicLinks}</dd>
          </div>
          <div>
            <dt>{text["Public Views"]}</dt>
            <dd className="admin-stats__value">{state.stats.totalPublicViews}</dd>
          </div>
        </dl>
      )}

      <Panel className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{text.Email}</th>
              <th>{text["Display name"]}</th>
              <th>{text.Role}</th>
              <th>{text.Status}</th>
              <th>{text["Test user"]}</th>
              <th>{text["OCV Staff"]}</th>
              {text.Storage ? <th>{text.Storage}</th> : <th>Storage</th>}
              <th>{text.Created}</th>
              <th>{text.Actions}</th>
            </tr>
          </thead>
          <tbody>
            {state.users.map((user) => {
              const disableRoleInput =
                busyUserId === user.id ||
                (!hasCapability(state.actorRole, "admin.users.role_write") && isStaffRole(user.role));
              const disableDelete =
                busyUserId === user.id ||
                (!hasCapability(state.actorRole, "admin.users.role_write") && isStaffRole(user.role));
              const availableRoles = roleOptions.includes(user.role) ? roleOptions : [user.role, ...roleOptions];

              return (
                <tr key={user.id}>
                  <td>{user.email || "-"}</td>
                  <td>{user.displayName || "-"}</td>
                  <td>
                    <select
                      className="ocv-input"
                      aria-label={text.Role}
                      value={user.role}
                      disabled={disableRoleInput}
                      onChange={(event) => handleRoleChange(user.id, event.target.value as AppRole)}
                    >
                      {availableRoles.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span className="admin-status">
                      <StatePill state={user.isActive ? "ok" : "changes"}>{user.isActive ? text.Active : text.Inactive}</StatePill>
                      <Button
                        size="small"
                        variant="quiet"
                        disabled={busyUserId === user.id}
                        onClick={() => handleActiveToggle(user.id, !user.isActive)}
                      >
                        {user.isActive ? text.Deactivate : text.Activate}
                      </Button>
                    </span>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={text["Test user"]}
                      checked={user.isTestUser}
                      disabled={disableRoleInput}
                      onChange={(event) => handleFlagToggle(user.id, "isTestUser", event.target.checked)}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={text["OCV Staff"]}
                      checked={user.isOcvStaff}
                      disabled={disableRoleInput}
                      onChange={(event) => handleFlagToggle(user.id, "isOcvStaff", event.target.checked)}
                    />
                  </td>
                  <td className="admin-table__num">{formatStorageBytes(user.storageBytes)}</td>
                  <td>{user.createdAt ? new Date(user.createdAt).toLocaleDateString(locale) : "-"}</td>
                  <td>
                    <Button size="small" variant="danger" disabled={disableDelete} onClick={() => setDeleteTargetId(user.id)}>
                      {text.Delete}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>

      <Modal
        open={Boolean(deleteTarget)}
        size="small"
        title={text.Delete}
        closeLabel={text.Close}
        onClose={() => setDeleteTargetId("")}
        footer={
          <>
            <Button onClick={() => setDeleteTargetId("")}>{text.Cancel}</Button>
            <Button variant="danger" onClick={() => deleteTarget && void handleDeleteUser(deleteTarget.id)}>
              {text.Delete}
            </Button>
          </>
        }
      >
        <p>{text["Delete this user account? This operation removes auth access."]}</p>
      </Modal>
    </>
  );
}
