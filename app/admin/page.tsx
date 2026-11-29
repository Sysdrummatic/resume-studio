import type { Metadata } from "next";
import AdminUsersClient from "./admin-users-client";
import Link from "next/link";
import { requireStaffActor } from "../lib/auth-server";
import { fetchAllProfilesAsService, fetchAuthUsersAsService, fetchPlatformStatsAsService } from "../lib/supabase-http";
import type { AppRole, ProfileRecord } from "../lib/auth-types";
import { hasCapability, isNonStaffRole } from "../lib/rbac";
import { getRequestAppI18n } from "../i18n/server";
import { formatAppMessage } from "../i18n/locale";
import { buttonClassName } from "../components/design-system/primitives";
import "./admin.css";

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

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const { dictionary } = await getRequestAppI18n();
  const text = dictionary.admin.text;
  const actor = await requireStaffActor();
  const canReadAnalytics = hasCapability(actor.role, "admin.analytics.read");
  const canReadAudit = hasCapability(actor.role, "admin.audit.read");
  const [profilesResult, authUsersResult, platformStatsResult] = await Promise.all([
    fetchAllProfilesAsService(),
    fetchAuthUsersAsService(),
    fetchPlatformStatsAsService(),
  ]);

  const emailById = new Map<string, string>();
  (authUsersResult.data?.users || []).forEach((user: { id: string; email?: string | null }) => {
    emailById.set(user.id, user.email || "");
  });

  let initialUsers: UserOverview[] = (profilesResult.data || []).map((profile: ProfileRecord) => ({
    id: profile.id,
    email: emailById.get(profile.id) || "",
    displayName: profile.display_name || "",
    role: profile.role,
    isActive: profile.is_active,
    isTestUser: profile.is_test_user,
    isOcvStaff: profile.is_ocv_staff,
    createdAt: profile.created_at || null,
    // Storage per user isn't in this service-role profile fetch — it comes
    // from get_staff_user_overview() via AdminUsersClient's mount-time
    // refresh (same RPC as every other admin mutation reload).
    storageBytes: 0,
  }));

  if (!hasCapability(actor.role, "admin.users.role_write")) {
    initialUsers = initialUsers.filter((user) => user.id === actor.userId || isNonStaffRole(user.role));
  }

  const platformStats = platformStatsResult.data || {
    total_users: initialUsers.length,
    active_users: initialUsers.filter((user) => user.isActive).length,
    total_resumes: 0,
    total_public_links: 0,
    total_public_views: 0,
    excluded_test_users: 0,
    excluded_staff_users: 0,
  };

  const initialStats = canReadAnalytics
    ? {
        totalUsers: platformStats.total_users,
        activeUsers: platformStats.active_users,
        inactiveUsers: platformStats.total_users - platformStats.active_users,
        totalResumes: platformStats.total_resumes,
        totalPublicLinks: platformStats.total_public_links,
        totalPublicViews: platformStats.total_public_views,
        excludedTestUsers: platformStats.excluded_test_users,
        excludedStaffUsers: platformStats.excluded_staff_users,
      }
    : {
        totalUsers: initialUsers.length,
        activeUsers: initialUsers.filter((user) => user.isActive).length,
        inactiveUsers: initialUsers.filter((user) => !user.isActive).length,
        totalResumes: 0,
        totalPublicLinks: 0,
        totalPublicViews: 0,
        excludedTestUsers: 0,
        excludedStaffUsers: 0,
      };

  return (
    <div className="ocv-page ocv-page--wide">
      <header className="admin-head">
        <div className="ocv-page-head">
          <h1 className="ocv-title">{text["Admin panel"]}</h1>
          <p className="ocv-lead">
            {formatAppMessage(text["Role: {role}. Manage users, roles, activity and account deletion."], { role: actor.role })}
          </p>
        </div>
        {canReadAudit ? (
          <Link href="/admin/audit" className={buttonClassName("secondary")}>
            {text["View Audit Logs"]}
          </Link>
        ) : null}
      </header>
      <AdminUsersClient actorRole={actor.role} initialUsers={initialUsers} initialStats={initialStats} />
    </div>
  );
}
