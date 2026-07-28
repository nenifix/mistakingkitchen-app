require('dotenv').config();
const express = require('express');
const compression = require('compression');
const cors = require('cors');
const nodemailer = require('nodemailer');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Middleware ---
app.use(compression());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Security headers ---
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

// --- Serve static files from /public ---
app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: '1d',
    etag: true
}));

// --- Create email transporter ---
// Uses Hostinger SMTP by default, falls back to other configured SMTP
function createTransporter() {
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = parseInt(process.env.SMTP_PORT) || 587;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (smtpHost && smtpUser && smtpPass) {
        console.log(`[EMAIL] Using SMTP: ${smtpHost}:${smtpPort} as ${smtpUser}`);
        return nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: { user: smtpUser, pass: smtpPass }
        });
    }

    // Fallback: create a fake transporter that logs to console
    console.log('[EMAIL] No SMTP configured — messages will be logged to console only.');
    console.log('[EMAIL] Set SMTP_HOST, SMTP_USER, SMTP_PASS in .env to enable email delivery.');
    return null;
}

const transporter = createTransporter();

// --- Health check endpoint ---
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        app: 'Mista King Kitchen',
        email: transporter ? 'configured' : 'not configured (console only)',
        timestamp: new Date().toISOString()
    });
});

// --- Contact form endpoint ---
app.post('/api/contact', async (req, res) => {
    const { name, email, phone, message } = req.body;

    // Validate required fields
    if (!name || !email || !message) {
        return res.status(400).json({
            success: false,
            error: 'Name, email, and message are required.'
        });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({
            success: false,
            error: 'Please enter a valid email address.'
        });
    }

    const toEmail = process.env.CONTACT_TO || 'godwintext@gmail.com';

    const mailOptions = {
        from: `"Mista King Kitchen Website" <${process.env.SMTP_USER || 'noreply@mistakingkitchen.com'}>`,
        to: toEmail,
        replyTo: email,
        subject: `MKK Website Message from ${name}`,
        text: [
            `Name: ${name}`,
            `Email: ${email}`,
            phone ? `Phone: ${phone}` : '',
            '',
            'Message:',
            message
        ].filter(Boolean).join('\n'),
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: #D00000; color: white; padding: 20px; border-radius: 12px 12px 0 0; text-align: center;">
                    <h1 style="margin: 0; font-size: 22px;">MISTA KING KITCHEN</h1>
                    <p style="margin: 5px 0 0; font-size: 13px; opacity: 0.9;">New Website Message</p>
                </div>
                <div style="background: #f9f9f9; padding: 24px; border: 1px solid #eee; border-top: none; border-radius: 0 0 12px 12px;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <td style="padding: 8px 0; color: #888; font-size: 13px; width: 100px;">Name:</td>
                            <td style="padding: 8px 0; font-weight: bold; font-size: 14px;">${name}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; color: #888; font-size: 13px;">Email:</td>
                            <td style="padding: 8px 0; font-size: 14px;"><a href="mailto:${email}">${email}</a></td>
                        </tr>
                        ${phone ? `
                        <tr>
                            <td style="padding: 8px 0; color: #888; font-size: 13px;">Phone:</td>
                            <td style="padding: 8px 0; font-size: 14px;"><a href="tel:${phone}">${phone}</a></td>
                        </tr>` : ''}
                    </table>
                    <div style="margin-top: 20px; padding: 16px; background: white; border-radius: 8px; border-left: 4px solid #D00000;">
                        <p style="margin: 0 0 8px; color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Message</p>
                        <p style="margin: 0; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${message}</p>
                    </div>
                    <p style="margin-top: 20px; font-size: 11px; color: #aaa; text-align:center;">
                        Sent from Mista King Kitchen website contact form<br>
                        ${new Date().toLocaleString()}
                    </p>
                </div>
            </div>
        `
    };

    try {
        if (transporter) {
            await transporter.sendMail(mailOptions);
            console.log(`[CONTACT] Email sent to ${toEmail} from ${name} (${email})`);
        } else {
            // Log to console when SMTP not configured
            console.log('──────────────────────────────────');
            console.log(`[CONTACT] New message from ${name} (${email})${phone ? ' — ' + phone : ''}`);
            console.log(`[CONTACT] Message: ${message}`);
            console.log(`[CONTACT] Would send to: ${toEmail}`);
            console.log('──────────────────────────────────');
        }

        res.json({
            success: true,
            message: 'Your message has been sent successfully! We\'ll get back to you soon.'
        });
    } catch (err) {
        console.error(`[EMAIL ERROR] ${err.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to send message. Please try calling us directly at 053 046 0039.'
        });
    }
});

