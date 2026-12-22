const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CONTENT_JS_PATH = path.resolve(__dirname, '..', 'content.js');
const CONTENT_JS_CODE = fs.readFileSync(CONTENT_JS_PATH, 'utf8');

const DEFAULT_WIFI_BODY_TEXT = [
    'Login by User account',
    'Login by Access code',
    'Username',
    'Password',
    'Please login with Lecturer, Student or Grad-Student accounts to access the Internet.',
    'Sign in'
].join('\n');

function createInput(id, name, value = '') {
    const events = [];
    return {
        id,
        name,
        value,
        events,
        _form: null,
        closest(selector) {
            return selector === 'form' ? this._form : null;
        },
        dispatchEvent(ev) {
            events.push(ev.type);
            return true;
        }
    };
}

function createButton(id, type = 'submit') {
    return {
        id,
        type,
        clicks: 0,
        click() {
            this.clicks++;
        }
    };
}

function createFortiGateHarness({
    url = 'https://wifilib.tdtu.edu.vn:1003/fgtauth?02081a9f77a3037c',
    magic = '02081a9f77a3037c',
    bodyText = DEFAULT_WIFI_BODY_TEXT,
    hasForm = true,
    storageData = {},
    sessionStorageImpl = null,
    now = 1_700_000_000_000
} = {}) {
    const parsedUrl = new URL(url);
    const byId = new Map();

    const state = {
        userField: null,
        passField: null,
        magicField: null,
        redirField: null,
        signupSubmitBtn: null,
        codeSubmitBtn: null
    };

    function mountForm() {
        const userField = createInput('inputUsername', 'username');
        const passField = createInput('inputPassword', 'password');
        const magicField = createInput('', 'magic', magic);
        const redirField = createInput('', '4Tredir', 'http://www.msftconnecttest.com/redirect');
        const signupSubmitBtn = createButton('', 'submit');
        const codeSubmitBtn = createButton('signin_code', 'button');

        const signupForm = {
            querySelector(selector) {
                if (selector.includes('input[name="magic"]')) return magicField;
                if (selector.includes('input[name="4Tredir"]')) return redirField;
                if (selector.includes('button[type="submit"]')) return signupSubmitBtn;
                return null;
            }
        };

        userField._form = signupForm;
        passField._form = signupForm;

        byId.set('inputUsername', userField);
        byId.set('inputPassword', passField);
        byId.set('signin_code', codeSubmitBtn);

        Object.assign(state, {
            userField,
            passField,
            magicField,
            redirField,
            signupSubmitBtn,
            codeSubmitBtn
        });
    }

    if (hasForm) {
        mountForm();
    }

    const sessionStore = new Map();
    const sessionStorage = sessionStorageImpl || {
        getItem(k) {
            return sessionStore.has(k) ? sessionStore.get(k) : null;
        },
        setItem(k, v) {
            sessionStore.set(k, String(v));
        },
        removeItem(k) {
            sessionStore.delete(k);
        }
    };

    const timeouts = [];
    const intervals = [];
    let nextTimerId = 1;

    class FakeEvent {
        constructor(type, options = {}) {
            this.type = type;
            this.bubbles = Boolean(options.bubbles);
        }
    }

    class FakeDate extends Date {
        constructor(...args) {
            if (args.length === 0) super(now);
            else super(...args);
        }
        static now() {
            return now;
        }
    }

    let requestedStorageKeys = null;
    const sandbox = {
        URL,
        Event: FakeEvent,
        Date: FakeDate,
        console: { debug() {}, log() {}, warn() {}, error() {} },
        sessionStorage,
        MutationObserver: class {
            observe() {}
            disconnect() {}
        },
        fetch: () => Promise.resolve(),
        setTimeout(fn, delay) {
            const id = nextTimerId++;
            timeouts.push({ id, fn, delay, cleared: false });
            return id;
        },
        clearTimeout(id) {
            const item = timeouts.find(t => t.id === id);
            if (item) item.cleared = true;
        },
        setInterval(fn, delay) {
            const id = nextTimerId++;
            intervals.push({ id, fn, delay, cleared: false });
            return id;
        },
        clearInterval(id) {
            const item = intervals.find(t => t.id === id);
            if (item) item.cleared = true;
        },
        window: {
            location: {
                href: parsedUrl.href,
                hostname: parsedUrl.hostname,
                pathname: parsedUrl.pathname,
                search: parsedUrl.search
            }
        },
        document: {
            body: { innerText: bodyText },
            getElementById(id) {
                return byId.get(id) || null;
            },
            querySelector(selector) {
                if (selector.includes('input[name="magic"]')) return state.magicField;
                if (selector.includes('#signup')) return state.signupSubmitBtn;
                return null;
            },
            querySelectorAll() {
                return [];
            }
        },
        chrome: {
            storage: {
                local: {
                    get(keys, cb) {
                        requestedStorageKeys = keys;
                        const result = {};
                        for (const k of keys) {
                            if (Object.prototype.hasOwnProperty.call(storageData, k)) {
                                result[k] = storageData[k];
                            }
                        }
                        cb(result);
                    }
                }
            }
        }
    };
    sandbox.window.sessionStorage = sessionStorage;

    vm.runInNewContext(CONTENT_JS_CODE, sandbox, { filename: 'content.js' });

    function flushTimeouts() {
        while (timeouts.length > 0) {
            const task = timeouts.shift();
            if (!task.cleared) task.fn();
        }
    }

    function tickIntervals(times = 1) {
        for (let i = 0; i < times; i++) {
            for (const task of [...intervals]) {
                if (!task.cleared) task.fn();
            }
        }
    }

    return {
        get userField() { return state.userField; },
        get passField() { return state.passField; },
        get magicField() { return state.magicField; },
        get signupSubmitBtn() { return state.signupSubmitBtn; },
        get codeSubmitBtn() { return state.codeSubmitBtn; },
        mountForm,
        sessionStore,
        sessionStorage,
        intervals,
        timeouts,
        requestedStorageKeys,
        flushTimeouts,
        tickIntervals
    };
}

