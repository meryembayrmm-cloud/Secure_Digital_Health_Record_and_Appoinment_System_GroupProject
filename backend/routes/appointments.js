const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

function enrich(a) {
  const patient = db.prepare('SELECT id,name,email,patient_type FROM users WHERE id=?').get(a.patient_id);
  const doctor  = db.prepare('SELECT id,name,specialization FROM users WHERE id=?').get(a.doctor_id);
  return { ...a, patient:patient||null, doctor:doctor||null };
}

// GET /api/appointments  — role-based list
// Patient → own appointments (my-appointments.html)
// Doctor  → their appointments (manage-appointments.html, doctor-dashboard.html)
router.get('/', (req, res) => {
  const { userId, role } = req.user;
  let rows;
  if (role==='patient')     rows = db.prepare('SELECT * FROM appointments WHERE patient_id=? ORDER BY date DESC,time DESC').all(userId);
  else if (role==='doctor') rows = db.prepare('SELECT * FROM appointments WHERE doctor_id=? ORDER BY date ASC,time ASC').all(userId);
  else                      rows = db.prepare('SELECT * FROM appointments ORDER BY date ASC,time ASC').all();
  res.json(rows.map(enrich));
});

// GET /api/appointments/stats  — doctor dashboard stat cards
router.get('/stats', authorize('doctor','admin'), (req, res) => {
  const { userId } = req.user;
  const today = new Date().toISOString().split('T')[0];
  const totalPatients = db.prepare("SELECT COUNT(DISTINCT patient_id) AS c FROM appointments WHERE doctor_id=?").get(userId).c;
  const todayAppts    = db.prepare("SELECT COUNT(*) AS c FROM appointments WHERE doctor_id=? AND date=? AND status!='cancelled'").get(userId,today).c;
  const pending       = db.prepare("SELECT COUNT(*) AS c FROM appointments WHERE doctor_id=? AND status='pending'").get(userId).c;
  res.json({ totalPatients, todayAppts, pending });
});

// GET /api/appointments/today  — doctor dashboard today's table
router.get('/today', authorize('doctor','admin'), (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const rows = db.prepare("SELECT * FROM appointments WHERE doctor_id=? AND date=? ORDER BY time ASC").all(req.user.userId,today);
  res.json(rows.map(enrich));
});

// POST /api/appointments  — book new appointment (book-appointment.html)
router.post('/', authorize('patient','admin'), (req, res) => {
  try {
    const { doctorId, date, time, reason, appointmentType } = req.body;
    if (!doctorId||!date||!time) return res.status(400).json({ error:'Doctor, date and time are required.' });
    const doctor = db.prepare("SELECT id,name FROM users WHERE id=? AND role='doctor'").get(doctorId);
    if (!doctor) return res.status(404).json({ error:'Doctor not found.' });
    const conflict = db.prepare("SELECT id FROM appointments WHERE doctor_id=? AND date=? AND time=? AND status NOT IN ('cancelled','rejected')").get(doctorId,date,time);
    if (conflict) return res.status(409).json({ error:'This time slot is already booked. Please choose another time.' });
    const id = uuid();
    db.prepare("INSERT INTO appointments (id,patient_id,doctor_id,date,time,reason,appointment_type,status) VALUES (?,?,?,?,?,?,?,'pending')")
      .run(id,req.user.userId,doctorId,date,time,reason||'',appointmentType||'normal');
    res.status(201).json({ message:`Appointment booked with ${doctor.name} on ${date} at ${time}.`, appointmentId:id });
  } catch(err) { console.error(err); res.status(500).json({ error:'Booking failed.' }); }
});

// PUT /api/appointments/:id  — patient edits appointment (my-appointments.html Edit)
router.put('/:id', authorize('patient'), (req, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id=?').get(req.params.id);
  if (!appt) return res.status(404).json({ error:'Not found.' });
  if (appt.patient_id!==req.user.userId) return res.status(403).json({ error:'Not your appointment.' });
  if (!['pending','approved'].includes(appt.status)) return res.status(400).json({ error:'Cannot edit a '+appt.status+' appointment.' });
  const { date, time, reason } = req.body;
  db.prepare('UPDATE appointments SET date=?,time=?,reason=? WHERE id=?').run(date||appt.date,time||appt.time,reason||appt.reason,req.params.id);
  res.json({ message:'Appointment updated.' });
});

// PATCH /api/appointments/:id/cancel  — cancel + notify waiting list (my-appointments.html Cancel)
router.patch('/:id/cancel', (req, res) => {
  const { userId, role } = req.user;
  const appt = db.prepare('SELECT * FROM appointments WHERE id=?').get(req.params.id);
  if (!appt) return res.status(404).json({ error:'Not found.' });
  if (role==='patient' && appt.patient_id!==userId) return res.status(403).json({ error:'Not your appointment.' });
  if (['cancelled','completed','rejected'].includes(appt.status)) return res.status(400).json({ error:'Cannot cancel: already '+appt.status+'.' });
  db.prepare("UPDATE appointments SET status='cancelled',cancellation_reason=?,cancelled_by=? WHERE id=?")
    .run(req.body.cancellationReason||'No reason given',userId,appt.id);
  // Notify next person on waiting list
  const next = db.prepare("SELECT wl.*,u.name,u.email FROM waiting_list wl JOIN users u ON u.id=wl.patient_id WHERE wl.doctor_id=? AND wl.status='waiting' ORDER BY wl.created_at ASC LIMIT 1").get(appt.doctor_id);
  if (next) {
    db.prepare("UPDATE waiting_list SET status='notified' WHERE id=?").run(next.id);
    console.log(`📬 Slot freed: notified ${next.name} (${next.email}) for ${appt.date} ${appt.time}`);
  }
  res.json({ message:'Appointment cancelled.', waitingListNotified:!!next });
});

// PATCH /api/appointments/:id/status  — doctor: approve/reject/complete (manage-appointments.html)
router.patch('/:id/status', authorize('doctor','admin'), (req, res) => {
  const { status } = req.body;
  if (!['approved','rejected','completed'].includes(status)) return res.status(400).json({ error:'Invalid status.' });
  const appt = db.prepare('SELECT * FROM appointments WHERE id=?').get(req.params.id);
  if (!appt) return res.status(404).json({ error:'Not found.' });
  if (req.user.role==='doctor' && appt.doctor_id!==req.user.userId) return res.status(403).json({ error:'Not your appointment.' });
  db.prepare('UPDATE appointments SET status=? WHERE id=?').run(status,req.params.id);
  res.json({ message:'Appointment marked as '+status+'.' });
});

// POST /api/appointments/waiting-list  — join waiting list
router.post('/waiting-list', authorize('patient'), (req, res) => {
  const { doctorId, preferredDate } = req.body;
  const existing = db.prepare("SELECT id FROM waiting_list WHERE patient_id=? AND doctor_id=? AND status IN ('waiting','notified')").get(req.user.userId,doctorId);
  if (existing) return res.status(409).json({ error:'Already on waiting list for this doctor.' });
  const id = uuid();
  db.prepare('INSERT INTO waiting_list (id,patient_id,doctor_id,preferred_date) VALUES (?,?,?,?)').run(id,req.user.userId,doctorId,preferredDate||null);
  res.status(201).json({ message:'Added to waiting list.', id });
});

module.exports = router;