// =============================================
// EXPRESSPAY PAYMENT INTEGRATION
// =============================================

const EXPAY_MERCHANT_ID = process.env.EXPAY_MERCHANT_ID || '';
const EXPAY_API_KEY = process.env.EXPAY_API_KEY || '';
const EXPAY_ENV = process.env.EXPAY_ENV || 'sandbox';
const EXPAY_BASE = EXPAY_ENV === 'production'
    ? 'https://expresspaygh.com/api'
    : 'https://sandbox.expresspaygh.com/api';
const EXPAY_REDIRECT_URL = process.env.EXPAY_REDIRECT_URL || 'http://localhost:3000/api/pay/callback';
const EXPAY_POST_URL = process.env.EXPAY_POST_URL || 'http://localhost:3000/api/pay/postback';

function expaySubmitUrl() { return `${EXPAY_BASE}/submit.php`; }
function expayQueryUrl() { return `${EXPAY_BASE}/query.php`; }
function expayCheckoutUrl(token) { return `${EXPAY_BASE}/checkout.php?token=${token}`; }

async function expayPost(url, body) {
    const params = new URLSearchParams(body).toString();
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params
    });
    return res.json();
}

// POST /api/pay/init — Create ExpressPay invoice
app.post('/api/pay/init', async (req, res) => {
    const { firstname, lastname, email, phonenumber, amount, orderDesc } = req.body;

    if (!firstname || !lastname || !email || !phonenumber || !amount) {
        return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const orderId = `MKK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    try {
        const data = await expayPost(expaySubmitUrl(), {
            'merchant-id': EXPAY_MERCHANT_ID,
            'api-key': EXPAY_API_KEY,
            firstname,
            lastname,
            email,
            phonenumber,
            username: email,
            accountnumber: '001',
            currency: 'GHS',
            amount,
            'order-id': orderId,
            'order-desc': orderDesc || 'Mista King Kitchen Order',
            'redirect-url': EXPAY_REDIRECT_URL,
            'post-url': EXPAY_POST_URL
        });

        if (data.status === 1) {
            res.json({
                success: true,
                token: data.token,
                checkoutUrl: expayCheckoutUrl(data.token),
                orderId: data['order-id']
            });
        } else {
            res.status(400).json({
                success: false,
                error: data.message || 'Payment initiation failed'
            });
        }
    } catch (err) {
        console.error('[EXPAY ERROR]', err.message);
        res.status(500).json({ success: false, error: 'Payment service unavailable' });
    }
});

// GET /api/pay/callback — Handle redirect from ExpressPay after payment
app.get('/api/pay/callback', async (req, res) => {
    const { 'order-id': orderId, token } = req.query;

    if (!token) {
        return res.send(paymentResultHtml('error', 'No payment token received.'));
    }

    try {
        const data = await expayPost(expayQueryUrl(), {
            'merchant-id': EXPAY_MERCHANT_ID,
            'api-key': EXPAY_API_KEY,
            token
        });

        if (data.result === 1) {
            res.send(paymentResultHtml('success', 'Payment approved! Thank you for your order.', {
                orderId: data['order-id'],
                transactionId: data['transaction-id'],
                amount: data.amount,
                currency: data.currency,
                dateProcessed: data['date-processed']
            }));
        } else if (data.result === 4) {
            res.send(paymentResultHtml('pending', 'Payment is pending. You will receive a confirmation shortly.', {
                orderId: data['order-id'],
                token
            }));
        } else {
            res.send(paymentResultHtml('failed',
                data['result-text'] || 'Payment was declined or could not be processed.',
                { orderId: data['order-id'] }
            ));
        }
    } catch (err) {
        console.error('[EXPAY CALLBACK ERROR]', err.message);
        res.send(paymentResultHtml('error', 'Could not verify payment status. Please contact us at 053 046 0039.'));
    }
});

// POST /api/pay/postback — Webhook from ExpressPay for pending MoMo payments
app.post('/api/pay/postback', async (req, res) => {
    const { 'order-id': orderId, token } = req.body;
    console.log(`[EXPAY POSTBACK] order-id: ${orderId}, token: ${token}`);

    if (!token) {
        return res.status(400).send('Missing token');
    }

    try {
        const data = await expayPost(expayQueryUrl(), {
            'merchant-id': EXPAY_MERCHANT_ID,
            'api-key': EXPAY_API_KEY,
            token
        });

        console.log(`[EXPAY POSTBACK] Status: ${data.result} - ${data['result-text']}`);

        if (data.result === 1) {
            console.log(`[EXPAY POSTBACK] Payment confirmed! Order: ${orderId}, Transaction: ${data['transaction-id']}`);
        }

        res.status(200).send('OK');
    } catch (err) {
        console.error('[EXPAY POSTBACK ERROR]', err.message);
        res.status(200).send('OK');
    }
});

// GET /api/pay/status — Query payment status
app.get('/api/pay/status', async (req, res) => {
    const { token } = req.query;

    if (!token) {
        return res.status(400).json({ success: false, error: 'Missing token' });
    }

    try {
        const data = await expayPost(expayQueryUrl(), {
            'merchant-id': EXPAY_MERCHANT_ID,
            'api-key': EXPAY_API_KEY,
            token
        });

        res.json({
            success: data.result === 1,
            result: data.result,
            resultText: data['result-text'],
            orderId: data['order-id'],
            transactionId: data['transaction-id'],
            amount: data.amount,
            currency: data.currency,
            dateProcessed: data['date-processed']
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

function paymentResultHtml(status, message, details) {
    const icons = { success: 'fa-check-circle', failed: 'fa-times-circle', pending: 'fa-clock', error: 'fa-exclamation-triangle' };
    const colors = { success: 'bg-green-100 text-green-700 border-green-200', failed: 'bg-red-100 text-red-700 border-red-200', pending: 'bg-yellow-100 text-yellow-700 border-yellow-200', error: 'bg-red-100 text-red-700 border-red-200' };
    const titles = { success: 'Payment Successful!', failed: 'Payment Failed', pending: 'Payment Pending', error: 'Error' };
    const icon = icons[status] || icons.error;
    const color = colors[status] || colors.error;
    const title = titles[status] || titles.error;

    let detailRows = '';
    if (details) {
        const labels = { orderId: 'Order ID', transactionId: 'Transaction ID', amount: 'Amount', currency: 'Currency', dateProcessed: 'Date', token: 'Token' };
        for (const [key, label] of Object.entries(labels)) {
            if (details[key]) {
                detailRows += `<tr><td class="text-gray-500 pr-4 py-1">${label}</td><td class="font-medium">${details[key]}</td></tr>`;
            }
        }
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>MKK - Payment Status</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Poppins:wght@700;800;900&display=swap" rel="stylesheet">
    <style>body{font-family:'Inter',sans-serif}</style>
</head>
<body class="bg-gray-50 min-h-screen flex items-center justify-center p-4">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-lg border border-gray-100 p-8 text-center">
        <div class="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${color}">
            <i class="fas ${icon} text-2xl"></i>
        </div>
        <h1 class="font-display font-extrabold text-2xl text-gray-900 mb-2" style="font-family:'Poppins',sans-serif">${title}</h1>
        <p class="text-gray-500 text-sm mb-6">${message}</p>
        ${detailRows ? `<table class="w-full text-sm text-left border-t border-gray-100 pt-4">${detailRows}</table>` : ''}
        <a href="/" class="mt-6 inline-flex items-center gap-2 bg-brand-red text-white px-6 py-3 rounded-full font-semibold text-sm hover:bg-red-700 transition" style="background:#D00000">
            <i class="fas fa-home"></i> Back to Home
        </a>
    </div>
</body>
</html>`;
}

// --- Catch-all: serve index.html for SPA routing ---
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --- Start server ---
app.listen(PORT, '0.0.0.0', () => {
    console.log('\n============================================');
    console.log('  MISTA KING KITCHEN — Server Running');
    console.log(`  Port: ${PORT}`);
    console.log(`  URL:  http://localhost:${PORT}`);
    console.log(`  Email: ${transporter ? 'SMTP configured' : 'Console only (set .env for email)'}`);
    console.log(`  Time: ${new Date().toLocaleString()}`);
    console.log('============================================\n');
});