test('auto-fills and submits standalone WiFi credentials immediately when form is ready', () => {
    const now = 1_700_000_000_000;
    const h = createFortiGateHarness({
        now,
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsePortalAccount: false,
            wifiUsername: '  52200001  ',
            wifiPassword: '  secret  '
        }
    });

    assert.equal(h.intervals.length, 0);
    h.flushTimeouts();

    assert.equal(h.userField.value, '52200001');
    assert.equal(h.passField.value, '  secret  ');
    assert.deepEqual(h.userField.events, ['input', 'change']);
    assert.deepEqual(h.passField.events, ['input', 'change']);
    assert.equal(h.signupSubmitBtn.clicks, 1);
    assert.equal(h.codeSubmitBtn.clicks, 0);

    const saved = JSON.parse(h.sessionStore.get('staytdtu_wifi_last_attempt'));
    assert.equal(saved.magic, '02081a9f77a3037c');
    assert.equal(saved.ts, now);
});

test('polls until delayed FortiGate form appears, then submits and clears interval', () => {
    const h = createFortiGateHarness({
        hasForm: false,
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });

    assert.equal(h.intervals.length, 1);
    assert.equal(h.intervals[0].cleared, false);

    h.tickIntervals(2);
    assert.equal(h.intervals[0].cleared, false);

    h.mountForm();
    h.tickIntervals(1);
    h.flushTimeouts();

    assert.equal(h.intervals[0].cleared, true);
    assert.equal(h.userField.value, '52200001');
    assert.equal(h.passField.value, 'pw');
    assert.equal(h.signupSubmitBtn.clicks, 1);
});

