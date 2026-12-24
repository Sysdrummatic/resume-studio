# Test the LiveCV walkthroughs

The Dashboard's **Interactive guides** panel is available after onboarding, and to existing accounts without an onboarding record. A persistent help icon in the authenticated header opens an accessible catalogue of eleven guides in two groups. The Dashboard and editor have the same catalogue; the existing quick actions remain. A guide can be replayed anytime in these workspaces. When selecting a guide for the current page, preserve unsaved editor buffers; switching to another page is explicit navigation and preserves the existing unsaved-change warning. The catalogue does not start tours automatically or store completion data. While a tour runs, the user must end it before committing a real mutation.

## Guide catalogue

| Group | Guide | Prerequisite / expected behavior |
| --- | --- | --- |
| Experience Base | Update the Experience Base | Four steps, existing language, form/YAML, save |
| Experience Base | Import an existing CV | Points to the file chooser, explains import review and explicit saving; does not open a file |
| Experience Base | Add a CV language | Explains managing codes/default, translation, parallel structure and saving |
| Experience Base | Recover an earlier Experience Base | Opens history (also on compact screens), distinguishes local draft from revisions; handles empty history |
| LiveCV | Create a tailored LiveCV | Opens a blank version dialog and points to title, one summary, selected entries, style and private save |
| LiveCV | Change appearance | Selected ordinary version; template, color, columns and save/update |
| LiveCV | Publish a LiveCV | Selected private ordinary version; languages, visibility and explicit confirmation |
| LiveCV | Update a published LiveCV | Selected published version; entries, publication locales and deliberate update of existing link |
| LiveCV | Share and download | Selected published version; copy link, public snapshot, PDF and ATS Ready exports |
| LiveCV | Manage a public link | Selected ordinary version; status, menu, withdraw/republish and retain URL |
| LiveCV | Manage the library | Search/filter, selection, settings and deletion warning; handles empty library |

Where a prerequisite is missing, show instructions to select or create the required version, then replay. Never select a different hidden version or trigger save, import, restore, delete, publish or unpublish. Test accounts and onboarding-specific CVs are not ordinary version targets.

Use a development or test environment and a fictional Experience Base with two languages and a private LiveCV. Never publish real personal data for this test.

1. **Update the Experience Base.** Start in the Dashboard. The guide opens the editor and points to the language tabs, section navigation (the section selector on a phone), the section form header and the **Save Experience Base** button, which stays disabled while the guide runs. Confirm the layout on desktop and a phone. Finish without changing a field; the guide must not save anything.
2. **Publish a LiveCV.** Start without a selected private version to see the instructions for selecting or creating one. Select the practice draft and restart. In the actual publication dialog, verify the language, link visibility and confirmation steps. End the guide. Publishing should be possible only through the separate **Publish** button.
3. **Change appearance.** Select the draft and launch the guide. Check the template, accent-color and CV layout (one or two columns) steps. Switching the template keeps a custom accent color; only the template's default accent follows the new template. Repeat with an already published fictional version: the final step must explain that **Update LiveCV** changes what visitors see under the existing link. Ending or replaying the guide must not save an edit.
4. In the persistent header help catalogue, select every new guide. Repeat in PL and EN on desktop and a 390 px phone; also confirm the header fits at 320 px in both pointer modes. Switch between Dashboard and editor using the catalogue and verify the guide opens the correct page, preserving unrelated query parameters; same-page launch must not reload or discard any unsaved fields. Check all steps point at visible targets. Exercise no-version, private-only, no-revision and normal revision fixtures. Use Back, Next, Escape and replay. No tour may issue a mutation request. The preset and publication dialogs also offer contextual help, disabled while saving.
5. Switch the app between English and Polish and test dark and light appearance. In a guide, use Tab and Shift+Tab, go back one step and press Escape. Escape should end the tour without closing the underlying publishing or appearance dialog. No guide should start on its own when visiting the Dashboard or the editor normally.

For an isolated Chromium test with no Supabase dependency:

```sh
npx playwright install chromium
WALKTHROUGH_BROWSER_TEST=1 node --test tests/dashboard-browser.test.mjs
```

The test uses the real workspace components with fictional fixtures and fails if a tour sends a mutation request.
