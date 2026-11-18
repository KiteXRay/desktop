# Kite desktop: adversarial review

Scope: Go backend (`app.go`, `main.go`, `savefile.go`, `cmd/kite-tunnel`, `internal/*`) and the React frontend (`frontend/src`).
Threat model: a VPN client used to get around censorship and hostile networks. The attackers that matter are:

1. **The network path**, such as public Wi-Fi, an ISP or a national censor, which can see or change unauthenticated traffic.
2. **Other local users and processes** on the same machine.
3. **Whatever can get content into the webview**, because the webview can call Go bindings that launch executables and install updates.

Severity scale: **Critical**, then **High**, **Medium** and **Low**.
Status values:
- **open**: the issue is still in the code.
- **fixed (frontend)**: this branch fixes it.

---

## Critical

### C1. macOS: any local user can get root through the setuid `kite-tunnel --fix-perms` (open)

`cmd/kite-tunnel/main.go:189-206`, `internal/osspecific/root/root_darwin.go:49,77`

On macOS the privilege fix turns `kite-tunnel` into a **setuid-root** binary (`chown root:wheel && chmod 4755`). The binary accepts `--fix-perms <path>`. That flag recursively `chown`s the given path to the caller's real UID, and it runs before any other check:

```go
if *fixPerms != "" {
    uid := os.Getuid()            // the unprivileged caller
    ...
    filepath.Walk(*fixPerms, func(path ...) { os.Chown(path, uid, gid); os.Chmod(...) })
}
```

Any local account can run `/Applications/Kite.app/Contents/MacOS/kite-tunnel --fix-perms /etc` (or `/Library/LaunchDaemons`, `/usr/local/bin`). That account then owns system files and can make itself root, for example by editing `/etc/sudoers.d` or dropping a LaunchDaemon. `filepath.Walk` follows the top-level symlink, and `os.Chown` follows symlinks, so a symlink inside the user's own config directory is enough.

**Fix:** remove the flag from the setuid helper. Repair ownership from the unprivileged app, or restrict the flag in all of these ways:
- Accept only the app's own config directory under the caller's `$HOME`, after `EvalSymlinks`.
- Refuse symlinks.
- Use `Lchown`.
- Never descend outside that root.

In general the helper should drop privileges (`setuid(getuid())`) for every mode that does not need them.

**Related, also open:** the helper is setuid-root on macOS and has `cap_net_admin` (file caps) on Linux, and it is executable by everyone. Any local user can therefore run it with arbitrary values for these flags:
- `--routes`, `--tun-dns` and `--gateway-ip`, which hijack routing and DNS for the whole machine.
- `--clean`, which tears down another user's tunnel.
- `--config`, which reads a JSON file of the caller's choice as root.

**Fix for both:** restrict the helper to a group (`root:kite 4750` / `0750` plus caps). Better still, replace it with a small root daemon that authenticates its client, for example by checking peer credentials on a Unix socket.

---

## High

### H1. Subscriptions are fetched with TLS verification disabled (open)

`internal/subscription/subscription.go:177-183` sets `InsecureSkipVerify: true` for **every** subscription, and `app.go:225` refreshes all subscriptions silently 10 s after every launch. An attacker on the network path, which is exactly the adversary a VPN user faces, can do two things:
- Swap the server list for servers they control, so all of the user's traffic flows through the attacker.
- Read the subscription token from the URL and keep the server list fresh for themselves.

**Fix:** verify certificates by default. Add an explicit per-subscription "allow insecure" opt-in, and pin it when the user turns it on. Also flag plain `http://` subscriptions. The redesigned Add dialog now shows a warning for `http://` URLs, but the backend still accepts them silently.

### H2. Updates can be installed without integrity verification, then run as root (open)

