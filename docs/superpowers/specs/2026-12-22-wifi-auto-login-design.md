# TDTU WiFi Auto-Login Integration Design

**Date:** 2026-12-22
**Scope:** Small change — add TDTU FortiGate WiFi captive portal auto-login as a 3rd tab in StayTDTU.

## Intent & Why

Students and lecturers connecting to TDTU campus WiFi (such as `https://wifilib.tdtu.edu.vn:1003/fgtauth?...`) must repeatedly sign in through a FortiGate captive portal. Integrating WiFi auto-login directly into StayTDTU extends the existing Portal & E-Learning auto-login workflow into one unified extension.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - Add an independent **WiFi** 3rd tab in the popup (`popup.html`, `popup.js`) with its own ON/PAUSED toggle (`isWifiActive`).
  - Auto-fill and auto-submit the FortiGate **Login by User account** form (`#inputUsername`, `#inputPassword`, `#signup form button[type="submit"]`) on any `*.tdtu.edu.vn` WiFi captive portal.
  - Support both standalone WiFi credentials and a **"Use Portal Account"** option that reuses Portal MSSV & Password at runtime.
  - Prevent infinite submit loops when credentials are invalid or missing.
- **Non-Goals:**
  - "Login by Access code" (`#inputVoucher`) automation.
  - Post-login WiFi keep-alive or automatic tab closing.
  - Captive portals hosted outside `*.tdtu.edu.vn` (e.g., raw IP gateways).
- **Anti-Goals:**
  - Spamming FortiGate with repeated login submissions on wrong passwords (risk of account lockout).
  - Triggering WiFi login logic on Portal, E-Learning, or Timetable pages.
  - Breaking existing Portal / E-Learning settings or `chrome.storage.local` keys.

## Constraints

- Chrome Manifest V3 extension using vanilla HTML/CSS/JS with no build toolchain.
- Existing `manifest.json` match pattern `*://*.tdtu.edu.vn/*` already matches non-standard ports (including `:1003`) and all `*.tdtu.edu.vn` WiFi subdomains — no new host permissions required.
- Popup stays compact (`300px` width) with 3 evenly distributed tabs.

## Approaches Considered

1. **Popup integration:**
   - *Option 1 (Chosen):* Add a 3rd **WiFi** tab with independent ON/PAUSED toggle and settings — matches existing Portal and E-Learning architecture and keeps controls cleanly separated.
   - *Option 2 (Rejected):* Add a single checkbox inside the Portal tab reusing Portal credentials — simpler UI, but cannot toggle WiFi independently or use separate credentials.
2. **WiFi tab features:**
   - *Approach A (Chosen):* Support **Login by User account** only, with standalone WiFi Username/Password inputs plus a **"Use Portal Account"** checkbox — fits daily campus use and keeps the popup uncluttered.
   - *Approach B (Rejected):* Support both **User account** and **Access code** (6-char voucher) with a mode switcher — adds extra UI complexity rarely needed by students/lecturers.

## Decided Design

### 1. Popup UI & State (`popup.html`, `popup.js`)
- Add 3rd tab `WiFi` (`#tabWifi`, `#settingsWifi`) styled with green accent (`#2e7d32`, hover `#1b5e20`, `.wifi-tab`, `.btn-wifi`) alongside Portal (`#d32f2f`) and E-Learning (`#1976d2`). *(Builder call: color choice)*
- Settings inside `#settingsWifi`:
  - `wifiUsePortalAccount` checkbox: **"Use Portal Account"** (when checked, hides the WiFi username/password fields via smooth collapse/expand). *(Builder call: default unchecked unless user enables it, keeping behavior consistent with other checkboxes)*
  - `wifiUsername` (`text`) & `wifiPassword` (`password`) inputs inside a collapsible container.
  - `wifiAutoLogin` checkbox: **"Auto Login WiFi"**.
- Independent toggle button updates per active tab: `WiFi: ON (Click to Pause)` / `WiFi: PAUSED (Click to Start)` persisted to `isWifiActive` (defaults to `true` when `undefined`).
- New `chrome.storage.local` keys: `isWifiActive`, `wifiUsePortalAccount`, `wifiUsername`, `wifiPassword`, `wifiAutoLogin`.

### 2. Content Script (`content.js`)
- Run `handleWifi(data)` when `wifiActive` is `true` and `hostname` ends with `.tdtu.edu.vn` (excluding `PORTAL_HOSTNAME`, `ELEARN_HOSTNAME`, `TKB_HOSTNAME`).
- Return early if `!data.wifiAutoLogin`.
- Resolve credentials:
  - If `data.wifiUsePortalAccount` is `true`, use `data.portalMssv` and `data.portalPassword`.
  - Otherwise, use `data.wifiUsername` and `data.wifiPassword`.
  - Trim and require both username and password to be non-empty before proceeding.
- Form detection (brief polling like Portal/E-Learning, up to ~10s at 300ms):
  - Match `#inputUsername`, `#inputPassword`, parent `<form>` containing `input[name="magic"]`, and `button[type="submit"]` inside that form (`#signup form`).
- Anti-loop protection:
  - Abort if page text contains common FortiGate auth failure strings (`authentication failed`, `login failed`, `invalid`, `incorrect`).
  - Store last submit metadata `{ magic, ts }` in `sessionStorage` (`staytdtu_wifi_last_attempt`); abort if the same `magic` token was already submitted or the previous attempt occurred less than 15 seconds ago.
  - Fill via `triggerInputEvents`, record attempt in `sessionStorage`, and click the submit button after a short delay (~300–500ms).

### 3. Metadata (`manifest.json`, `README.md`)
- *(Builder call)* Update `manifest.json` description to mention WiFi (keep extension `name` unchanged to avoid confusing existing users) and document the new WiFi tab in `README.md`.

## Left to the Builder

- Exact CSS class names and transition tuning for the 3-tab header and collapsible WiFi credential fields.
- Choosing between `300ms` and `500ms` submit delay after populating inputs.
- Verification tests using the saved TDTU FortiGate HTML fixture to confirm detection, credential resolution, submission, and anti-loop guards.
