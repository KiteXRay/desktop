## Kite v1.6.0

### 🎨 New interface
- **Redesigned app**: a sidebar for Profiles, Settings and About, plus a connection bar that always shows your status, live speed, routing mode and the Connect button.
- **Settings is now a full page**: General, Tunnel, Proxy and Bridge rules are tabs instead of a pop-up window.
- **Profiles**:
  - Search profiles by name, host or protocol.
  - Subscriptions show quota used and expiry date.
  - Ping results appear row by row as they arrive.
  - The details pane lists connection parameters, with secrets hidden until you reveal them.
- **Safer actions**: deleting a profile or subscription now asks for confirmation.
- **Fixes**:
  - A blank rectangle no longer appears while scrolling on Linux.
  - Copy to clipboard is more reliable.
  - Notifications no longer disappear too early.

### 🔒 Security
- **macOS**: closed a local privilege escalation in the `kite-tunnel` helper (`--fix-perms` now only touches Kite's own config folder).
- **Subscriptions**: TLS certificates are now verified, and the subscription response is capped at 8 MB. Subscriptions served with a self-signed or invalid certificate will no longer update until the provider fixes its certificate.
- **Updates**:
  - An update is only installed if its SHA-256 checksum is available and matches.
  - Updates are only downloaded from this project's GitHub releases, into a private temporary folder.
- **Saved profiles**: the config folder and `connections.json` are now readable only by your user. Existing files are tightened automatically.
- **Links**: release notes are sanitised before display, and only http/https links can be opened.