`app.go:1070-1188`, `internal/updater/updater.go:727-760`
- If no checksum asset is found, `expectedSHA` stays empty, verification is **skipped**, and the payload still goes to `pkexec dpkg -i` (Linux) or is executed (Windows installer).
- `InstallUpdate(assetURL, releaseURL)` is a frontend-callable binding. It accepts **any** URL, with no host allow-list and no HTTPS requirement.
- Checksums published in the same GitHub release do not protect against a compromised release or account.

**Fix:**
- Treat a missing or failed verification as a hard failure.
- Sign releases (for example minisign or ed25519) and embed the public key in the app.
- Accept only `https://github.com/<repo>/releases/download/...` and the GitHub objects CDN.
- Ignore the URL passed from the frontend. Use the `latestRelease` the backend already resolved.

### H3. Predictable temp path between verification and root install (open)

`app.go:1108` writes the update to `os.TempDir()/kite_<unix-seconds>_<name>` with `os.Create`, which follows an existing file. That leaves a race window (TOCTOU, time-of-check to time-of-use) between the checksum check and `pkexec dpkg -i`:
1. Another local user pre-creates the predictable path as a world-writable file. On systems without `fs.protected_regular`, the download is written into that attacker-owned file.
2. The attacker swaps the contents after the checksum check passes.
3. `pkexec dpkg -i` then installs the attacker's package.

**Fix:** download into an `os.MkdirTemp` directory (mode 0700) using `O_EXCL`.

### H4. Release notes rendered as unsanitised HTML in a privileged webview (fixed (frontend))

`frontend/src/components/UpdateModal.tsx` (old) passed `marked` output straight into `dangerouslySetInnerHTML`. Its custom link renderer also put `href` and `title` into the markup without escaping. Script in the webview can call these bindings, which together amount to remote code execution:
- `LaunchAppWithProxy` and `LaunchBridgeRule`, which run executables.
- `InstallUpdate`, which installs from any URL.
- `OpenURL`, which accepts any URL scheme.

**Fixed in this branch:**
- Notes go through an allow-list sanitizer (`src/utils/sanitize.ts`).
- Raw HTML, event handlers and non-http(s) links are stripped.
- Links open through `api.openURL` after an http(s) check.
- The dev mock includes an `<img onerror>` payload. It is verified to be neutralised.

### H5. Credentials stored world-readable (open)

`savefile.go:97,499,530` writes the config directory as 0755 and `connections.json` as 0644. The file contains VLESS UUIDs, Trojan/SS passwords, WireGuard private keys and subscription tokens, so any local user or sandboxed process can read them.

**Fix:** use 0700 for the directory and 0600 for files, and repair existing installs on load.

---

## Medium

| ID | Issue | Where | Status |
|---|---|---|---|
| M1 | The subscription response is read with an unbounded `io.ReadAll`, so a hostile or broken endpoint can exhaust memory. Fix: wrap it in `io.LimitReader` (for example 8 MB). | `subscription.go:203` | open |
| M2 | Data race on `App.systemProxyOn`. `SetSystemProxy` writes it without `connectMu`, while it is also read and written from connect, disconnect, wake and mode switch. Run `go test -race` and guard it with the mutex or an `atomic.Bool`. | `app.go:126,1431` | open |
| M3 | Subscription updates are not serialised. The 10 s startup `UpdateAllSubscriptions` can race a manual refresh and create duplicate profiles. Items are matched by **index**, and a skipped invalid link shifts the alignment, so a provider reordering servers moves traffic stats and active state onto the wrong server. Fix: match by host:port:id and add a per-subscription mutex. | `app.go:1777-1871` | open |
| M4 | `GetSubscriptions()` writes to disk as a side effect and overwrites the user's subscription label with `Subscription-<id>` whenever an id can be extracted, so names typed at import are discarded. The frontend has the same fallback in `getSubscriptionGroupName`. | `app.go:1694-1713` | open |
| M5 | `OpenURL` accepts any scheme (`file:`, `smb:`, custom handlers). Fix: allow-list `http` and `https`. | `app.go:740` | open |
| M6 | `SetTunnelMode` reconnects by duplicating `connectInternal` and has drifted from it: it no longer refreshes bypass IPs or tunnel settings. Fix: route both through one function. | `app.go:1297-1418` vs `469-553` | open |
| M7 | `PingAll` is sequential (2.5 s per profile), cannot be cancelled and has no reentrancy guard; the tray and the UI can run two at once. 200 profiles take about 8 minutes. | `app.go:1013` | open (UI now streams per-row results) |
| M8 | There is no kill switch. On a dead tunnel, the watchdog's `handleSystemWakeUp` tears everything down and retries up to 4 times, so traffic goes direct in between. A flaky server causes reconnect loops every ~15 s. | `app.go:1497-1644` | open |
| M9 | `Quit` calls `os.Exit` after 1.5 s even if route cleanup is still running, relying on `ClearStuckNetwork` at the next start. | `app.go:619-651` | open |

