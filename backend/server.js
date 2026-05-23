
require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const rateLimit    = require('express-rate-limit');
const path         = require('path');

const app = express();

// ── Security middleware ───────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*' }));
app.use(express.json());

// Rate limiting (protects against brute-force)
app.use('/api/', rateLimit({ windowMs:15*60*1000, max:300 }));
app.use('/api/auth/login',      rateLimit({ windowMs:15*60*1000, max:15, message:{ error:'Too many login attempts. Try again in 15 minutes.' } }));
app.use('/api/auth/verify-otp', rateLimit({ windowMs:15*60*1000, max:15, message:{ error:'Too many attempts. Try again in 15 minutes.' } }));

// ── Serve original frontend files ─────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',         require('./routes/auth'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/medical',      require('./routes/medical'));
app.use('/api/users',        require('./routes/users'));

// Health check
app.get('/api/health', (req, res) => res.json({ status:'OK', timestamp:new Date().toISOString() }));

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('❌', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log('\n┌─────────────────────────────────────────┐');
  console.log(`│   🏥 MediX Server running on port ${PORT}   │`);
  console.log('└─────────────────────────────────────────┘');
  console.log(`\n   Frontend: http://localhost:${PORT}`);
  console.log(`   API Base: http://localhost:${PORT}/api\n`);
  console.log('   Endpoints:');
  console.log('   POST   /api/auth/register');
  console.log('   POST   /api/auth/login');
  console.log('   POST   /api/auth/verify-otp');
  console.log('   GET    /api/auth/me');
  console.log('   GET    /api/users/doctors');
  console.log('   GET    /api/users/dashboard');
  console.log('   GET    /api/appointments');
  console.log('   POST   /api/appointments');
  console.log('   PATCH  /api/appointments/:id/cancel');
  console.log('   PATCH  /api/appointments/:id/status');
  console.log('   GET    /api/appointments/stats');
  console.log('   GET    /api/medical');
  console.log('   POST   /api/medical');
  console.log('   GET    /api/medical/patients\n');
});

