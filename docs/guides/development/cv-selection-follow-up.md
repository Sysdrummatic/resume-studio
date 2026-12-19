# CV selection and language linkage follow-up

Disposition of [#206](https://github.com/Sysdrummatic/resume-studio/issues/206)
against current master.

| Original finding | Disposition |
| --- | --- |
| Missing valid summary selection | Keep explicit validation. The owner selects one valid summary in the Saved Version before publishing. Do not silently substitute content they did not choose. See the [selection contract](../../adr/0008-opencv-public-api-and-export-surface.md) and [locale selection tests](../../../tests/preset-selection-locale-clamp.test.mjs). |
| Entry ID generation and duplicate checks | The entry-ID linkage path was replaced by parallel language lists in [#212](https://github.com/Sysdrummatic/resume-studio/pull/212). No fix is needed in the removed path. |
| Cloning in the old linkage module | Superseded with the same removed linkage path. |
| Country header handling | Addressed by [#264](https://github.com/Sysdrummatic/resume-studio/pull/264), integrated in [#270](https://github.com/Sysdrummatic/resume-studio/pull/270). |
| Unused import response field | `skippedCvVersions` is absent from the current response. |

This review covers code and contracts, not actual Saved Versions on production.
