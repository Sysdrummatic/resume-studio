# Test the LiveCV walkthroughs

The Dashboard's **Interactive guides** panel is available after onboarding, and to existing accounts without an onboarding record. The editor also has a replay button. The tours are on demand and don't store completion data.

Use a development or test environment and a fictional Experience Base with two languages and a private LiveCV. Never publish real personal data for this test.

1. **Update the Experience Base.** Start in the Dashboard. The guide opens the editor and points to the language tabs, section navigation (the section selector on a phone), the section form header and the **Save Experience Base** button, which stays disabled while the guide runs. Confirm the layout on desktop and a phone. Finish without changing a field; the guide must not save anything.
2. **Publish a LiveCV.** Start without a selected private version to see the instructions for selecting or creating one. Select the practice draft and restart. In the actual publication dialog, verify the language, link visibility and confirmation steps. End the guide. Publishing should be possible only through the separate **Publish** button.
3. **Change appearance.** Select the draft and launch the guide. Check the template, accent-color and CV layout (one or two columns) steps. Switching the template keeps a custom accent color; only the template's default accent follows the new template. Repeat with an already published fictional version: the final step must explain that **Update LiveCV** changes what visitors see under the existing link. Ending or replaying the guide must not save an edit.
4. Switch the app between English and Polish and test dark and light appearance. In a guide, use Tab and Shift+Tab, go back one step and press Escape. Escape should end the tour without closing the underlying publishing or appearance dialog. No guide should start on its own when visiting the Dashboard or the editor normally.

For an isolated Chromium test with no Supabase dependency:

```sh
npx playwright install chromium
WALKTHROUGH_BROWSER_TEST=1 node --test tests/dashboard-browser.test.mjs
```

The test uses the real workspace components with fictional fixtures and fails if a tour sends a mutation request.
