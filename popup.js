document.addEventListener('DOMContentLoaded', () => {
    // Cache DOM Elements
    const elements = {
        tabPortal: document.getElementById('tabPortal'),
        tabElearn: document.getElementById('tabElearn'),
        tabWifi: document.getElementById('tabWifi'),
        settingsPortal: document.getElementById('settingsPortal'),
        settingsElearn: document.getElementById('settingsElearn'),
        settingsWifi: document.getElementById('settingsWifi'),
        saveBtn: document.getElementById('saveBtn'),
        toggleExtBtn: document.getElementById('toggleExtBtn'),
        status: document.getElementById('status'),
        tkbSubOptions: document.getElementById('tkbSubOptions'),
        wifiCredentials: document.getElementById('wifiCredentials')
    };

    const inputs = {
        portalMssv: document.getElementById('portalMssv'),
        portalPassword: document.getElementById('portalPassword'),
        portalAutoLogin: document.getElementById('portalAutoLogin'),
        portalKeepAlive: document.getElementById('portalKeepAlive'),
        portalBlockAds: document.getElementById('portalBlockAds'),
        portalAutoMain: document.getElementById('portalAutoMain'),
        portalAutoTKB: document.getElementById('portalAutoTKB'),
        portalTKBWeekly: document.getElementById('portalTKBWeekly'),
        portalTKBSemester: document.getElementById('portalTKBSemester'),
        elearnMssv: document.getElementById('elearnMssv'),
        elearnPassword: document.getElementById('elearnPassword'),
        elearnAutoLogin: document.getElementById('elearnAutoLogin'),
        elearnKeepAlive: document.getElementById('elearnKeepAlive'),
        elearnAutoDashboard: document.getElementById('elearnAutoDashboard'),
        wifiUsePortalAccount: document.getElementById('wifiUsePortalAccount'),
        wifiUsername: document.getElementById('wifiUsername'),
        wifiPassword: document.getElementById('wifiPassword'),
        wifiAutoLogin: document.getElementById('wifiAutoLogin')
    };

    let currentTab = 'portal';
    let isPortalActive = true;
    let isElearnActive = true;
    let isWifiActive = true;

    function updateTKBSubOptions() {
        if (inputs.portalAutoTKB.checked) {
            elements.tkbSubOptions.classList.add('expanded');
        } else {
            elements.tkbSubOptions.classList.remove('expanded');
        }
    }

    function updateWifiCredentials() {
        if (inputs.wifiUsePortalAccount.checked) {
            elements.wifiCredentials.classList.remove('expanded');
        } else {
            elements.wifiCredentials.classList.add('expanded');
        }
    }

    // Toggle sub-options when the main TKB checkbox changes
    inputs.portalAutoTKB.addEventListener('change', updateTKBSubOptions);
    inputs.wifiUsePortalAccount.addEventListener('change', updateWifiCredentials);

    function updateToggleButton() {
        if (currentTab === 'portal') {
            elements.toggleExtBtn.textContent = isPortalActive ? 'Portal: ON (Click to Pause)' : 'Portal: PAUSED (Click to Start)';
            elements.toggleExtBtn.className = isPortalActive ? 'btn-portal' : 'btn-dark';
        } else if (currentTab === 'elearn') {
            elements.toggleExtBtn.textContent = isElearnActive ? 'E-Learn: ON (Click to Pause)' : 'E-Learn: PAUSED (Click to Start)';
            elements.toggleExtBtn.className = isElearnActive ? 'btn-elearn' : 'btn-dark';
        } else {
            elements.toggleExtBtn.textContent = isWifiActive ? 'WiFi: ON (Click to Pause)' : 'WiFi: PAUSED (Click to Start)';
            elements.toggleExtBtn.className = isWifiActive ? 'btn-wifi' : 'btn-dark';
        }
    }

    const tabConfig = {
        portal: { tab: elements.tabPortal, panel: elements.settingsPortal, btnClass: 'btn-portal' },
        elearn: { tab: elements.tabElearn, panel: elements.settingsElearn, btnClass: 'btn-elearn' },
        wifi: { tab: elements.tabWifi, panel: elements.settingsWifi, btnClass: 'btn-wifi' }
    };

    function switchTab(tabName) {
        currentTab = tabName;
        for (const [name, cfg] of Object.entries(tabConfig)) {
            if (name === tabName) {
                cfg.tab.classList.add('active');
                cfg.panel.classList.add('active');
            } else {
                cfg.tab.classList.remove('active');
                cfg.panel.classList.remove('active');
            }
        }
        elements.saveBtn.className = tabConfig[tabName].btnClass;
        updateToggleButton();
    }

    elements.tabPortal.addEventListener('click', () => switchTab('portal'));
    elements.tabElearn.addEventListener('click', () => switchTab('elearn'));
    elements.tabWifi.addEventListener('click', () => switchTab('wifi'));

    chrome.storage.local.get([
        'isPortalActive', 'isElearnActive', 'isWifiActive', ...Object.keys(inputs)
    ], (data) => {
        isPortalActive = data.isPortalActive !== false;
        isElearnActive = data.isElearnActive !== false;
        isWifiActive = data.isWifiActive !== false;
        updateToggleButton();

        for (const [key, element] of Object.entries(inputs)) {
            if (data[key] !== undefined) {
                if (element.type === 'checkbox') {
                    element.checked = data[key];
                } else {
                    element.value = data[key];
                }
            }
        }

        // Update collapsible sections visibility after loading saved state
        updateTKBSubOptions();
        updateWifiCredentials();
    });

    elements.toggleExtBtn.addEventListener('click', () => {
        if (currentTab === 'portal') {
            isPortalActive = !isPortalActive;
            chrome.storage.local.set({ isPortalActive }, updateToggleButton);
        } else if (currentTab === 'elearn') {
            isElearnActive = !isElearnActive;
            chrome.storage.local.set({ isElearnActive }, updateToggleButton);
        } else {
            isWifiActive = !isWifiActive;
            chrome.storage.local.set({ isWifiActive }, updateToggleButton);
        }
    });

    elements.saveBtn.addEventListener('click', () => {
        const dataToSave = {};
        for (const [key, element] of Object.entries(inputs)) {
            if (element.type === 'checkbox') {
                dataToSave[key] = element.checked;
            } else {
                dataToSave[key] = element.value;
            }
        }

        chrome.storage.local.set(dataToSave, () => {
            elements.status.style.display = 'block';
            setTimeout(() => elements.status.style.display = 'none', 2000);
        });
    });
});