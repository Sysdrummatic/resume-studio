# Adding a CV template

A template is one CSS file plus one manifest entry. No migration, no dependency.
It can be done on github.com: add the files on a branch and open a PR into the
templates integration branch.

## Where the files are

`app/resume/templates/` holds one CSS file per template, named after its manifest id:
`signal-grid.css`, `atelier-noir.css`, `terminal-stack.css`, and yours. The default
template `sample-two-column` is the base design in `app/resume/resume.css` and has no
file. `_shared-controls.css` carries the responsive and hero rules the three
original templates share; leave it alone. The language switcher and PDF/ATS buttons
are not part of a template: they sit in a toolbar above the CV, in the portal colours. `index.css` lists the imports, and its order
is the cascade order.

1. Copy `app/resume/templates/_starter.css` to `app/resume/templates/<id>.css`
   and rename `my-template` to your id. Keep every selector under
   `.resume-template--<id>`.
2. Add `@import "./<id>.css";` to `app/resume/templates/index.css`.
3. Add an entry to `RESUME_TEMPLATES` in `app/lib/resume-style.ts` with
   `pdfMode: "generated"` and the matching PDF tokens described below. Use
   `pdfMode: "print"` only for a browser-only design. The selectors show
   `name` when `labelKey` is absent.

## LiveCV creation and gallery

The gallery at `/cv-templates`, the LiveCV creation dialog and the editor all read
`RESUME_TEMPLATES`. Keep the same product name in English and Polish unless a
`labelKey` is needed. The dashboard and editor use `switchResumeTemplate`.
When the current accent matches the previous template's default, they switch to the new
palette. A custom accent stays in place. The LiveCV version saves its choice independently
of the master document.

The sample CV at `/resume` has a template carousel (`app/resume/resume-template-preview.tsx`).
Selecting a thumbnail restyles the sample in place and saves nothing; the column switch below it
does the same for the sample and the thumbnail. From 768 px the sample
is the same `A4Sheet` flow sheet as the previews (actual size up to 952 px, scaled below), so
lines break as in the PDF and the template's page background stays inside the sheet. Phones,
the server render and print keep the reflowing HTML CV. From 1440 px the
carousel is fixed beside the CV, so the CV keeps its position. Narrower screens show it
below the CV. Contract: `tests/resume-template-carousel.test.mjs`.

Every template supports one or two columns. The gallery switch previews both layouts
without saving. The editor's Style tab and the LiveCV create/edit dialog save the
choice in `style_settings.columns` (number `1` or `2`). Missing or invalid values
use two columns, including older styles without this field. An empty preset style
still inherits the document style. Changing templates keeps the chosen column count.
Public pages and PDF downloads use the style frozen at publication.

The 17 designs added for #277 share layout rules in `_collection-17.css` and phone
overrides in `_collection-17-mobile.css`. Keep the individual imports between these
two files. Both shared files scope their rules to this collection. Each entry's `design`
object holds the header, type and spacing values in CSS pixels. Update those values
alongside the stylesheet. The manifest's `pdfLayout` sets the sidebar position for
two columns (`two-column` on the right, `two-column-left` on the left). In one column
the contact details lead, followed by the main sections and remaining sidebar content.
In single-column LiveCV, previews and PDFs, fill three equal contact columns from
left to right. Place each value below its label. Keep an incomplete row aligned
to the left and wrap long addresses within their own column.
`_single-column.css` applies this layout across all families. Scope overrides to
`[data-cv-columns="1"]` or `[data-cv-columns="2"]` when they depend on the layout.
The A4 worker and both export routes use the same PDF theme. The public page,
immediate feedback while editing and browser print fallback use CSS.

To check a design, open it in the gallery, then select it when creating a LiveCV.
Check the two-column default. Switch to one column and change the template.
Save, reopen and compare the name, column count and accent. Switch back to two columns.
Try a custom colour and verify that the master document keeps its own style. Repeat in English and Polish and check
the expanded preview at 390 px and desktop width.

## PDF

- `pdfMode: "print"`: the PDF button opens the browser print dialog, so the PDF
  follows the page CSS. Language switcher, badges and the PDF/ATS buttons are
  hidden. The reader chooses "Save as PDF". Available for published CVs only.
- `pdfMode: "generated"`: the react-pdf file (ADR 0014). It does not read CSS.
  It follows the template's structure through `PdfTheme.variant` plus numeric
  tokens set per template in `applyResumeTemplateToTheme` (`app/lib/resume-style.ts`,
  ADR 0027). Multiply CSS pixel lengths by 0.625 to obtain points. All 21 built-in
  templates use this mode. Draft export requires the admin role and the
  `pdf_draft_enabled` flag. Published PDF downloads use the saved style.

The generated PDF is always A4. Browser printing separately scales the desktop CSS
layout at `--resume-max-width` to fit inside the 1cm margins (`zoom: 0.7964`).

In template CSS write narrow-screen rules as `@media screen and (max-width: …)` and
desktop rules as `@media (min-width: …), print`, or they will leak into, or miss,
the PDF. Check the print preview before merging.

## Rules

- Never rename or remove an id: saved CVs store it.
- Editing a template's CSS also changes already published CVs that use it. For a
  larger redesign add a new id (`<id>-v2`).
- No remote `url()` or `@import`; the CSP blocks them.

The saved `liveLinkQr` flag controls all QR codes in preview, LiveCV and PDF. Turning
it off omits the section without changing the saved entries. Treat each requested
size as a maximum and fit the square, including its quiet zone, inside the card.
In single-column A4 layouts, center up to six compact QR cards in one row within the
section's content area. Measure the row by the tallest captioned card. Phones can
wrap the cards for readability and center each row independently.
In two-column layouts, keep the codes stacked in the sidebar.

## Public LiveCV on screen

Render the published snapshot once as continuous HTML, including on desktop and without
JavaScript. Preserve the selected template, accent, content and language. Follow the
template's responsive column rules. Keep the toolbar and all sections in the same
document. A long section must scroll naturally without any gaps for page breaks.

## Document previews

For generated templates, scale the same A4 layout as the PDF at every screen width.
Keep line positions, selected columns and page breaks. The dashboard thumbnail shows
page one. The editor shows HTML while typing and updates the A4 layout after a pause.
If A4 layout fails, the full preview displays a status message above the HTML. The host synchronizes
stylesheet links and style elements with open frames, including changes after initial load.

Concurrent thumbnails share a worker and identical mounted inputs share the result. CSP
permits same-origin workers. After a production build, run `node scripts/qa/check-pdf-traces.mjs`
to check that both serverless PDF routes include the static fonts.

For a new generated template, check that the sheet supports all of its drawing operations
(ADR 0014). Compare the preview with the PDF for identical data, including the first
line on page two. Open the public link and verify all selected jobs appear once in one
continuous section. Check links, long labels, centered QR codes and the right edge of a
coloured header at 1365 px. Resize through 768 and 767 px to 390 px. Only LiveCV should
reflow. Confirm its PDF download still has the same A4 pages.

## Atelier Noir typography

Both renderers use the same static Fraunces TTFs in `public/fonts/` (see Fraunces-OFL.txt).
The 400, 500 and 700 instances were built from this repository's Fraunces-Latin and
Fraunces-LatinExt WOFF2 subsets with fontTools (instantiate each at optical size 16,
then merge the two subsets per weight). Keep the Latin Extended glyphs when updating.
