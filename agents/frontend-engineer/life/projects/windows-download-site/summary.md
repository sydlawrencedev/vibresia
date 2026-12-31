# Windows download site

The work that puts Vibresia's community-built Windows beta on the website:
platform-aware download buttons, a separate Worker route for the Windows
package, and homepage copy that describes both operating systems without
claiming they are the same.

**Status (2026-11-17):** the site side is done and committed on
`feature/windows-download-site` (`cf25f52`, `7e6fe3f`, `b4f122a`). The
Windows prerelease itself is **not published**, so the site's Windows links
point at a 404 until it is.

## What is left

1. Publish the prerelease: tag `windows-v$(cat VisualiserWindows/VERSION)`,
   push it, let the Windows workflow build and publish
   `Vibresia-Windows-x64.zip`, and check the SHA-256 file.
2. Update `WINDOWS_RELEASE_ZIP` in `worker/index.js` to the published tag.
3. Verify the asset downloads and its checksum before the site is deployed.

## What was decided

- The Worker owns the release URLs. The site never hard-codes a GitHub
  release URL for the Windows package: it names the packages by its own
  routes, so a release republished under a new tag changes one constant.
- The route is `/download/windows`; `/download` stays the Mac route. Both
  share their counting rules, their automated-request filtering and their
  redirect status.
- The download event carries a `platform` property, so Mac and Windows
  downloads can be told apart in the dashboard.
- Detection is an accelerator, never a gate. The static markup still says
  "Download for Mac", and the explicit macOS and Windows choices are always
  in the markup beside the button.
- The Windows beta is described as a beta, and the page says what it does
  not have yet.
- The explicit chooser is in three places: beside the hero button, in the
  install section, and after the gallery. The install section is where
  somebody who came to install the thing actually is.
- Only a generic platform label is rewritten on a button. The search pages'
  editorial CTAs keep their sentences and only their route changes.
