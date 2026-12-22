const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const POPUP_HTML_PATH = path.resolve(__dirname, '..', 'popup.html');
const POPUP_JS_PATH = path.resolve(__dirname, '..', 'popup.js');
const POPUP_HTML = fs.readFileSync(POPUP_HTML_PATH, 'utf8');
const POPUP_JS = fs.readFileSync(POPUP_JS_PATH, 'utf8');

function createClassList(initial = []) {
    const set = new Set(initial);
    return {
        add(...names) {
            for (const n of names) set.add(n);
        },
        remove(...names) {
            for (const n of names) set.delete(n);
        },
        contains(name) {
            return set.has(name);
        },
        toArray() {
            return [...set];
        }
    };
}

function createMockElement(id, { type = '', classes = [], value = '', checked = false } = {}) {
    const listeners = new Map();
    return {
        id,
        type,
        value,
        checked,
        textContent: '',
        className: classes.join(' '),
        style: {},
        classList: createClassList(classes),
        addEventListener(event, handler) {
            if (!listeners.has(event)) listeners.set(event, []);
            listeners.get(event).push(handler);
        },
        dispatch(event) {
            const handlers = listeners.get(event) || [];
            for (const fn of handlers) fn({ target: this });
        },
        click() {
            this.dispatch('click');
        }
    };
}

function createPopupHarness(initialStorage = {}) {
    const storage = { ...initialStorage };
    const setCalls = [];
    const domListeners = new Map();

    const els = new Map([
        ['tabPortal', createMockElement('tabPortal', { classes: ['tab', 'active', 'portal-tab'] })],
        ['tabElearn', createMockElement('tabElearn', { classes: ['tab', 'elearn-tab'] })],
        ['tabWifi', createMockElement('tabWifi', { classes: ['tab', 'wifi-tab'] })],
        ['settingsPortal', createMockElement('settingsPortal', { classes: ['site-settings', 'active'] })],
        ['settingsElearn', createMockElement('settingsElearn', { classes: ['site-settings'] })],
        ['settingsWifi', createMockElement('settingsWifi', { classes: ['site-settings'] })],
        ['saveBtn', createMockElement('saveBtn', { classes: ['btn-portal'] })],
        ['toggleExtBtn', createMockElement('toggleExtBtn', { classes: ['btn-portal'] })],
        ['status', createMockElement('status')],
        ['tkbSubOptions', createMockElement('tkbSubOptions', { classes: ['sub-options'] })],
        ['wifiCredentials', createMockElement('wifiCredentials', { classes: ['collapsible-fields', 'expanded'] })],

        ['portalMssv', createMockElement('portalMssv', { type: 'text' })],
        ['portalPassword', createMockElement('portalPassword', { type: 'password' })],
        ['portalAutoLogin', createMockElement('portalAutoLogin', { type: 'checkbox' })],
        ['portalKeepAlive', createMockElement('portalKeepAlive', { type: 'checkbox' })],
        ['portalBlockAds', createMockElement('portalBlockAds', { type: 'checkbox' })],
        ['portalAutoMain', createMockElement('portalAutoMain', { type: 'checkbox' })],
        ['portalAutoTKB', createMockElement('portalAutoTKB', { type: 'checkbox' })],
        ['portalTKBWeekly', createMockElement('portalTKBWeekly', { type: 'checkbox' })],
        ['portalTKBSemester', createMockElement('portalTKBSemester', { type: 'select-one' })],

        ['elearnMssv', createMockElement('elearnMssv', { type: 'text' })],
        ['elearnPassword', createMockElement('elearnPassword', { type: 'password' })],
        ['elearnAutoLogin', createMockElement('elearnAutoLogin', { type: 'checkbox' })],
        ['elearnKeepAlive', createMockElement('elearnKeepAlive', { type: 'checkbox' })],
        ['elearnAutoDashboard', createMockElement('elearnAutoDashboard', { type: 'checkbox' })],

        ['wifiUsePortalAccount', createMockElement('wifiUsePortalAccount', { type: 'checkbox' })],
        ['wifiUsername', createMockElement('wifiUsername', { type: 'text' })],
        ['wifiPassword', createMockElement('wifiPassword', { type: 'password' })],
        ['wifiAutoLogin', createMockElement('wifiAutoLogin', { type: 'checkbox' })]
    ]);

    const sandbox = {
        setTimeout: () => 1,
        clearTimeout: () => {},
        document: {
            addEventListener(event, handler) {
                if (!domListeners.has(event)) domListeners.set(event, []);
                domListeners.get(event).push(handler);
            },
            getElementById(id) {
                return els.get(id) || null;
            }
        },
        chrome: {
            storage: {
                local: {
                    get(keys, cb) {
                        const result = {};
                        for (const k of keys) {
                            if (Object.prototype.hasOwnProperty.call(storage, k)) {
                                result[k] = storage[k];
                            }
                        }
                        cb(result);
                    },
                    set(data, cb) {
                        setCalls.push({ ...data });
                        Object.assign(storage, data);
                        if (cb) cb();
                    }
                }
            }
        }
    };

    vm.runInNewContext(POPUP_JS, sandbox, { filename: 'popup.js' });
    for (const handler of domListeners.get('DOMContentLoaded') || []) {
        handler();
    }

    return { els, storage, setCalls };
}

