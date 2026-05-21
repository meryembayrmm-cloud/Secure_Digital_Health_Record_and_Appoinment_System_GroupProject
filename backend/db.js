const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'medix.db'));

// Performance settings
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Create all tables ────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id             TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    email          TEXT UNIQUE NOT NULL,
    password       TEXT NOT NULL,
    role           TEXT NOT NULL DEFAULT 'patient',
    patient_type   TEXT DEFAULT 'regular',
    specialization TEXT,
    phone          TEXT,
    address        TEXT,
    age            INTEGER,
    gender         TEXT,
    is_active      INTEGER DEFAULT 1,
    otp_code       TEXT,
    otp_expiry     TEXT,
    created_at     TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id                  TEXT PRIMARY KEY,
    patient_id          TEXT NOT NULL,
    doctor_id           TEXT NOT NULL,
    date                TEXT NOT NULL,
    time                TEXT NOT NULL,
    status              TEXT DEFAULT 'pending',
    reason              TEXT,
    appointment_type    TEXT DEFAULT 'normal',
    cancellation_reason TEXT,
    cancelled_by        TEXT,
    created_at          TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (patient_id) REFERENCES users(id),
    FOREIGN KEY (doctor_id)  REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS medical_records (
    id             TEXT PRIMARY KEY,
    patient_id     TEXT NOT NULL,
    doctor_id      TEXT NOT NULL,
    appointment_id TEXT,
    diagnosis      TEXT NOT NULL,
    notes          TEXT,
    record_type    TEXT DEFAULT 'consultation',
    encrypted_data TEXT,
    iv             TEXT,
    visit_date     TEXT NOT NULL,
    created_at     TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (patient_id) REFERENCES users(id),
    FOREIGN KEY (doctor_id)  REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS waiting_list (
    id             TEXT PRIMARY KEY,
    patient_id     TEXT NOT NULL,
    doctor_id      TEXT NOT NULL,
    preferred_date TEXT,
    status         TEXT DEFAULT 'waiting',
    created_at     TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (patient_id) REFERENCES users(id),
    FOREIGN KEY (doctor_id)  REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id         TEXT PRIMARY KEY,
    user_id    TEXT,
    action     TEXT NOT NULL,
    ip_address TEXT,
    details    TEXT,
    success    INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

module.exports = db;
