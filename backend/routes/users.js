'use strict';
const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const router = express.Router();
router.use(authenticate);

// GET /api/users/doctors — populates book-appointment.html dropdown
router.get('/doctors', (req, res) => {
  res.json(db.prepare("SELECT id,name,specialization FROM users WHERE role='doctor' AND is_active=1 ORDER BY name ASC").all());
});

// GET /api/users/patients — for doctor/admin
router.get('/patients', authorize('doctor', 'admin'), (req, res) => {
  res.json(db.prepare("SELECT id,name,age,email,phone,patient_type,created_at FROM users WHERE role='patient' AND is_active=1 ORDER BY name ASC").all());
});

// GET /api/users/dashboard — patient dashboard stats
router.get('/dashboard', authorize('patient'), (req, res) => {
  const { userId } = req.user;
  const total    = db.prepare("SELECT COUNT(*) AS c FROM appointments WHERE patient_id=?").get(userId).c;
  const upcoming = db.prepare("SELECT COUNT(*) AS c FROM appointments WHERE patient_id=? AND status IN ('pending','approved')").get(userId).c;
  const records  = db.prepare("SELECT COUNT(*) AS c FROM medical_records WHERE patient_id=?").get(userId).c;
  res.json({ totalAppointments: total, upcomingAppointments: upcoming, medicalRecords: records });
});

module.exports = router;
