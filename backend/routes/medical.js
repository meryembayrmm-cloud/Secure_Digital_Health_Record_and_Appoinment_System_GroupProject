'use strict';
const express = require('express');
const crypto  = require('crypto');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const router = express.Router();
router.use(authenticate);

const KEY = () => Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
const encrypt = (text) => {
  const iv = crypto.randomBytes(16);
  const c  = crypto.createCipheriv('aes-256-gcm', KEY(), iv);
  const e  = Buffer.concat([c.update(String(text || ''), 'utf8'), c.final()]);
  const t  = c.getAuthTag();
  return { encryptedData: Buffer.concat([t, e]).toString('hex'), iv: iv.toString('hex') };
};
const decrypt = (hexData, hexIv) => {
  try {
    const iv = Buffer.from(hexIv, 'hex');
    const b  = Buffer.from(hexData, 'hex');
    const d  = crypto.createDecipheriv('aes-256-gcm', KEY(), iv);
    d.setAuthTag(b.subarray(0, 16));
    return Buffer.concat([d.update(b.subarray(16)), d.final()]).toString('utf8');
  } catch { return '[encrypted]'; }
};
const enrich = (r) => {
  const patient = db.prepare('SELECT id,name,age,email FROM users WHERE id=?').get(r.patient_id);
  const doctor  = db.prepare('SELECT id,name,specialization FROM users WHERE id=?').get(r.doctor_id);
  let notes = r.notes;
  if (r.encrypted_data && r.iv) notes = decrypt(r.encrypted_data, r.iv);
  return { ...r, notes, patient: patient || null, doctor: doctor || null };
};

// GET /api/medical — role-based (medical-records.html + patient-records.html)
router.get('/', (req, res) => {
  const { userId, role } = req.user;
  let rows;
  if      (role === 'patient') rows = db.prepare('SELECT * FROM medical_records WHERE patient_id=? ORDER BY visit_date DESC').all(userId);
  else if (role === 'doctor')  rows = db.prepare('SELECT * FROM medical_records WHERE doctor_id=? ORDER BY visit_date DESC').all(userId);
  else                         rows = db.prepare('SELECT * FROM medical_records ORDER BY visit_date DESC').all();
  res.json(rows.map(enrich));
});

// GET /api/medical/patients — doctor's patient list with last visit
router.get('/patients', authorize('doctor', 'admin'), (req, res) => {
  const { userId } = req.user;
  const patients = db.prepare(`
    SELECT DISTINCT u.id, u.name, u.age, u.email, u.patient_type,
      (SELECT MAX(visit_date) FROM medical_records WHERE patient_id=u.id AND doctor_id=?) AS last_visit
    FROM users u
    INNER JOIN appointments a ON a.patient_id=u.id AND a.doctor_id=?
    ORDER BY u.name ASC
  `).all(userId, userId);
  res.json(patients);
});

// GET /api/medical/patient/:patientId
router.get('/patient/:patientId', authorize('doctor', 'admin'), (req, res) => {
  const rows = db.prepare('SELECT * FROM medical_records WHERE patient_id=? ORDER BY visit_date DESC').all(req.params.patientId);
  res.json(rows.map(enrich));
});

// POST /api/medical — create record
router.post('/', authorize('doctor', 'admin'), (req, res) => {
  const { patientId, diagnosis, notes, recordType, visitDate, appointmentId } = req.body;
  if (!patientId || !diagnosis || !visitDate)
    return res.status(400).json({ error: 'patientId, diagnosis and visitDate are required.' });
  const patient = db.prepare("SELECT id FROM users WHERE id=? AND role='patient'").get(patientId);
  if (!patient) return res.status(404).json({ error: 'Patient not found.' });
  const { encryptedData, iv } = encrypt(notes || '');
  const id = uuid();
  db.prepare(`INSERT INTO medical_records (id,patient_id,doctor_id,appointment_id,diagnosis,notes,record_type,encrypted_data,iv,visit_date)
              VALUES (?,?,?,?,?,?,?,?,?,?)`).run(id, patientId, req.user.userId, appointmentId||null, diagnosis, notes||'', recordType||'consultation', encryptedData, iv, visitDate);
  res.status(201).json({ message: 'Medical record saved.', recordId: id });
});

// PUT /api/medical/:id — update record
router.put('/:id', authorize('doctor', 'admin'), (req, res) => {
  const { diagnosis, notes, recordType } = req.body;
  const record = db.prepare('SELECT * FROM medical_records WHERE id=?').get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Record not found.' });
  if (req.user.role === 'doctor' && record.doctor_id !== req.user.userId)
    return res.status(403).json({ error: 'You can only edit your own records.' });
  const { encryptedData, iv } = encrypt(notes ?? record.notes ?? '');
  db.prepare('UPDATE medical_records SET diagnosis=?,notes=?,record_type=?,encrypted_data=?,iv=? WHERE id=?')
    .run(diagnosis??record.diagnosis, notes??record.notes, recordType??record.record_type, encryptedData, iv, req.params.id);
  res.json({ message: 'Record updated.' });
});

module.exports = router;
