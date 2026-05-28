const http = require('http');

function request(method, path, body) {
    return new Promise((resolve, reject) => {
        const data = body ? JSON.stringify(body) : '';
        const req = http.request({
            hostname: '127.0.0.1',
            port: 3000,
            path,
            method,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data)
            }
        }, (res) => {
            let chunks = '';
            res.on('data', d => chunks += d);
            res.on('end', () => resolve({ status: res.statusCode, body: chunks }));
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function main() {
    // Test health
    const h = await request('GET', '/api/health');
    console.log('Health:', h.status, h.body);

    // Test contact form
    const c = await request('POST', '/api/contact', {
        name: 'Test User',
        email: 'test@example.com',
        phone: '053 046 0039',
        message: 'Hello MKK! This is a test message from the website.'
    });
    console.log('Contact:', c.status, c.body);

    // Test validation
    const v = await request('POST', '/api/contact', { name: '', email: '', message: '' });
    console.log('Validation:', v.status, v.body);
}

main().catch(console.error);
