const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const APP_DIR = __dirname;

// PocketBase setup
const PB_DIR = path.join(APP_DIR, 'pocketbase');
const PB_DATA_DIR = path.join(PB_DIR, 'pb_data');
const PB_PORT = 8090;
const APP_PORT = 3000;

// Start PocketBase
let pbProcess = null;
function startPocketBase() {
    const pbBinary = path.join(PB_DIR, process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase');
    if (!fs.existsSync(pbBinary)) {
        console.log('[PB] Binary not found, skipping');
        return;
    }
    if (!fs.existsSync(PB_DATA_DIR)) fs.mkdirSync(PB_DATA_DIR, { recursive: true });
    pbProcess = spawn(pbBinary, ['serve', '--http', `127.0.0.1:${PB_PORT}`], {
        cwd: PB_DIR, stdio: ['ignore', 'pipe', 'pipe']
    });
    pbProcess.stdout.on('data', d => console.log('[PB]', d.toString().trim()));
    pbProcess.stderr.on('data', d => console.error('[PB]', d.toString().trim()));
    pbProcess.on('error', e => console.error('[PB] Error:', e.message));
    console.log(`[PB] Starting on ${PB_PORT}...`);
}

// Quick test
async function test() {
    startPocketBase();
    await new Promise(r => setTimeout(r, 1000));

    // Test health
    try {
        const h = await fetchJSON(`http://127.0.0.1:${APP_PORT}/api/health`);
        console.log('[TEST] Health:', JSON.stringify(h));
    } catch(e) {
        console.error('[TEST] Health failed:', e.message);
    }

    // Test menu
    try {
        const m = await fetchJSON(`http://127.0.0.1:${APP_PORT}/api/menu`);
        console.log('[TEST] Menu items:', m.items?.length || 0, 'source:', m.source);
        if (m.items?.length > 0) {
            console.log('[TEST] First item:', m.items[0].name, m.items[0].prices || m.items[0].priceLabel);
        }
    } catch(e) {
        console.error('[TEST] Menu failed:', e.message);
    }

    // Test contact
    try {
        const c = await postJSON(`http://127.0.0.1:${APP_PORT}/api/contact`, {
            name: 'Test User', email: 'test@test.com', phone: '053 046 0039', message: 'Hello MKK!'
        });
        console.log('[TEST] Contact:', JSON.stringify(c));
    } catch(e) {
        console.error('[TEST] Contact failed:', e.message);
    }

    // Test static page
    try {
        const res = await rawFetch(`http://127.0.0.1:${APP_PORT}/`);
        const body = res.data;
        const hasMenu = body.includes('menu-grid');
        const hasTemplate = body.includes('menu-card-template');
        const hasLoadMenu = body.includes('loadMenu');
        console.log(`[TEST] HTML: menu-grid=${hasMenu} template=${hasTemplate} loadMenu=${hasLoadMenu} size=${body.length}`);
    } catch(e) {
        console.error('[TEST] HTML failed:', e.message);
    }

    console.log('\n[DONE] All tests complete');
    
    // Don't kill the server — keep it running
    console.log(`[INFO] Server running at http://127.0.0.1:${APP_PORT}`);
    console.log('[INFO] Press Ctrl+C to exit');
}

async function fetchJSON(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => { try { resolve(JSON.parse(d)); } catch(e) { resolve(d); } });
        }).on('error', reject);
    });
}

async function postJSON(url, body) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const u = new URL(url);
        const req = http.request({
            hostname: u.hostname, port: u.port, path: u.pathname,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
        }, (res) => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => { try { resolve(JSON.parse(d)); } catch(e) { resolve(d); } });
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function rawFetch(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => resolve({ status: res.statusCode, data: d }));
        }).on('error', reject);
    });
}

// Start server first
const server = spawn('node', ['server.js'], {
    cwd: APP_DIR,
    stdio: ['ignore', 'pipe', 'pipe']
});

server.stdout.on('data', d => console.log('[SRV]', d.toString().trim()));
server.stderr.on('data', d => console.error('[SRV]', d.toString().trim()));
server.on('error', e => { console.error('[SRV] Failed to start:', e.message); process.exit(1); });

// Wait for server to start, then run tests
setTimeout(test, 3000);