test('stops polling after 33 attempts when FortiGate form never appears', () => {
    const h = createFortiGateHarness({
        hasForm: false,
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });

    assert.equal(h.intervals.length, 1);
    h.tickIntervals(32);
    assert.equal(h.intervals[0].cleared, false);

    h.tickIntervals(1);
    assert.equal(h.intervals[0].cleared, true);
    assert.equal(h.timeouts.length, 0);
});

test('uses portalMssv and portalPassword when wifiUsePortalAccount is true', () => {
    const h = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsePortalAccount: true,
            portalMssv: '52200999',
            portalPassword: 'portal-password',
            wifiUsername: 'other-user',
            wifiPassword: 'other-password'
        }
    });

    h.flushTimeouts();

    assert.equal(h.userField.value, '52200999');
    assert.equal(h.passField.value, 'portal-password');
    assert.equal(h.signupSubmitBtn.clicks, 1);
});

test('works on other *.tdtu.edu.vn FortiGate WiFi subdomains', () => {
    const h = createFortiGateHarness({
        url: 'https://wifi.tdtu.edu.vn:1003/fgtauth?abcdef1234567890',
        magic: 'abcdef1234567890',
        storageData: {
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });

    h.flushTimeouts();

    assert.equal(h.userField.value, '52200001');
    assert.equal(h.passField.value, 'pw');
    assert.equal(h.signupSubmitBtn.clicks, 1);
});

test('does not submit when isWifiActive is false or wifiAutoLogin is false', () => {
    const paused = createFortiGateHarness({
        storageData: {
            isWifiActive: false,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });
    paused.flushTimeouts();
    assert.equal(paused.signupSubmitBtn.clicks, 0);
    assert.equal(paused.userField.value, '');

    const disabled = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: false,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });
    disabled.flushTimeouts();
    assert.equal(disabled.signupSubmitBtn.clicks, 0);
    assert.equal(disabled.userField.value, '');
});

test('does not submit when credentials are empty or whitespace-only', () => {
    const blankStandalone = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsePortalAccount: false,
            wifiUsername: '   ',
            wifiPassword: 'pw'
        }
    });
    blankStandalone.flushTimeouts();
    assert.equal(blankStandalone.signupSubmitBtn.clicks, 0);
    assert.equal(blankStandalone.sessionStore.has('staytdtu_wifi_last_attempt'), false);

    const blankPortal = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsePortalAccount: true,
            portalMssv: '52200001',
            portalPassword: '   ',
            wifiUsername: 'fallback-should-not-be-used',
            wifiPassword: 'pw'
        }
    });
    blankPortal.flushTimeouts();
    assert.equal(blankPortal.signupSubmitBtn.clicks, 0);
    assert.equal(blankPortal.sessionStore.has('staytdtu_wifi_last_attempt'), false);
});

test('aborts when same magic token was already attempted', () => {
    const now = 1_700_000_100_000;
    const seeded = new Map([
        ['staytdtu_wifi_last_attempt', JSON.stringify({ magic: '02081a9f77a3037c', ts: now - 60_000 })]
    ]);
    const h = createFortiGateHarness({
        now,
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        },
        sessionStorageImpl: {
            getItem: (k) => seeded.get(k) ?? null,
            setItem: (k, v) => seeded.set(k, String(v))
        }
    });

    h.flushTimeouts();
    assert.equal(h.signupSubmitBtn.clicks, 0);
});

test('aborts when a different magic token arrives within 15s cooldown', () => {
    const now = 1_700_000_100_000;
    const seeded = new Map([
        ['staytdtu_wifi_last_attempt', JSON.stringify({ magic: 'old-magic-token', ts: now - 5_000 })]
    ]);
    const h = createFortiGateHarness({
        now,
        magic: 'new-magic-token',
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        },
        sessionStorageImpl: {
            getItem: (k) => seeded.get(k) ?? null,
            setItem: (k, v) => seeded.set(k, String(v))
        }
    });

    h.flushTimeouts();
    assert.equal(h.signupSubmitBtn.clicks, 0);
});

