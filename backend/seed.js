// Run once: node backend/seed.js
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const crypto = require('crypto');
const db = require('./db');

async function seed() {
  console.log('\n🌱 Seeding MediX database...\n');

  const hash = (pw) => bcrypt.hash(pw, 12);

  // ── Doctors (match the frontend dropdown in book-appointment.html) ──────────
  const doctors = [
    { name:'Dr. Silva',    email:'silva@medix.com',    spec:'General Physician' },
    { name:'Dr. Perera',   email:'perera@medix.com',   spec:'Dentist' },
    { name:'Dr. Fernando', email:'fernando@medix.com', spec:'Cardiologist' },
  ];
  for (const d of doctors) {
    if (!db.prepare('SELECT id FROM users WHERE email=?').get(d.email)) {
      db.prepare("INSERT INTO users (id,name,email,password,role,specialization) VALUES (?,?,?,?,'doctor',?)")
        .run(uuid(), d.name, d.email, await hash('Doctor123!'), d.spec);
      console.log(`  ✅ Doctor: ${d.name} | ${d.email} | password: Doctor123!`);
    } else console.log(`  ⚠️  Already exists: ${d.email}`);
  }

  // ── Patients ────────────────────────────────────────────────────────────────
  const patients = [
    { name:'John Doe',   email:'john@example.com', age:28, type:'regular' },
    { name:'Mary Silva', email:'mary@example.com', age:34, type:'chronic' },
  ];
  for (const p of patients) {
    if (!db.prepare('SELECT id FROM users WHERE email=?').get(p.email)) {
      db.prepare("INSERT INTO users (id,name,email,password,role,patient_type,age) VALUES (?,?,?,?,'patient',?,?)")
        .run(uuid(), p.name, p.email, await hash('Patient123!'), p.type, p.age);
      console.log(`  ✅ Patient: ${p.name} | ${p.email} | password: Patient123!`);
    } else console.log(`  ⚠️  Already exists: ${p.email}`);
  }

  // ── Sample Appointments ─────────────────────────────────────────────────────
  const john  = db.prepare("SELECT id FROM users WHERE email='john@example.com'").get();
  const mary  = db.prepare("SELECT id FROM users WHERE email='mary@example.com'").get();
  const silva = db.prepare("SELECT id FROM users WHERE email='silva@medix.com'").get();
  const perera= db.prepare("SELECT id FROM users WHERE email='perera@medix.com'").get();

  if (john && silva && !db.prepare('SELECT id FROM appointments WHERE patient_id=? AND doctor_id=?').get(john.id,silva.id)) {
    db.prepare("INSERT INTO appointments (id,patient_id,doctor_id,date,time,reason,appointment_type,status) VALUES (?,?,?,?,?,?,?,?)")
      .run(uuid(),john.id,silva.id,'2026-05-05','10:00','Flu symptoms','normal','pending');
    db.prepare("INSERT INTO appointments (id,patient_id,doctor_id,date,time,reason,appointment_type,status) VALUES (?,?,?,?,?,?,?,?)")
      .run(uuid(),mary.id,perera.id,'2026-05-05','11:30','Routine dental check','normal','approved');
    console.log('  ✅ Sample appointments created');
  }

  // ── Sample Medical Records (AES encrypted) ──────────────────────────────────
  const KEY = Buffer.from(process.env.ENCRYPTION_KEY,'hex');
  function encrypt(text) {
    const iv=crypto.randomBytes(16), c=crypto.createCipheriv('aes-256-gcm',KEY,iv);
    const enc=Buffer.concat([c.update(text,'utf8'),c.final()]), tag=c.getAuthTag();
    return { encryptedData:Buffer.concat([tag,enc]).toString('hex'), iv:iv.toString('hex') };
  }
  if (john && silva && !db.prepare('SELECT id FROM medical_records WHERE patient_id=?').get(john.id)) {
    const e1 = encrypt('Paracetamol 500mg twice daily. Rest and fluids recommended.');
    db.prepare('INSERT INTO medical_records (id,patient_id,doctor_id,diagnosis,notes,record_type,encrypted_data,iv,visit_date) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(uuid(),john.id,silva.id,'Flu','Fever 38.5°C, cough, sore throat','consultation',e1.encryptedData,e1.iv,'2026-04-20');
    const e2 = encrypt('Routine cleaning done. No cavities. Next visit in 6 months.');
    db.prepare('INSERT INTO medical_records (id,patient_id,doctor_id,diagnosis,notes,record_type,encrypted_data,iv,visit_date) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(uuid(),mary.id,perera.id,'Dental Check','Routine cleaning performed','consultation',e2.encryptedData,e2.iv,'2026-03-15');
    console.log('  ✅ Sample medical records created (AES-256-GCM encrypted)');
  }

  console.log('\n✅ Seeding complete!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Login credentials:');
  console.log('  Doctor:  silva@medix.com    / Doctor123!');
  console.log('  Doctor:  perera@medix.com   / Doctor123!');
  console.log('  Doctor:  fernando@medix.com / Doctor123!');
  console.log('  Patient: john@example.com   / Patient123!');
  console.log('  Patient: mary@example.com   / Patient123!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

seed().catch(console.error);
