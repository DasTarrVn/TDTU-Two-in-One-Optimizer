// content.js
const PORTAL_HOSTNAME = 'stdportal.tdtu.edu.vn';
const ELEARN_HOSTNAME = 'elearning.tdtu.edu.vn';
const TKB_HOSTNAME = 'lichhoc-lichthi.tdtu.edu.vn';
const WIFI_ATTEMPT_STORAGE_KEY = 'staytdtu_wifi_last_attempt';
const WIFI_RETRY_COOLDOWN_MS = 15000;
const WIFI_SUBMIT_DELAY_MS = 300;
const WIFI_FAILURE_PATTERNS = [
    'authentication failed',
    'login failed',
    'invalid',
    'incorrect',
    'sai mật khẩu',
    'sai tài khoản',
    'đăng nhập thất bại',
    'thất bại'
];

function triggerInputEvents(element, value) {
    if (element && value) {
        element.value = value;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
    }
}

function handlePortal(data, currentUrl) {
    if (data.portalBlockAds) {
        // Initial check in case it's already in the DOM
        const adBtn = document.querySelector('.bootbox-close-button.close');
        if (adBtn) {
            adBtn.click();
        } else {
            // Use MutationObserver for better performance than setInterval
            const observer = new MutationObserver((mutations, obs) => {
                const btn = document.querySelector('.bootbox-close-button.close');
                if (btn) {
                    btn.click();
                    obs.disconnect(); // Disconnect after closing the ad
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (data.portalAutoMain && window.location.pathname === '/' && window.location.search.toLowerCase().includes('token=')) {
        window.location.pathname = '/main';
        return;
    }

    // Auto-click the timetable link on the portal main page
    if (data.portalAutoTKB && window.location.pathname.toLowerCase() === '/main') {
        const tkbLink = document.querySelector('a[data-id="daotao"][href*="lichhoc-lichthi.tdtu.edu.vn/tkb2.aspx"]');
        if (tkbLink) {
            tkbLink.click();
            return;
        }
    }

    const hasLoginForm = document.getElementById('txtUser') || document.getElementById('btnLogIn');

    if (hasLoginForm || currentUrl.includes('login')) {
        if (data.portalAutoLogin) {
            let attempts = 0;
            const maxAttempts = 33; // ~10 seconds at 300ms

            const attemptLogin = setInterval(() => {
                attempts++;
                const userField = document.getElementById('txtUser');
                const passField = document.getElementById('txtPass');
                const loginBtn = document.getElementById('btnLogIn');

                if (userField && passField && loginBtn) {
                    clearInterval(attemptLogin);
                    triggerInputEvents(userField, data.portalMssv);
                    triggerInputEvents(passField, data.portalPassword);
                    setTimeout(() => loginBtn.click(), 800);
                } else if (attempts >= maxAttempts) {
                    clearInterval(attemptLogin);
                }
            }, 300);
        }
    } else if (data.portalKeepAlive) {
        setInterval(() => fetch(window.location.href).catch(() => console.debug('Keep-alive fetch failed')), 600000);
    }
}

function handleElearning(data, currentUrl) {
    if (currentUrl.includes('login/index.php')) {
        if (document.body.innerText.toLowerCase().includes('already logged in')) {
            const altCancelBtn = document.querySelector('form[action*="elearning.tdtu.edu.vn"] button') ||
                Array.from(document.querySelectorAll('button')).find(btn => btn.textContent.trim().toLowerCase() === 'cancel');
            if (altCancelBtn) {
                altCancelBtn.click();
                return;
            }
        }

        if (data.elearnAutoLogin) {
            let attempts = 0;
            const maxAttempts = 33; // ~10 seconds at 300ms

            const attemptLogin = setInterval(() => {
                attempts++;
                const userField = document.getElementById('username');
                const passField = document.getElementById('password');
                const loginBtn = document.getElementById('loginbtn');

                if (userField && passField && loginBtn) {
                    clearInterval(attemptLogin);
                    triggerInputEvents(userField, data.elearnMssv);
                    triggerInputEvents(passField, data.elearnPassword);
                    setTimeout(() => loginBtn.click(), 800);
                } else if (attempts >= maxAttempts) {
                    clearInterval(attemptLogin);
                }
            }, 300);
        }
    } else {
        if (data.elearnAutoLogin) {
            const isGuest = document.querySelector('.usermenu .login') ||
                document.body.innerText.toLowerCase().includes('you are currently using guest access') ||
                document.body.innerText.toLowerCase().includes('bạn đang sử dụng quyền khách');

            const loginLink = document.querySelector('a[href*="login/index.php"]');

            if (isGuest && loginLink) {
                window.location.href = loginLink.href;
                return;
            }

            if (!isGuest && data.elearnAutoDashboard) {
                const urlObj = new URL(window.location.href);
                const path = urlObj.pathname.toLowerCase();
                const search = urlObj.search.toLowerCase();

                if ((path === '/course/' || path === '/course' || path === '/' || path === '/course/index.php') && !search.includes('redirect=0')) {
                    window.location.href = 'https://elearning.tdtu.edu.vn/my/';
                    return;
                }
            }
        }

        if (data.elearnKeepAlive) {
            setInterval(() => fetch(window.location.href).catch(() => console.debug('Keep-alive fetch failed')), 600000);
        }
    }
}

function handleTimetable(data) {
    if (!data.portalAutoTKB) return;

    const currentPath = window.location.pathname.toLowerCase();
    if (!currentPath.includes('tkb2.aspx')) return;

    // Select semester if specified
    if (data.portalTKBSemester) {
        const semesterSelect = document.getElementById('ThoiKhoaBieu1_cboHocKy');
        if (semesterSelect && semesterSelect.value !== data.portalTKBSemester) {
            semesterSelect.value = data.portalTKBSemester;
            // Trigger the ASP.NET postback
            if (typeof __doPostBack === 'function') {
                __doPostBack('ThoiKhoaBieu1$cboHocKy', '');
            } else {
                semesterSelect.dispatchEvent(new Event('change', { bubbles: true }));
            }
            return; // Page will reload after postback, weekly will be handled on next load
        }
    }

    // Click weekly schedule radio if enabled
    if (data.portalTKBWeekly) {
        const weeklyRadio = document.getElementById('ThoiKhoaBieu1_radXemTKBTheoTuan');
        if (weeklyRadio && !weeklyRadio.checked) {
            weeklyRadio.checked = true;
            // Trigger the ASP.NET postback
            if (typeof __doPostBack === 'function') {
                __doPostBack('ThoiKhoaBieu1$radXemTKBTheoTuan', '');
            } else {
                weeklyRadio.dispatchEvent(new Event('click', { bubbles: true }));
            }
        }
    }
}

function resolveWifiCredentials(data) {
    const rawUsername = data.wifiUsePortalAccount ? data.portalMssv : data.wifiUsername;
    const rawPassword = data.wifiUsePortalAccount ? data.portalPassword : data.wifiPassword;
    const username = typeof rawUsername === 'string' ? rawUsername.trim() : '';
    const password = typeof rawPassword === 'string' ? rawPassword : '';

    if (!username || !password.trim()) {
        return null;
    }

    return { username, password };
}

function hasWifiAuthFailure(bodyText) {
    const normalized = (bodyText || '').toLowerCase();
    return WIFI_FAILURE_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function canAttemptWifiLogin(magic, now = Date.now()) {
    try {
        const raw = sessionStorage.getItem(WIFI_ATTEMPT_STORAGE_KEY);
        if (!raw) return true;

        const record = JSON.parse(raw);
        if (!record || typeof record !== 'object') return true;
        if (magic && record.magic === magic) return false;
        if (typeof record.ts === 'number' && (now - record.ts) < WIFI_RETRY_COOLDOWN_MS) {
            return false;
        }
    } catch {
        return true;
    }

    return true;
}

function recordWifiAttempt(magic, now = Date.now()) {
    try {
        sessionStorage.setItem(WIFI_ATTEMPT_STORAGE_KEY, JSON.stringify({ magic: magic || '', ts: now }));
    } catch {
        // Ignore blocked sessionStorage in restricted contexts
    }
}

function handleWifi(data, currentUrl) {
    if (!data.wifiAutoLogin) return;

    const creds = resolveWifiCredentials(data);
    if (!creds) return;

    const hostname = window.location.hostname.toLowerCase();
    const isLikelyFortiGate = currentUrl.includes('/fgtauth') ||
        hostname.includes('wifi') ||
        Boolean(document.querySelector('input[name="magic"]'));

    if (!isLikelyFortiGate) return;

    const trySubmit = () => {
        const userField = document.getElementById('inputUsername');
        const passField = document.getElementById('inputPassword');
        const form = userField ? userField.closest('form') : null;
        const magicField = form ? form.querySelector('input[name="magic"]') : null;
        const loginBtn = form ? form.querySelector('button[type="submit"], input[type="submit"]') : null;

        if (!(userField && passField && magicField && loginBtn)) {
            return false;
        }

        const bodyText = document.body ? document.body.innerText : '';
        if (hasWifiAuthFailure(bodyText)) {
            return true;
        }

        const magic = magicField.value || '';
        if (!canAttemptWifiLogin(magic)) {
            return true;
        }

        recordWifiAttempt(magic);
        triggerInputEvents(userField, creds.username);
        triggerInputEvents(passField, creds.password);
        setTimeout(() => loginBtn.click(), WIFI_SUBMIT_DELAY_MS);
        return true;
    };

    if (trySubmit()) return;

    let attempts = 0;
    const maxAttempts = 33; // ~10 seconds at 300ms
    const attemptLogin = setInterval(() => {
        attempts++;
        if (trySubmit() || attempts >= maxAttempts) {
            clearInterval(attemptLogin);
        }
    }, 300);
}

chrome.storage.local.get([
    'isPortalActive', 'isElearnActive', 'isWifiActive',
    'portalMssv', 'portalPassword', 'portalAutoLogin', 'portalKeepAlive', 'portalBlockAds', 'portalAutoMain',
    'portalAutoTKB', 'portalTKBWeekly', 'portalTKBSemester',
    'elearnMssv', 'elearnPassword', 'elearnAutoLogin', 'elearnKeepAlive', 'elearnAutoDashboard',
    'wifiUsePortalAccount', 'wifiUsername', 'wifiPassword', 'wifiAutoLogin'
], (data) => {
    const portalActive = data.isPortalActive !== false;
    const elearnActive = data.isElearnActive !== false;
    const wifiActive = data.isWifiActive !== false;
    const currentUrl = window.location.href.toLowerCase();
    const hostname = window.location.hostname.toLowerCase();
    const isPortalHost = hostname.includes(PORTAL_HOSTNAME);
    const isTkbHost = hostname.includes(TKB_HOSTNAME);
    const isElearnHost = hostname.includes(ELEARN_HOSTNAME);
    const isTdtuHost = hostname === 'tdtu.edu.vn' || hostname.endsWith('.tdtu.edu.vn');

    if (isPortalHost && portalActive) {
        handlePortal(data, currentUrl);
    }

    if (isTkbHost && portalActive) {
        handleTimetable(data);
    }

    if (isElearnHost && elearnActive) {
        handleElearning(data, currentUrl);
    }

    if (wifiActive && isTdtuHost && !isPortalHost && !isTkbHost && !isElearnHost) {
        handleWifi(data, currentUrl);
    }
});