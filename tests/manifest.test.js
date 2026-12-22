const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MANIFEST_PATH = path.resolve(__dirname, '..', 'manifest.json');

test('manifest.json stays MV3 with unchanged name, permissions, and WiFi in description', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, 'TDTU Two-in-One Optimizer');
    assert.match(manifest.description, /portal/i);
    assert.match(manifest.description, /e-?learning/i);
    assert.match(manifest.description, /wifi/i);
    assert.deepEqual(manifest.host_permissions, ['*://*.tdtu.edu.vn/*']);
    assert.equal(manifest.content_scripts[0].matches.includes('*://*.tdtu.edu.vn/*'), true);
});