test('allows retry when magic changed and more than 15s have elapsed', () => {
    const now = 1_700_000_100_000;
    const seeded = new Map([
        ['staytdtu_wifi_last_attempt', JSON.stringify({ magic: 'old-magic-token', ts: now - 20_000 })]
    ]);
    const h = createFortiGateHarness({
        now,
        magic: 'fresh-magic-token',
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        },
        sessionStorageImpl: {
            getItem: (k) => seeded.get(k) ?? null,
            setItem: (k, v) => seeded.set(k, String(v))
        }
    });

    h.flushTimeouts();
    assert.equal(h.signupSubmitBtn.clicks, 1);
    const updated = JSON.parse(seeded.get('staytdtu_wifi_last_attempt'));
    assert.equal(updated.magic, 'fresh-magic-token');
    assert.equal(updated.ts, now);
});

test('aborts for all auth failure patterns and does not false-trigger on "valid" text', () => {
    const failureSamples = [
        'Authentication failed. Please try again.',
        'Login failed',
        'Invalid username or password',
        'Incorrect password',
        'Sai mật khẩu',
        'Sai tài khoản',
        'Đăng nhập thất bại',
        'Xác thực thất bại'
    ];

    for (const sample of failureSamples) {
        const h = createFortiGateHarness({
            bodyText: `${DEFAULT_WIFI_BODY_TEXT}\n${sample}`,
            storageData: {
                isWifiActive: true,
                wifiAutoLogin: true,
                wifiUsername: '52200001',
                wifiPassword: 'pw'
            }
        });

        h.flushTimeouts();
        assert.equal(h.signupSubmitBtn.clicks, 0, `Expected no click for: ${sample}`);
    }

    const validTextHarness = createFortiGateHarness({
        bodyText: `${DEFAULT_WIFI_BODY_TEXT}\nPlease provide valid access code.`,
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });
    validTextHarness.flushTimeouts();
    assert.equal(validTextHarness.signupSubmitBtn.clicks, 1);
});

test('survives corrupt JSON or throwing sessionStorage without crashing', () => {
    const corrupt = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        },
        sessionStorageImpl: {
            getItem: () => '{broken-json',
            setItem: () => {}
        }
    });
    corrupt.flushTimeouts();
    assert.equal(corrupt.signupSubmitBtn.clicks, 1);

    const throwing = createFortiGateHarness({
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        },
        sessionStorageImpl: {
            getItem: () => { throw new Error('SecurityError'); },
            setItem: () => { throw new Error('SecurityError'); }
        }
    });
    throwing.flushTimeouts();
    assert.equal(throwing.signupSubmitBtn.clicks, 1);
});

test('never runs or starts polling on Portal, E-Learning, TKB, or plain tdtu.edu.vn pages', () => {
    const plainTdtu = createFortiGateHarness({
        url: 'https://tdtu.edu.vn/',
        hasForm: false,
        bodyText: 'Ton Duc Thang University',
        storageData: {
            isWifiActive: true,
            wifiAutoLogin: true,
            wifiUsername: '52200001',
            wifiPassword: 'pw'
        }
    });
    assert.equal(plainTdtu.intervals.length, 0);

    const excludedHosts = [
        'https://stdportal.tdtu.edu.vn/fgtauth?fake',
        'https://elearning.tdtu.edu.vn/fgtauth?fake',
        'https://lichhoc-lichthi.tdtu.edu.vn/fgtauth?fake'
    ];

    for (const excludedUrl of excludedHosts) {
        const h = createFortiGateHarness({
            url: excludedUrl,
            hasForm: true,
            storageData: {
                isPortalActive: false,
                isElearnActive: false,
                isWifiActive: true,
                wifiAutoLogin: true,
                wifiUsername: '52200001',
                wifiPassword: 'pw'
            }
        });
        h.flushTimeouts();
        assert.equal(h.signupSubmitBtn.clicks, 0, `Expected WiFi handler skipped on ${excludedUrl}`);
        assert.equal(h.intervals.length, 0, `Expected no polling interval on ${excludedUrl}`);
    }
});
