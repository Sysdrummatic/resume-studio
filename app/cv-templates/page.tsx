import type { Metadata } from "next";
import WorkspaceBreadcrumbs from "../components/workspace-breadcrumbs";
import { getRequestAppI18n } from "../i18n/server";
import { getCurrentActor } from "../lib/auth-server";
import { isAdminRole } from "../lib/rbac";
import { loadSampleResumeData } from "../lib/sample-resume";
import TemplateGallery from "./template-gallery";

export async function generateMetadata(): Promise<Metadata> {
  const { dictionary } = await getRequestAppI18n();
  return { title: dictionary.settings.text["CV templates"], robots: { index: false, follow: false } };
}

export default async function CvTemplatesPage() {
  const [{ dictionary }, actor] = await Promise.all([getRequestAppI18n(), getCurrentActor()]);
  const text = dictionary.settings.text;
  // Public page, not linked from the public site yet. Role only adds content, it never gates the page.
  const isAdmin = Boolean(actor?.emailConfirmed && actor.isActive && isAdminRole(actor.role));
  return (
    <div className="ocv-page">
      {isAdmin && (
        <WorkspaceBreadcrumbs
          current={text["CV templates"]}
          parents={[
            { label: dictionary.dashboard.main.title, href: "/dashboard" },
            { label: text["Admin settings"], href: "/adminsettings" },
          ]}
        />
      )}
      <h1 className="ocv-title">{text["CV templates"]}</h1>
      <TemplateGallery data={await loadSampleResumeData()} showAdminDetails={isAdmin} />
    </div>
  );
}