## Low and frontend issues (all fixed in this branch)

- **Rules-of-hooks violation.** `UpdateModal` called `useMemo` after an early return. It only worked because it happened to be the single hook. This was the one `oxlint` **error**.
- **Toast timers overlapped.** Timers were never cleared, so an older timer could hide a newer toast early. Errors now stay up for 6 s.
- **Clipboard writes were not awaited** and had no fallback; WebKitGTK can reject `navigator.clipboard`. `utils/clipboard.ts` now falls back to the Wails native clipboard and reports failure honestly.
- **Edit form could save a stale link.** The edit form ran `BuildLinkFromConfig` inside a `setState` updater, which StrictMode calls twice. Async results applied out of order could leave the preview with a stale link. Superseded builds are now discarded.
- **Every row re-rendered on each 1 s stats tick.** `ProfileCard`'s `React.memo` was defeated by inline closures. Callbacks are now stable and take the profile id.
- **Deletions lacked a proper confirmation.** Profile deletion had no confirmation, and subscription deletion used blocking `window.confirm`. Both now use an in-app confirmation dialog.
- **"Ping all" spinners didn't update per row.** Every row spun until the whole batch finished, and the batch then cleared other rows' ping state. Rows now update as each result arrives.
- **Animation classes did nothing.** `animate-in`, `fade-in` and `slide-in-*` come from `tailwindcss-animate`, which is not installed. The new design defines its own keyframes.
- **The chart canvas wasn't redrawn on resize**, so it stretched while idle. It now uses a `ResizeObserver`.
- **The "Notes" button used `window.open`**, which may not work inside the Wails webview. It now goes through `OpenURL`.
- **Unused files were removed:** `PerAppView.tsx`, `ConfigDetails.tsx`, `App.css`, and the Vite template assets.

---

## Redesign notes (what changed in the UI, what did not)

- **Unchanged:** every backend binding and event is used exactly as before. No Go API changed, and the only Go edit is the window background colour in `main.go`. Persisted keys (`kite_compact_mode`, `kite_last_active_id`, snooze and skip update) are unchanged.
- **Layout:** a navigation rail (Profiles / Settings / About) and a persistent connection bar (status, live speed, routing mode, connect). Settings, including Bridge rules, is now a page instead of a modal.
- **Profiles:**
  - A filter field. Drag-reorder is disabled while filtering, because indices are global.
  - Subscription quota and expiry come from `Subscription-Userinfo`.
  - Rows adapt to the pane width.
  - The detail pane shows parameters with secrets masked.
- **Design system:**
  - Semantic tokens in `src/index.css` (`@theme`).
  - Shared primitives in `src/components/ui.tsx`: Button, IconButton, Field, Input, Select, Switch, Segmented, Badge, Modal (Escape closes only the top-most dialog), ConfirmDialog, Toast and PingChip.
- **Dev preview:** run `npm run dev` and open `http://localhost:5173/?mock` to preview the UI in a browser with mocked bindings. The mock is behind `import.meta.env.DEV` and is not part of production bundles; this was checked against `dist/`.
