# TDTU WiFi Auto-Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 3rd independent **WiFi** tab and FortiGate captive-portal auto-login (`*.tdtu.edu.vn`, including `wifilib.tdtu.edu.vn:1003/fgtauth?...`) to the StayTDTU Chrome extension.

**Architecture:** Extend `content.js` with a self-contained `handleWifi(data, currentUrl)` flow that detects FortiGate's User Account login form (`#inputUsername`, `#inputPassword`, `input[name="magic"]`), resolves either standalone WiFi or Portal credentials, and applies auth-error + `sessionStorage` anti-loop guards. Extend `popup.html` and `popup.js` with a 3rd green-accented **WiFi** tab (`#tabWifi` / `#settingsWifi`), collapsible credentials controlled by `wifiUsePortalAccount`, and independent `isWifiActive` pausing. Verify all behavior with zero-dependency `node --test` suites running the unmodified browser scripts inside `vm` sandboxes.

**Tech Stack:** Chrome Manifest V3, Vanilla HTML/CSS/JavaScript, Node.js `node:test` + `node:vm` (test runner only; zero runtime dependencies).

**Spec:** [docs/superpowers/specs/2026-12-22-wifi-auto-login-design.md](file:///c:/Users/DasTar/Documents/GitHub/StayTDTU/docs/superpowers/specs/2026-12-22-wifi-auto-login-design.md)

## Global Constraints

- Chrome Manifest V3 extension using vanilla HTML/CSS/JS with zero build step and zero runtime dependencies.
- Keep `manifest.json` `host_permissions` and `content_scripts.matches` on `*://*.tdtu.edu.vn/*` (do not add broader host permissions).
- Keep extension `name` (`"TDTU Two-in-One Optimizer"`) unchanged; update `description` to mention WiFi.
- Keep popup width at `300px` with 3 evenly distributed tabs (`Portal`, `E-Learning`, `WiFi`).
- Preserve all existing Portal and E-Learning `chrome.storage.local` keys and behavior without regression.
- **Git constraint:** The repository currently has an unfinished interactive `git rebase` on `main`. Do **not** run `git commit` or modify git history during implementation; leave edits cleanly in the working tree for the user to commit after finishing their rebase.

## Review Focus

1. **Corrupt or blocked `sessionStorage` on the captive portal** (invalid JSON or `SecurityError` on `getItem`/`setItem`) — `handleWifi` must not throw and must still complete auto-login.
2. **FortiGate failure returning a new `magic` token within seconds, or returning error text after >15s** — the 15s cooldown must block immediate re-submit even if `magic` changes, and failure text in `document.body.innerText` (`authentication failed`, `login failed`, `invalid`, `incorrect`, `sai mật khẩu`, `sai tài khoản`, `thất bại`) must block submission without false-matching normal page text (including `<script>` text like `"valid"`).
3. **Empty / whitespace-only credentials (including `wifiUsePortalAccount: true` when Portal credentials are blank), or passwords with leading/trailing spaces** — blank credentials must abort without touching inputs or `sessionStorage`; non-blank passwords must be filled verbatim without trimming.
4. **Non-WiFi `*.tdtu.edu.vn` pages (`stdportal.tdtu.edu.vn`, `elearning.tdtu.edu.vn`, `lichhoc-lichthi.tdtu.edu.vn`, and regular `tdtu.edu.vn` pages without `/fgtauth`, `wifi` hostname, or `input[name="magic"]`)** — `handleWifi` must not run or leave a 10s polling interval running.
5. **Initial load & toggle isolation in `popup.js`** — loading `wifiUsePortalAccount: true` must immediately collapse `#wifiCredentials`, missing `isWifiActive` must default to ON (`true`), and toggling `isWifiActive` must not alter `isPortalActive` or `isElearnActive`.

---

## File Structure

- **Modify:** `content.js` — add `handleWifi(data, currentUrl)`, FortiGate detection/anti-loop helpers, and WiFi storage key dispatch.
- **Modify:** `popup.html` — add `.wifi-tab`, `.btn-wifi`, `.collapsible-fields` styles, `#tabWifi`, and `#settingsWifi` panel.
- **Modify:** `popup.js` — wire 3-tab switching, `isWifiActive` toggle, `wifiUsePortalAccount` collapse toggle, and WiFi input persistence.
- **Modify:** `manifest.json` — update `description` to mention WiFi.
- **Modify:** `README.md` — document the new WiFi Auto-Login tab and features.
- **Create:** `tests/content-wifi.test.js` — unit/integration tests for `content.js` WiFi behavior and edge cases.
- **Create:** `tests/popup-wifi.test.js` — unit/integration tests for `popup.html` + `popup.js` 3-tab behavior and state.
- **Create:** `tests/manifest.test.js` — manifest validation tests.

---

### Task 1: WiFi Auto-Login Logic in `content.js`

**Files:**
- Modify: `content.js:1-195`
- Test: `tests/content-wifi.test.js`

**Interfaces:**
- Consumes: `chrome.storage.local` keys `isWifiActive`, `wifiUsePortalAccount`, `wifiUsername`, `wifiPassword`, `wifiAutoLogin`, `portalMssv`, `portalPassword`; existing `triggerInputEvents(element, value)`.
- Produces:
  - Constants in `content.js`: `WIFI_ATTEMPT_STORAGE_KEY = 'staytdtu_wifi_last_attempt'`, `WIFI_RETRY_COOLDOWN_MS = 15000`, `WIFI_SUBMIT_DELAY_MS = 300`.
  - Functions in `content.js`:
    - `resolveWifiCredentials(data) -> { username: string, password: string } | null`
    - `hasWifiAuthFailure(bodyText: string) -> boolean`
    - `canAttemptWifiLogin(magic: string, now?: number) -> boolean`
    - `recordWifiAttempt(magic: string, now?: number) -> void`
    - `handleWifi(data, currentUrl) -> void`

- [ ] **Step 1: Write the failing test suite `tests/content-wifi.test.js`**

Create `tests/content-wifi.test.js` using `node:test`, `node:assert/strict`, `node:fs`, and `node:vm` with a lightweight FortiGate DOM harness modeling the exact `#signup` + `#login` forms from `https://wifilib.tdtu.edu.vn:1003/fgtauth?02081a9f77a3037c` (including `inputUsername`, `inputPassword`, hidden `magic`, hidden `4Tredir`, `#signup form button[type="submit"]`, and `#login #signin_code`). Include these test cases:
- `auto-fills and submits standalone WiFi credentials on wifilib.tdtu.edu.vn:1003/fgtauth` — asserts `inputUsername.value === '52200001'`, `inputPassword.value === '  secret  '` (verbatim spaces preserved), `input` & `change` events fired, `#signup` submit button clicked (not `#signin_code`), and `sessionStorage` records `{ magic: '02081a9f77a3037c', ts }`.
- `uses portalMssv and portalPassword when wifiUsePortalAccount is true` — asserts Portal credentials are used even if `wifiUsername`/`wifiPassword` differ.
- `works on other *.tdtu.edu.vn FortiGate WiFi subdomains (e.g. wifi.tdtu.edu.vn:1003/fgtauth)` — asserts submission succeeds.
- `does not submit when isWifiActive is false or wifiAutoLogin is false` — asserts zero clicks and empty inputs.
- `does not submit when credentials are empty or whitespace-only (both standalone and Use Portal Account modes)` — asserts zero clicks and no `sessionStorage` write.
- `aborts when same magic token was already attempted` — pre-seeds `staytdtu_wifi_last_attempt` with same `magic` (even if `ts` is 60s old); asserts zero clicks.
- `aborts when a different magic token arrives within 15s cooldown` — pre-seeds `staytdtu_wifi_last_attempt` with old `magic` and `ts = now - 5000`; asserts zero clicks.
- `allows retry when magic changed and >15s have elapsed` — pre-seeds old `magic` with `ts = now - 20000`; asserts submit proceeds.
- `aborts when document.body.innerText shows auth failure messages (e.g. "Authentication failed", "Sai mật khẩu")` — asserts zero clicks; also verifies normal page text (`"Please login with Lecturer..."`) does NOT false-trigger.
- `survives corrupt JSON or throwing sessionStorage without crashing` — asserts submit still succeeds when `sessionStorage.getItem` returns `'not-json'` or throws `SecurityError`.
- `never runs or starts polling on Portal, E-Learning, TKB, or plain tdtu.edu.vn pages` — asserts `setInterval` is NOT called for WiFi on `https://tdtu.edu.vn/` and `handleWifi` is skipped on `stdportal.tdtu.edu.vn`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/content-wifi.test.js`
Expected: FAIL (WiFi handler not implemented yet; submit click count 0 !== 1).

- [ ] **Step 3: Implement WiFi helpers, `handleWifi`, and host dispatch in `content.js`**

In `content.js`:
1. Add constants `WIFI_ATTEMPT_STORAGE_KEY = 'staytdtu_wifi_last_attempt'`, `WIFI_RETRY_COOLDOWN_MS = 15000`, `WIFI_SUBMIT_DELAY_MS = 300`, and `WIFI_FAILURE_PATTERNS` (`['authentication failed', 'login failed', 'invalid', 'incorrect', 'sai mật khẩu', 'sai tài khoản', 'đăng nhập thất bại', 'thất bại']`).
2. Implement `resolveWifiCredentials(data)`: picks `(data.portalMssv, data.portalPassword)` if `data.wifiUsePortalAccount` is truthy else `(data.wifiUsername, data.wifiPassword)`; trims username only, checks `username` and `password.trim()` are both non-empty; returns `{ username, password }` or `null`.
3. Implement `hasWifiAuthFailure(bodyText)`: case-insensitive substring check against `WIFI_FAILURE_PATTERNS` on `bodyText || ''`.
4. Implement `canAttemptWifiLogin(magic, now = Date.now())` and `recordWifiAttempt(magic, now = Date.now())`: wrap `sessionStorage` access + `JSON.parse` in `try/catch`; deny if `record.magic && record.magic === magic` OR `typeof record.ts === 'number' && (now - record.ts) < WIFI_RETRY_COOLDOWN_MS`.
5. Implement `handleWifi(data, currentUrl)`:
   - Return early if `!data.wifiAutoLogin`.
   - Resolve credentials via `resolveWifiCredentials(data)`; return early if `null`.
   - Skip polling unless page looks like a FortiGate WiFi portal (`currentUrl.includes('/fgtauth') || window.location.hostname.toLowerCase().includes('wifi') || Boolean(document.querySelector('input[name="magic"]'))`).
   - Check `trySubmit()` immediately (and if not yet in DOM, poll every `300ms` up to `33` attempts):
     - Locate `userField = document.getElementById('inputUsername')`, `passField = document.getElementById('inputPassword')`, `form = userField && userField.closest('form')`, `magicField = form && form.querySelector('input[name="magic"]')`, `loginBtn = form && form.querySelector('button[type="submit"], input[type="submit"]')`.
     - If all present, stop polling; abort if `hasWifiAuthFailure(document.body && document.body.innerText)` or `!canAttemptWifiLogin(magicField.value || '')`.
     - Call `recordWifiAttempt(magicField.value || '')`, `triggerInputEvents(userField, creds.username)`, `triggerInputEvents(passField, creds.password)`, then `setTimeout(() => loginBtn.click(), WIFI_SUBMIT_DELAY_MS)`.
6. Update `chrome.storage.local.get([...])` at the bottom of `content.js` to also request `'isWifiActive'`, `'wifiUsePortalAccount'`, `'wifiUsername'`, `'wifiPassword'`, `'wifiAutoLogin'`, compute `const wifiActive = data.isWifiActive !== false;`, and call `handleWifi(data, currentUrl)` when `wifiActive && (hostname === 'tdtu.edu.vn' || hostname.endsWith('.tdtu.edu.vn')) && !hostname.includes(PORTAL_HOSTNAME) && !hostname.includes(TKB_HOSTNAME) && !hostname.includes(ELEARN_HOSTNAME)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/content-wifi.test.js`
Expected: PASS (all tests green).

---

### Task 2: WiFi Tab UI & State in `popup.html` and `popup.js`

**Files:**
- Modify: `popup.html:56-308`
- Modify: `popup.js:1-122`
- Test: `tests/popup-wifi.test.js`

**Interfaces:**
- Consumes: `chrome.storage.local` keys from Task 1 (`isWifiActive`, `wifiUsePortalAccount`, `wifiUsername`, `wifiPassword`, `wifiAutoLogin`).
- Produces:
  - DOM IDs in `popup.html`: `#tabWifi`, `#settingsWifi`, `#wifiUsePortalAccount`, `#wifiCredentials`, `#wifiUsername`, `#wifiPassword`, `#wifiAutoLogin`.
  - CSS classes in `popup.html`: `.tab.active.wifi-tab`, `.btn-wifi` (`#2e7d32` / hover `#1b5e20`), `.collapsible-fields` / `.collapsible-fields.expanded`.
  - Popup tab state in `popup.js`: `currentTab` supports `'portal' | 'elearn' | 'wifi'`; `isWifiActive` defaults to `true` when `undefined`; toggle button text `'WiFi: ON (Click to Pause)'` / `'WiFi: PAUSED (Click to Start)'`.

- [ ] **Step 1: Write the failing test suite `tests/popup-wifi.test.js`**

Create `tests/popup-wifi.test.js` using `node:test`, `node:assert/strict`, `node:fs`, and `node:vm`:
- Parse `popup.html` to verify required elements and classes exist (`#tabWifi`, `#settingsWifi`, `#wifiUsePortalAccount`, `#wifiCredentials`, `#wifiUsername`, `#wifiPassword`, `#wifiAutoLogin`, `.wifi-tab`, `.btn-wifi`, `#2e7d32`).
- Run `popup.js` in a `vm` sandbox wired to mock elements for all Portal, E-Learning, and WiFi controls and mock `chrome.storage.local`. Include these test cases:
  - `switches cleanly among Portal, E-Learning, and WiFi tabs` — clicking `#tabWifi` sets active only on `#tabWifi` & `#settingsWifi`, sets `saveBtn.className = 'btn-wifi'`, updates toggle button to `'WiFi: ON (Click to Pause)'` with `btn-wifi`; switching back to Portal/E-Learning clears `#tabWifi`/`#settingsWifi`.
  - `defaults isWifiActive to true when missing in storage and toggles independently` — clicking `#toggleExtBtn` on WiFi tab saves `{ isWifiActive: false }`, updates text to `'WiFi: PAUSED (Click to Start)'` and class `'btn-dark'`, and leaves `isPortalActive` & `isElearnActive` untouched.
  - `collapses #wifiCredentials when wifiUsePortalAccount is loaded as true and expands when unchecked` — asserts `.expanded` class is removed on initial load when `wifiUsePortalAccount: true`, and added when toggled to `false` (and vice versa).
  - `saves all WiFi settings alongside Portal and E-Learning settings on Save Settings click` — asserts `chrome.storage.local.set` receives `wifiUsePortalAccount`, `wifiUsername`, `wifiPassword`, `wifiAutoLogin` plus existing Portal/E-Learning fields.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/popup-wifi.test.js`
Expected: FAIL (WiFi elements and handlers missing in `popup.html` and `popup.js`).

- [ ] **Step 3: Update `popup.html` and `popup.js`**

In `popup.html`:
1. Add CSS rules for `.tab.active.wifi-tab` (`color: #2e7d32; border-bottom: 2px solid #2e7d32;`), `.btn-wifi` (`background-color: #2e7d32;`) / `.btn-wifi:hover` (`background-color: #1b5e20;`), and `.collapsible-fields` (`max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.3s ease, opacity 0.3s ease;`) / `.collapsible-fields.expanded` (`max-height: 200px; opacity: 1;`).
2. Add `<div class="tab wifi-tab" id="tabWifi">WiFi</div>` inside `.tabs`.
3. Add `<div id="settingsWifi" class="site-settings">` containing:
   - Checkbox `#wifiUsePortalAccount` ("Use Portal Account")
   - `<div id="wifiCredentials" class="collapsible-fields expanded">` wrapping `#wifiUsername` ("WiFi Username") and `#wifiPassword` ("WiFi Password")
   - Checkbox `#wifiAutoLogin` ("Auto Login WiFi")

In `popup.js`:
1. Cache `tabWifi`, `settingsWifi`, `wifiCredentials` in `elements`, and `wifiUsePortalAccount`, `wifiUsername`, `wifiPassword`, `wifiAutoLogin` in `inputs`.
2. Add `let isWifiActive = true;` and helper `updateWifiCredentials()` toggling `.expanded` on `elements.wifiCredentials` when `!inputs.wifiUsePortalAccount.checked`; bind to `inputs.wifiUsePortalAccount` `'change'` event and invoke after `chrome.storage.local.get`.
3. Refactor tab switching into a small `switchTab(tabName)` helper (`'portal' | 'elearn' | 'wifi'`) to keep all 3 tabs DRY and mutually exclusive, updating `saveBtn.className` (`btn-portal` / `btn-elearn` / `btn-wifi`) and calling `updateToggleButton()`.
4. Extend `updateToggleButton()`, `chrome.storage.local.get(...)` (`'isWifiActive'`), and `toggleExtBtn` click handler for the `'wifi'` tab.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/popup-wifi.test.js`
Expected: PASS (all tests green).

---

### Task 3: Extension Metadata (`manifest.json`), Docs (`README.md`), and Full Verification

**Files:**
- Modify: `manifest.json:1-31`
- Modify: `README.md:1-55`
- Test: `tests/manifest.test.js`

**Interfaces:**
- Consumes: Finalized `popup.html`, `popup.js`, `content.js` from Tasks 1–2.
- Produces: Validated `manifest.json` mentioning WiFi in `description` (name preserved, permissions unchanged) and updated `README.md`.

- [ ] **Step 1: Write the failing test `tests/manifest.test.js`**

Create `tests/manifest.test.js` asserting:
- `manifest.json` parses as valid JSON with `manifest_version === 3`.
- `name === 'TDTU Two-in-One Optimizer'`.
- `description` mentions `Portal`, `Elearning` (or `E-Learning`), and `WiFi` (case-insensitive).
- `host_permissions` remains `['*://*.tdtu.edu.vn/*']` and `content_scripts[0].matches` includes `'*://*.tdtu.edu.vn/*'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/manifest.test.js`
Expected: FAIL (`description` does not mention `WiFi` yet).

- [ ] **Step 3: Update `manifest.json` and `README.md`**

1. In `manifest.json`: update `"description"` to `"Auto login and optimizer for TDTU Portal, E-Learning & WiFi."` (keep `"name"`, `"permissions"`, `"host_permissions"`, and `"content_scripts"` unchanged).
2. In `README.md`: update the intro/features list to document the new **WiFi Auto-Login** tab (supporting TDTU FortiGate WiFi portals such as `wifilib.tdtu.edu.vn:1003`, standalone or shared Portal account, independent ON/PAUSED toggle, and anti-loop protection).

- [ ] **Step 4: Run full verification suite**

Run: `node --test tests/content-wifi.test.js tests/popup-wifi.test.js tests/manifest.test.js`
Expected: PASS — all tests across all 3 test files pass with 0 failures.
