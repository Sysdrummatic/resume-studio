import { useAppI18n } from "./app-i18n-provider";
import { SegmentedControl } from "./design-system/primitives";
import type { ResumeStyleSettings } from "../lib/resume-style";

type Props = {
  value: ResumeStyleSettings["columns"];
  onChange: (columns: ResumeStyleSettings["columns"]) => void;
  className?: string;
};

export function ResumeColumnsControl({ value, onChange, className }: Props) {
  const { dictionary } = useAppI18n();
  const text = dictionary.editor.text;
  return (
    <SegmentedControl
      className={className}
      label={text["CV layout"]}
      value={String(value)}
      options={[
        { value: "1", label: text["One column"] },
        { value: "2", label: text["Two columns"] },
      ]}
      onChange={(next) => onChange(next === "1" ? 1 : 2)}
    />
  );
}
