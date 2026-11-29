# Security Policy

## Supported Versions

Only the latest release on the `main` branch is actively maintained.

| Version | Supported |
| ------- | --------- |
| 1.4.x   | Yes       |
| < 1.4.0 | No        |

## Security Model and Boundaries

`YT Music // system24` is a local-only Manifest V3 browser theme extension built around least-privilege defaults:

- **Host scope:** Content scripts match only `https://music.youtube.com/*`. No other sites are accessed.
- **Permissions:** Uses only `storage` (`chrome.storage.local`) to store appearance and layout preferences on the local device. There are no `host_permissions`, `optional_permissions`, background service workers, `web_accessible_resources`, or `externally_connectable` entries.
- **Zero network activity:** The extension makes no `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, or `EventSource` calls, loads no remote scripts, stylesheets, or fonts, and collects no telemetry or account data.
- **Safe DOM handling:** Scripts do not use `eval`, `new Function`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`. External links in the popup set `rel="noopener noreferrer"`.
- **Message validation:** Runtime messages in `extension/media.js` validate the message payload and verify `sender.id` matches the extension's own `chrome.runtime.id`.
- **Automated checks:** Run `node scripts/verify.mjs` from the repository root to verify manifest boundaries, static security invariants, offline CSS self-containment, preference normalization, and runtime behavior.

## Reporting a Vulnerability

If you discover a security issue (such as a permission boundary flaw, unsafe DOM sink, or unintended data exposure), please **do not** open a public GitHub issue.

Instead, report it privately using GitHub's **Security → Advisories → Report a vulnerability** workflow on this repository. Include:

- A clear description of the issue and affected file(s)
- Steps to reproduce or a minimal proof of concept
- Browser and extension version

Reports will be reviewed and addressed before public disclosure.
