# Adding a CV template

A template is one CSS file plus one manifest entry. No migration, no dependency.
It can be done on github.com: add the files on a branch and open a PR into the
templates integration branch.

1. Copy `app/resume/templates/_starter.css` to `app/resume/templates/<id>.css`
   and rename `my-template` to your id. Keep every selector under
   `.resume-template--<id>`.
2. Add `@import "./<id>.css";` to `app/resume/templates/index.css`.
3. Add an entry to `RESUME_TEMPLATES` in `app/lib/resume-style.ts` with
   `pdfMode: "print"`. `labelKey` can be left out; the selectors show `name`.

## PDF

- `pdfMode: "print"`: the PDF button opens the browser print dialog, so the PDF
  follows the page CSS. Language switcher, badges and the PDF/ATS buttons are
  hidden. The reader chooses "Save as PDF". Available for published CVs only.
- `pdfMode: "generated"`: the react-pdf file (ADR 0014). It does not read CSS.

**Known limitation:** the paper is narrower than the 1024px desktop breakpoint, so
print uses the narrow-screen layout: colours, fonts and decorations carry over,
desktop columns do not. Check the print preview before merging.

## Rules

- Never rename or remove an id: saved CVs store it.
- Editing a template's CSS also changes already published CVs that use it. For a
  larger redesign add a new id (`<id>-v2`).
- No remote `url()` or `@import`; the CSP blocks them.
