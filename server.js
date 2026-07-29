require('dotenv').config();
const express = require('express');
const compression = require('compression');
const cors = require('cors');
const nodemailer = require('nodemailer');
const path = require('path');
const { sequelize, User, Payment, Order } = require('./database');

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

// --- Database Connection ---
sequelize.authenticate().then(() => {
    console.log('[DB] MySQL connected successfully');
    return sequelize.sync({ alter: true });
}).then(() => {
    console.log('[DB] Models synchronized');
}).catch((err) => {
    console.error('[DB] Connection failed:', err.message);
});

// =============================================
// ADMIN DASHBOARD ROUTES
// =============================================

function adminAuth(req, res, next) {
    const adminToken = req.query.adminToken || req.headers['x-admin-token'];
    if (adminToken && adminToken === process.env.ADMIN_TOKEN) {
        return next();
    }
    if (req.path === '/admin/login') return next();
    res.redirect('/admin/login');
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// GET /admin/login — Admin login page
app.get('/admin/login', (req, res) => {
    const token = process.env.ADMIN_TOKEN || '';
    if (!token) {
        return res.send(adminHtml('error', 'Admin token not configured. Set ADMIN_TOKEN in .env file.'));
    }
    const provided = req.query.token || '';
    if (provided === token) {
        res.redirect('/admin/dashboard');
        return;
    }
    res.send(adminHtml('login', null));
});

// GET /admin/logout
app.get('/admin/logout', (req, res) => {
    res.redirect('/admin/login');
});

// GET /admin/dashboard — Analytics dashboard
app.get('/admin/dashboard', adminAuth, async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStr = today.toISOString();

        const totalPayments = await Payment.count();
        const todayPayments = await Payment.count({ where: { createdAt: { [sequelize.Op.gte]: todayStr } } });
        const totalRevenue = await Payment.sum('amount', { where: { status: 'approved' } });
        const todayRevenue = await Payment.sum('amount', { where: { status: 'approved', createdAt: { [sequelize.Op.gte]: todayStr } } });
        const totalUsers = await User.count();
        const pendingPayments = await Payment.count({ where: { status: 'pending' } });
        const approvedPayments = await Payment.count({ where: { status: 'approved' } });
        const failedPayments = await Payment.count({ where: { status: 'declined' } });
        const totalOrders = await Order.count();

        const recentPayments = await Payment.findAll({
            order: [['createdAt', 'DESC']],
            limit: 10,
            raw: true
        });

        const paymentByMethod = await Payment.findAll({
            attributes: ['paymentMethod', [sequelize.fn('COUNT', sequelize.col('id')), 'count'], [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
            group: ['paymentMethod'],
            raw: true
        });

        res.send(adminDashboardHtml({
            totalPayments, todayPayments, totalRevenue, todayRevenue,
            totalUsers, pendingPayments, approvedPayments, failedPayments,
            totalOrders, recentPayments, paymentByMethod
        }));
    } catch (err) {
        console.error('[ADMIN DASHBOARD ERROR]', err.message);
        res.status(500).send('Dashboard error: ' + escapeHtml(err.message));
    }
});

// GET /admin/orders — List all orders/payments
app.get('/admin/orders', adminAuth, async (req, res) => {
    try {
        const payments = await Payment.findAll({
            order: [['createdAt', 'DESC']],
            limit: 100,
            raw: true
        });
        res.send(adminOrdersHtml(payments));
    } catch (err) {
        res.status(500).send(escapeHtml(err.message));
    }
});

// GET /admin/users — List all users
app.get('/admin/users', adminAuth, async (req, res) => {
    try {
        const users = await User.findAll({
            order: [['createdAt', 'DESC']],
            limit: 100,
            raw: true
        });
        res.send(adminUsersHtml(users));
    } catch (err) {
        res.status(500).send(escapeHtml(err.message));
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
        // Save payment record to DB
        const payment = await Payment.create({
            orderId,
            firstName: firstname,
            lastName: lastname,
            email,
            phone: phonenumber,
            amount,
            currency: 'GHS',
            description: orderDesc,
            status: 'pending'
        });

        // Also find/create user
        let user = await User.findOne({ where: { email } });
        if (!user) {
            user = await User.create({
                firstName: firstname,
                lastName: lastname,
                email,
                phone: phonenumber
            });
        }
        await payment.update({ userId: user.id });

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
            await payment.update({ token: data.token });
            res.json({
                success: true,
                token: data.token,
                checkoutUrl: expayCheckoutUrl(data.token),
                orderId: data['order-id']
            });
        } else {
            await payment.update({ status: 'failed', resultText: data.message || 'Payment initiation failed' });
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

        // Update payment record in DB
        const payment = await Payment.findOne({ where: { token } });
        if (payment) {
            if (data.result === 1) {
                await payment.update({
                    status: 'approved',
                    resultText: data['result-text'],
                    transactionId: data['transaction-id'],
                    dateProcessed: data['date-processed'],
                    paymentMethod: data.payment_option,
                    paidFrom: data['paid-from'],
                    paymentOption: data.payment_option,
                    amount: data.amount
                });
            } else if (data.result === 4) {
                await payment.update({ status: 'pending', resultText: data['result-text'] });
            } else {
                await payment.update({ status: 'declined', resultText: data['result-text'] });
            }
        }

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

        // Update payment record in DB
        const payment = await Payment.findOne({ where: { token } });
        if (payment) {
            if (data.result === 1) {
                await payment.update({
                    status: 'approved',
                    resultText: data['result-text'],
                    transactionId: data['transaction-id'],
                    dateProcessed: data['date-processed'],
                    paymentMethod: data.payment_option,
                    paidFrom: data['paid-from'],
                    paymentOption: data.payment_option,
                    amount: data.amount
                });
                console.log(`[EXPAY POSTBACK] Payment confirmed! Order: ${orderId}, Transaction: ${data['transaction-id']}`);
            } else {
                await payment.update({ status: 'pending', resultText: data['result-text'] });
            }
        }

        res.status(200).send('OK');
    } catch (err) {
        console.error('[EXPAY POSTBACK ERROR]', err.message);
        res.status(200).send('OK');
    }
});

// GET /api/pay/status — Query payment status from DB
app.get('/api/pay/status', async (req, res) => {
    const { token } = req.query;

    if (!token) {
        return res.status(400).json({ success: false, error: 'Missing token' });
    }

    try {
        const payment = await Payment.findOne({ where: { token }, raw: true });
        if (!payment) {
            return res.status(404).json({ success: false, error: 'Payment not found' });
        }

        // Also query ExpressPay for latest status
        try {
            const data = await expayPost(expayQueryUrl(), {
                'merchant-id': EXPAY_MERCHANT_ID,
                'api-key': EXPAY_API_KEY,
                token
            });

            if (data.result === 1 && payment.status !== 'approved') {
                await payment.update({
                    status: 'approved',
                    resultText: data['result-text'],
                    transactionId: data['transaction-id'],
                    dateProcessed: data['date-processed'],
                    paymentMethod: data.payment_option,
                    paidFrom: data['paid-from'],
                    paymentOption: data.payment_option,
                    amount: data.amount
                });
            }
        } catch (e) {
            // If query fails, return DB status
        }

        res.json({
            success: payment.status === 'approved',
            result: payment.status,
            resultText: payment.resultText,
            orderId: payment.orderId,
            transactionId: payment.transactionId,
            amount: payment.amount,
            currency: payment.currency,
            dateProcessed: payment.dateProcessed,
            paymentMethod: payment.paymentMethod,
            paidFrom: payment.paidFrom,
            date: payment.createdAt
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

function adminHtml(type, data) {
    if (type === 'login') {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin Login — MKK POS</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
</head>
<body class="bg-gray-900 min-h-screen flex items-center justify-center p-4" style="font-family:'Inter',sans-serif">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8">
        <div class="text-center mb-8">
            <h1 class="font-extrabold text-2xl text-brand-dark">Mista King Kitchen</h1>
            <p class="text-gray-500 text-sm mt-1">Admin Dashboard</p>
        </div>
        <form id="loginForm" class="space-y-4">
            <div>
                <label class="block text-sm font-semibold text-gray-700 mb-1">Access Token</label>
                <input type="password" id="adminToken" required
                       class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-red focus:ring-2 focus:ring-red-100 outline-none transition text-sm bg-gray-50"
                       placeholder="Enter admin token">
            </div>
            <button type="submit" class="w-full bg-brand-red text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-redHover transition">
                <i class="fas fa-sign-in-alt mr-2"></i> Login
            </button>
        </form>
        <p id="loginError" class="hidden text-red-600 text-sm text-center mt-4"></p>
    </div>
    <script>
        document.getElementById('loginForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            const token = document.getElementById('adminToken').value.trim();
            const errEl = document.getElementById('loginError');
            errEl.classList.add('hidden');
            try {
                const res = await fetch('/admin/login?token=' + encodeURIComponent(token));
                if (res.redirected) { window.location.href = res.url; }
                else { errEl.textContent = 'Invalid token'; errEl.classList.remove('hidden'); }
            } catch(err) { errEl.textContent = 'Connection error'; errEl.classList.remove('hidden'); }
        });
    </script>
</body>
</html>`;
    }
    if (type === 'error') {
        return `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:2rem"><h1>Error</h1><p>${escapeHtml(data)}</p></body></html>`;
    }
    return '';
}

function adminDashboardHtml(data) {
    const fmt = (n) => n != null ? Number(n).toFixed(2) : '0.00';
    const pbm = (data.paymentByMethod || []).map(m =>
        `<tr><td class="px-4 py-3 capitalize">${escapeHtml(m.paymentMethod || 'Unknown')}</td><td class="px-4 py-3 text-right font-semibold">${m.count || 0}</td><td class="px-4 py-3 text-right font-semibold">GHS ${fmt(m.total)}</td></tr>`
    ).join('');

    const rp = (data.recentPayments || []).map(p => {
        const sc = { approved: 'bg-green-100 text-green-700', pending: 'bg-yellow-100 text-yellow-700', declined: 'bg-red-100 text-red-700' };
        const cls = sc[p.status] || 'bg-gray-100 text-gray-700';
        return `<tr><td class="px-4 py-3 text-sm">${escapeHtml(p.orderId)}</td><td class="px-4 py-3 text-sm">${escapeHtml(p.firstName + ' ' + p.lastName)}</td><td class="px-4 py-3 text-right text-sm font-semibold">GHS ${fmt(p.amount)}</td><td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-semibold ${cls}">${p.status}</span></td><td class="px-4 py-3 text-xs text-gray-500">${new Date(p.createdAt).toLocaleString()}</td></tr>`;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin Dashboard — MKK POS</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Poppins:wght@700;800;900&display=swap" rel="stylesheet">
    <style>body{font-family:'Inter',sans-serif}</style>
</head>
<body class="bg-gray-100">
    <nav class="bg-brand-dark text-white px-4 py-3 flex items-center justify-between">
        <h1 class="font-display font-extrabold text-lg"><span class="text-brand-red">MKK</span> Admin</h1>
        <div class="flex gap-4 text-sm">
            <a href="/admin/dashboard" class="hover:text-brand-red transition">Dashboard</a>
            <a href="/admin/orders" class="hover:text-brand-red transition">Orders</a>
            <a href="/admin/users" class="hover:text-brand-red transition">Users</a>
            <a href="/admin/logout" class="hover:text-brand-red transition">Logout</a>
        </div>
    </nav>
    <div class="max-w-7xl mx-auto px-4 py-8">
        <h2 class="font-display font-extrabold text-2xl text-gray-900 mb-6">Dashboard Overview</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <p class="text-gray-500 text-xs uppercase tracking-wider">Total Revenue</p>
                <p class="text-3xl font-extrabold text-brand-red mt-1">GHS ${fmt(data.totalRevenue)}</p>
                <p class="text-green-600 text-xs mt-1">Today: GHS ${fmt(data.todayRevenue)}</p>
            </div>
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <p class="text-gray-500 text-xs uppercase tracking-wider">Total Payments</p>
                <p class="text-3xl font-extrabold text-gray-900 mt-1">${data.totalPayments}</p>
                <p class="text-green-600 text-xs mt-1">Today: ${data.todayPayments}</p>
            </div>
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <p class="text-gray-500 text-xs uppercase tracking-wider">Total Users</p>
                <p class="text-3xl font-extrabold text-gray-900 mt-1">${data.totalUsers}</p>
            </div>
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <p class="text-gray-500 text-xs uppercase tracking-wider">Pending</p>
                <p class="text-3xl font-extrabold text-yellow-600 mt-1">${data.pendingPayments}</p>
            </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <h3 class="font-bold text-lg mb-4">Payment Methods</h3>
                <div class="overflow-x-auto">
                    <table class="w-full text-sm"><thead><tr class="border-b"><th class="text-left py-2">Method</th><th class="text-right py-2">Count</th><th class="text-right py-2">Total</th></tr></thead><tbody>${pbm || '<tr><td colspan="3" class="text-center py-4 text-gray-400">No data</td></tr>'}</tbody></table>
                </div>
            </div>
            <div class="bg-white rounded-xl p-6 shadow-sm border">
                <h3 class="font-bold text-lg mb-4">Recent Payments</h3>
                <div class="overflow-x-auto">
                    <table class="w-full text-sm"><thead><tr class="border-b"><th class="text-left py-2">Order ID</th><th class="text-left py-2">Customer</th><th class="text-right py-2">Amount</th><th class="text-left py-2">Status</th><th class="text-left py-2">Date</th></tr></thead><tbody>${rp || '<tr><td colspan="5" class="text-center py-4 text-gray-400">No payments yet</td></tr>'}</tbody></table>
                </div>
            </div>
        </div>
    </div>
</body>
</html>`;
}

function adminOrdersHtml(payments) {
    const fmt = (n) => n != null ? Number(n).toFixed(2) : '0.00';
    const rows = payments.map(p => {
        const sc = { approved: 'bg-green-100 text-green-700', pending: 'bg-yellow-100 text-yellow-700', declined: 'bg-red-100 text-red-700' };
        const cls = sc[p.status] || 'bg-gray-100 text-gray-700';
        return `<tr><td class="px-4 py-3 text-sm font-mono">${escapeHtml(p.orderId)}</td><td class="px-4 py-3 text-sm">${escapeHtml(p.firstName + ' ' + p.lastName)}</td><td class="px-4 py-3 text-sm">${escapeHtml(p.email)}</td><td class="px-4 py-3 text-sm">${escapeHtml(p.phone)}</td><td class="px-4 py-3 text-right font-semibold">GHS ${fmt(p.amount)}</td><td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-semibold ${cls}">${p.status}</span></td><td class="px-4 py-3 text-xs text-gray-500">${new Date(p.createdAt).toLocaleString()}</td></tr>`;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Orders — MKK Admin</title>
<script src="https://cdn.tailwindcss.com"></script><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css"></head>
<body class="bg-gray-100"><nav class="bg-brand-dark text-white px-4 py-3 flex items-center justify-between">
<h1 class="font-display font-extrabold text-lg"><span class="text-brand-red">MKK</span> Admin</h1>
<div class="flex gap-4 text-sm"><a href="/admin/dashboard" class="hover:text-brand-red">Dashboard</a><a href="/admin/orders" class="text-brand-red">Orders</a><a href="/admin/users" class="hover:text-brand-red">Users</a><a href="/admin/logout" class="hover:text-brand-red">Logout</a></div></nav>
<div class="max-w-7xl mx-auto px-4 py-8"><h2 class="font-display font-extrabold text-2xl mb-6">All Orders (${payments.length})</h2>
<div class="bg-white rounded-xl shadow-sm border overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b bg-gray-50"><th class="text-left px-4 py-3">Order ID</th><th class="text-left px-4 py-3">Customer</th><th class="text-left px-4 py-3">Email</th><th class="text-left px-4 py-3">Phone</th><th class="text-right px-4 py-3">Amount</th><th class="text-left px-4 py-3">Status</th><th class="text-left px-4 py-3">Date</th></tr></thead><tbody>${rows}</tbody></table></div></div></body></html>`;
}

function adminUsersHtml(users) {
    const rows = users.map(u => `<tr><td class="px-4 py-3">${escapeHtml(u.firstName + ' ' + u.lastName)}</td><td class="px-4 py-3 text-sm">${escapeHtml(u.email)}</td><td class="px-4 py-3 text-sm">${escapeHtml(u.phone)}</td><td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">${escapeHtml(u.role)}</span></td><td class="px-4 py-3 text-xs text-gray-500">${new Date(u.createdAt).toLocaleString()}</td></tr>`).join('');

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Users — MKK Admin</title>
<script src="https://cdn.tailwindcss.com"></script></head>
<body class="bg-gray-100"><nav class="bg-brand-dark text-white px-4 py-3 flex items-center justify-between">
<h1 class="font-display font-extrabold text-lg"><span class="text-brand-red">MKK</span> Admin</h1>
<div class="flex gap-4 text-sm"><a href="/admin/dashboard" class="hover:text-brand-red">Dashboard</a><a href="/admin/orders" class="hover:text-brand-red">Orders</a><a href="/admin/users" class="text-brand-red">Users</a><a href="/admin/logout" class="hover:text-brand-red">Logout</a></div></nav>
<div class="max-w-7xl mx-auto px-4 py-8"><h2 class="font-display font-extrabold text-2xl mb-6">Users (${users.length})</h2>
<div class="bg-white rounded-xl shadow-sm border overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b bg-gray-50"><th class="text-left px-4 py-3">Name</th><th class="text-left px-4 py-3">Email</th><th class="text-left px-4 py-3">Phone</th><th class="text-left px-4 py-3">Role</th><th class="text-left px-4 py-3">Created</th></tr></thead><tbody>${rows}</tbody></table></div></div></body></html>`;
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
