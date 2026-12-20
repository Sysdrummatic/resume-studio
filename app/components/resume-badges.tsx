type Props = {
  status: "public" | "draft" | null;
  aiGenerated?: boolean;
  labels?: {
    public?: string;
    draft?: string;
    aiGenerated?: string;
  };
};

export default function ResumeBadges({ status, aiGenerated = false, labels = {} }: Props) {
  const statusLabel = status === "public" ? labels.public || "Public" : labels.draft || "Draft";

  if (!status && !aiGenerated) return null;

  return (
    <div className="resume-badges" aria-label="LiveCV">
      {status ? <span className={`resume-badge resume-badge--${status}`}>{statusLabel}</span> : null}
      {aiGenerated ? <span className="resume-badge resume-badge--ai">{labels.aiGenerated || "AI generated"}</span> : null}
    </div>
  );
}
