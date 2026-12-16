# Verify notes: Remote Cockpit

For the `ui:verify` skill (clement75000/Claude-Skills): capture the running web app (mock A32NX) in
a real browser.

1. Put a throwaway spec in `apps/web/e2e/` (testDir is fixed there). Use `pairDevice(page)` from
   `./fixtures`, then `page.goto(<route>)` and `page.screenshot({ path, fullPage: true })`. Write
   screenshots outside the repo (scratchpad).
2. Run on isolated servers so the API mock and Vite start fresh:
   `cd apps/web && E2E_WEB_PORT=5183 E2E_API_PORT=4390 npx playwright test <spec> --project tablet-landscape`
   (projects: `tablet-landscape` 1180×820, `tablet-portrait` 820×1180; `setViewportSize` for
   others).
3. Delete the spec and `apps/web/test-results` afterwards.

Gotchas

- Flight-deck system pages live under `/aircraft/<page>` (`overhead`, `engines`, `controls`,
  `lighting`, `cabin`); FCU/EFIS/radio under `/flight/<page>`.
- The mock runs `RC_MOCK_SCENARIO=ground`; a "CHECKLIST DUE" toast covers the bottom-right corner.
