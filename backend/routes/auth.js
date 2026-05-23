const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const crypto   = require('crypto');
const { v4: uuid } = require('uuid');
const db       = require('../db');
const { authenticate } = require('../middleware/auth');
require('dotenv').config();

const router = express.Router();

function auditLog(userId, action, ip, details, success) {
  db.prepare('INSERT INTO audit_logs (id,user_id,action,ip_address,details,success) VALUES (?,?,?,?,?,?)')
    .run(uuid(), userId||null, action, ip, JSON.stringify(details||{}), success===false?0:1);
}

function generateOTP() { return require('crypto').randomInt(100000,999999).toString(); }

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { role, name, address, age, gender, phone, email, password, confirmPassword, patientType, specialization } = req.body;
    if (!role||!name||!email||!password) return res.status(400).json({ error:'Role, name, email and password are required.' });
    if (password !== confirmPassword) return res.status(400).json({ error:'Passwords do not match.' });
    if (password.length < 8) return res.status(400).json({ error:'Password must be at least 8 characters.' });
    if (!['patient','doctor'].includes(role)) return res.status(400).json({ error:'Role must be patient or doctor.' });
    if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return res.status(409).json({ error:'Email already registered.' });
    const passwordHash = await bcrypt.hash(password, 12);
    const id = uuid();
    db.prepare('INSERT INTO users (id,name,email,password,role,patient_type,specialization,phone,address,age,gender) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(id,name,email,passwordHash,role, role==='patient'?(patientType||'regular'):null, role==='doctor'?(specialization||null):null, phone||null, address||null, age?parseInt(age):null, gender||null);
    auditLog(id,'REGISTER',req.ip);
    res.status(201).json({ message:'Registration successful! Please log in.' });
  } catch(err) { console.error(err); res.status(500).json({ error:'Registration failed.' }); }
});

// POST /api/auth/login  (Step 1 of MFA)
router.post('/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;
    if (!email||!password) return res.status(400).json({ error:'Email and password are required.' });
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    const dummy = '$2a$12$dummyhashtopreventtimingattacksonloginxxxxxxxxxxxxxxxxxxx';
    const valid = await bcrypt.compare(password, user?user.password:dummy);
    if (!user||!valid||!user.is_active) { auditLog(user?.id,'LOGIN_FAILED',req.ip,{email},false); return res.status(401).json({ error:'Incorrect email or password.' }); }
    if (role && user.role!==role) return res.status(401).json({ error:`This account is a ${user.role}, not a ${role}.` });
    const otp = generateOTP();
    const expiry = new Date(Date.now()+10*60*1000).toISOString();
    db.prepare('UPDATE users SET otp_code=?,otp_expiry=? WHERE id=?').run(otp,expiry,user.id);
    console.log(`\n🔑 OTP for ${email}: ${otp}\n`);
    auditLog(user.id,'OTP_SENT',req.ip);
    res.json({ message:'Verification code sent.', userId:user.id, devOtp:otp });
  } catch(err) { console.error(err); res.status(500).json({ error:'Login failed.' }); }
});

// POST /api/auth/verify-otp  (Step 2 of MFA)
router.post('/verify-otp', (req, res) => {
  try {
    const { userId, otp } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(userId);
    if (!user) return res.status(404).json({ error:'User not found.' });
    if (!user.otp_code || new Date(user.otp_expiry)<new Date()) return res.status(400).json({ error:'Code expired. Please log in again.' });
    if (user.otp_code!==String(otp)) { auditLog(userId,'OTP_FAILED',req.ip,{},false); return res.status(401).json({ error:'Incorrect code.' }); }
    db.prepare('UPDATE users SET otp_code=NULL,otp_expiry=NULL WHERE id=?').run(userId);
    const token = jwt.sign({ userId:user.id, role:user.role, name:user.name, email:user.email }, process.env.JWT_SECRET, { expiresIn:'8h' });
    auditLog(userId,'LOGIN_SUCCESS',req.ip);
    res.json({ message:'Login successful!', token, user:{ id:user.id, name:user.name, email:user.email, role:user.role, patientType:user.patient_type, specialization:user.specialization } });
  } catch(err) { console.error(err); res.status(500).json({ error:'Verification failed.' }); }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  auditLog(req.user.userId,'LOGOUT',req.ip);
  res.json({ message:'Logged out.' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT id,name,email,role,patient_type,specialization,phone,address,age,gender,created_at FROM users WHERE id=?').get(req.user.userId);
  if (!user) return res.status(404).json({ error:'Not found.' });
  res.json(user);
});

module.exports = router;
