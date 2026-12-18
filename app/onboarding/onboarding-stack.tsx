import { ONBOARDING_SECTIONS } from "../lib/resume-onboarding";

export function completedSlabs(step: number, finished: boolean): number {
  if (finished) return ONBOARDING_SECTIONS.length;
  return Math.max(0, Math.min(ONBOARDING_SECTIONS.length, step - 2));
}

type Props = { step: number; finished: boolean; published: boolean };

/** Decorative progress: one indigo slab per completed section, all teal once the CV is published. */
export default function OnboardingStack({ step, finished, published }: Props) {
  const count = completedSlabs(step, finished);
  return (
    <div className="onboarding__stack" aria-hidden="true" data-published={published ? "true" : undefined}>
      <div className="onboarding__stack-scene">
        {Array.from({ length: count }, (_, i) => (
          <i key={i} data-slab />
        ))}
      </div>
    </div>
  );
}