test('popup.html contains WiFi tab markup, controls, and green accent styles', () => {
    for (const required of [
        'id="tabWifi"',
        'id="settingsWifi"',
        'id="wifiUsePortalAccount"',
        'id="wifiCredentials"',
        'id="wifiUsername"',
        'id="wifiPassword"',
        'id="wifiAutoLogin"',
        '.wifi-tab',
        '.btn-wifi',
        '#2e7d32',
        '#1b5e20',
        '.collapsible-fields'
    ]) {
        assert.equal(POPUP_HTML.includes(required), true, `Expected popup.html to contain ${required}`);
    }
});

test('switches cleanly among Portal, E-Learning, and WiFi tabs', () => {
    const { els } = createPopupHarness();

    els.get('tabWifi').click();
    assert.equal(els.get('tabWifi').classList.contains('active'), true);
    assert.equal(els.get('tabPortal').classList.contains('active'), false);
    assert.equal(els.get('tabElearn').classList.contains('active'), false);
    assert.equal(els.get('settingsWifi').classList.contains('active'), true);
    assert.equal(els.get('settingsPortal').classList.contains('active'), false);
    assert.equal(els.get('settingsElearn').classList.contains('active'), false);
    assert.equal(els.get('saveBtn').className, 'btn-wifi');
    assert.equal(els.get('toggleExtBtn').textContent, 'WiFi: ON (Click to Pause)');
    assert.equal(els.get('toggleExtBtn').className, 'btn-wifi');

    els.get('tabElearn').click();
    assert.equal(els.get('tabWifi').classList.contains('active'), false);
    assert.equal(els.get('settingsWifi').classList.contains('active'), false);
    assert.equal(els.get('tabElearn').classList.contains('active'), true);
    assert.equal(els.get('settingsElearn').classList.contains('active'), true);
    assert.equal(els.get('saveBtn').className, 'btn-elearn');

    els.get('tabPortal').click();
    assert.equal(els.get('tabPortal').classList.contains('active'), true);
    assert.equal(els.get('settingsPortal').classList.contains('active'), true);
    assert.equal(els.get('tabWifi').classList.contains('active'), false);
    assert.equal(els.get('saveBtn').className, 'btn-portal');
});

test('defaults isWifiActive to true when missing and toggles both directions independently', () => {
    const { els, storage, setCalls } = createPopupHarness({
        isPortalActive: true,
        isElearnActive: false
    });

    els.get('tabWifi').click();
    assert.equal(els.get('toggleExtBtn').textContent, 'WiFi: ON (Click to Pause)');
    assert.equal(els.get('toggleExtBtn').className, 'btn-wifi');

    els.get('toggleExtBtn').click();
    assert.deepEqual(setCalls.at(-1), { isWifiActive: false });
    assert.equal(els.get('toggleExtBtn').textContent, 'WiFi: PAUSED (Click to Start)');
    assert.equal(els.get('toggleExtBtn').className, 'btn-dark');
    assert.equal(storage.isPortalActive, true);
    assert.equal(storage.isElearnActive, false);

    els.get('toggleExtBtn').click();
    assert.deepEqual(setCalls.at(-1), { isWifiActive: true });
    assert.equal(els.get('toggleExtBtn').textContent, 'WiFi: ON (Click to Pause)');
    assert.equal(els.get('toggleExtBtn').className, 'btn-wifi');
    assert.equal(storage.isPortalActive, true);
    assert.equal(storage.isElearnActive, false);
});

test('loads saved standalone WiFi settings and toggles #wifiCredentials visibility', () => {
    const loadedStandalone = createPopupHarness({
        wifiUsePortalAccount: false,
        wifiUsername: '52200123',
        wifiPassword: 'wifi-secret',
        wifiAutoLogin: true
    });
    assert.equal(loadedStandalone.els.get('wifiUsePortalAccount').checked, false);
    assert.equal(loadedStandalone.els.get('wifiUsername').value, '52200123');
    assert.equal(loadedStandalone.els.get('wifiPassword').value, 'wifi-secret');
    assert.equal(loadedStandalone.els.get('wifiAutoLogin').checked, true);
    assert.equal(loadedStandalone.els.get('wifiCredentials').classList.contains('expanded'), true);

    const { els } = createPopupHarness({ wifiUsePortalAccount: true });
    assert.equal(els.get('wifiUsePortalAccount').checked, true);
    assert.equal(els.get('wifiCredentials').classList.contains('expanded'), false);

    els.get('wifiUsePortalAccount').checked = false;
    els.get('wifiUsePortalAccount').dispatch('change');
    assert.equal(els.get('wifiCredentials').classList.contains('expanded'), true);

    els.get('wifiUsePortalAccount').checked = true;
    els.get('wifiUsePortalAccount').dispatch('change');
    assert.equal(els.get('wifiCredentials').classList.contains('expanded'), false);
});

test('saves all WiFi settings alongside Portal and E-Learning settings on Save click', () => {
    const { els, storage } = createPopupHarness();

    els.get('portalMssv').value = '52200001';
    els.get('elearnMssv').value = '52200001-elearn';
    els.get('elearnAutoLogin').checked = true;
    els.get('wifiUsePortalAccount').checked = false;
    els.get('wifiUsername').value = 'wifi-user';
    els.get('wifiPassword').value = 'wifi-pass';
    els.get('wifiAutoLogin').checked = true;

    els.get('saveBtn').click();

    assert.equal(storage.portalMssv, '52200001');
    assert.equal(storage.elearnMssv, '52200001-elearn');
    assert.equal(storage.elearnAutoLogin, true);
    assert.equal(storage.wifiUsePortalAccount, false);
    assert.equal(storage.wifiUsername, 'wifi-user');
    assert.equal(storage.wifiPassword, 'wifi-pass');
    assert.equal(storage.wifiAutoLogin, true);
    assert.equal(els.get('status').style.display, 'block');
});
