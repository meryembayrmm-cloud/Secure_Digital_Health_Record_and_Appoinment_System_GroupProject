// ════════════════════════════════════════════════════════════════
//  MediX  —  Frontend API Client
//  Connects every HTML page to the Node.js backend at port 5000
// ════════════════════════════════════════════════════════════════

const API_URL = 'http://localhost:5000/api';

// ── Auth helpers (localStorage) ──────────────────────────────────
const getToken = ()  => localStorage.getItem('medix_token');
const getUser  = ()  => JSON.parse(localStorage.getItem('medix_user') || 'null');
const saveAuth = (token, user) => {
  localStorage.setItem('medix_token', token);
  localStorage.setItem('medix_user', JSON.stringify(user));
};
const clearAuth = () => {
  localStorage.removeItem('medix_token');
  localStorage.removeItem('medix_user');
};

// ── Generic API fetch wrapper ─────────────────────────────────────
async function api(endpoint, options = {}) {
  const token = getToken();
  const response = await fetch(API_URL + endpoint, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': 'Bearer ' + token } : {})
    },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// ── Toast notification ────────────────────────────────────────────
function showToast(message, type = 'success') {
  // Remove existing toast
  document.querySelector('.medix-toast')?.remove();
  const toast = document.createElement('div');
  toast.className = 'medix-toast';
  toast.textContent = message;
  toast.style.cssText = [
    'position:fixed', 'top:20px', 'right:20px', 'z-index:9999',
    'padding:14px 22px', 'border-radius:10px', 'color:#fff',
    'font-family:Arial,sans-serif', 'font-size:14px', 'font-weight:bold',
    'box-shadow:0 4px 15px rgba(0,0,0,0.25)',
    'background:' + (type === 'success' ? '#28a745' : '#dc3545'),
    'transition:opacity 0.4s ease'
  ].join(';');
  document.body.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 400); }, 3500);
}

// ── Guard: redirect if not logged in ─────────────────────────────
function requireLogin(expectedRole) {
  const user = getUser();
  if (!user || !getToken()) {
    window.location.href = 'login.html';
    return null;
  }
  if (expectedRole && user.role !== expectedRole && user.role !== 'admin') {
    showToast('Access denied.', 'error');
    window.location.href = user.role === 'doctor' ? 'doctor-dashboard.html' : 'patient-dashboard.html';
    return null;
  }
  return user;
}

// ── Logout (attached to all sidebar logout links) ─────────────────
function setupLogout() {
  document.querySelectorAll('a[href="login.html"]').forEach(link => {
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      try { await api('/auth/logout', { method: 'POST' }); } catch (_) {}
      clearAuth();
      window.location.href = 'login.html';
    });
  });
}

// ════════════════════════════════════════════════════════════════
//  PAGE: login.html
// ════════════════════════════════════════════════════════════════
async function initLogin() {
  const form = document.querySelector('form');
  if (!form) return;

  let pendingUserId = null; // Set after step 1, used in step 2

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]') || form.querySelector('.btn');

    // ── Step 2: OTP verification ──────────────────────────────
    if (pendingUserId) {
      const otpInput = document.getElementById('otp-input');
      const otp = otpInput ? otpInput.value.trim() : '';
      if (otp.length !== 6) { showToast('Please enter the 6-digit code.', 'error'); return; }
      btn.textContent = 'Verifying...';
      btn.disabled = true;
      try {
        const res = await api('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({ userId: pendingUserId, otp })
        });
        saveAuth(res.token, res.user);
        showToast('Login successful! Redirecting...');
        setTimeout(() => {
          window.location.href = res.user.role === 'doctor' ? 'doctor-dashboard.html' : 'patient-dashboard.html';
        }, 900);
      } catch (err) {
        showToast(err.message, 'error');
        btn.textContent = 'Verify Code';
        btn.disabled = false;
      }
      return;
    }

    // ── Step 1: email + password ──────────────────────────────
    const selects  = form.querySelectorAll('select');
    const inputs   = form.querySelectorAll('input');
    const role     = selects[0]?.value;
    const email    = inputs[0]?.value;
    const password = inputs[1]?.value;

    if (!role)  { showToast('Please select your role.', 'error'); return; }
    if (!email || !password) { showToast('Email and password are required.', 'error'); return; }

    btn.textContent = 'Sending code...';
    btn.disabled = true;

    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, role })
      });
      pendingUserId = res.userId;

      // Inject OTP input into the form
      const otpBox = document.createElement('div');
      otpBox.innerHTML = `
        <label style="display:block;margin-top:10px;font-weight:bold">Verification Code</label>
        <input id="otp-input" type="text" maxlength="6" placeholder="Enter 6-digit code"
          style="width:100%;padding:12px;margin:10px 0;border-radius:8px;border:1px solid #ccc;
                 letter-spacing:8px;font-size:22px;text-align:center;">
        <p style="background:#e8f4fd;padding:8px;border-radius:6px;font-size:13px;color:#0056b3">
          💡 Dev mode — your OTP: <strong>${res.devOtp}</strong>
        </p>`;
      btn.parentNode.insertBefore(otpBox, btn);

      btn.textContent = 'Verify Code';
      btn.disabled = false;
      showToast('Check your email for a verification code.');
    } catch (err) {
      showToast(err.message, 'error');
      btn.textContent = 'Login';
      btn.disabled = false;
    }
  });
}

// ════════════════════════════════════════════════════════════════
//  PAGE: register.html
// ════════════════════════════════════════════════════════════════
async function initRegister() {
  const form = document.querySelector('form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const selects = form.querySelectorAll('select');
    const inputs  = form.querySelectorAll('input');
    const btn     = form.querySelector('button[type="submit"]') || form.querySelector('.btn');

    const role            = selects[0]?.value;
    const name            = inputs[0]?.value;
    const address         = inputs[1]?.value;
    const age             = inputs[2]?.value;
    const gender          = selects[1]?.value;
    const phone           = inputs[3]?.value;
    const email           = inputs[4]?.value;
    const password        = inputs[5]?.value;
    const confirmPassword = inputs[6]?.value;

    btn.textContent = 'Registering...';
    btn.disabled = true;

    try {
      await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ role, name, address, age, gender, phone, email, password, confirmPassword })
      });
      showToast('Registered successfully! Redirecting to login...');
      setTimeout(() => window.location.href = 'login.html', 1500);
    } catch (err) {
      showToast(err.message, 'error');
      btn.textContent = 'Register';
      btn.disabled = false;
    }
  });
}

// ════════════════════════════════════════════════════════════════
//  PAGE: patient-dashboard.html
// ════════════════════════════════════════════════════════════════
async function initPatientDashboard() {
  const user = requireLogin('patient');
  if (!user) return;

  // Update welcome text with real name
  const h1 = document.querySelector('h1');
  if (h1) h1.textContent = `Welcome, ${user.name} 👋`;

  // Load live stats
  try {
    const stats = await api('/users/dashboard');
    const cards = document.querySelectorAll('.card');
    if (cards[0]) cards[0].querySelector('p').textContent = 'You have ' + stats.upcomingAppointments + ' upcoming appointment(s).';
    if (cards[1]) cards[1].querySelector('p').textContent = stats.totalAppointments + ' total appointment(s).';
    if (cards[2]) cards[2].querySelector('p').textContent = stats.medicalRecords + ' medical record(s) on file.';
  } catch (_) {}

  setupLogout();
}

// ════════════════════════════════════════════════════════════════
//  PAGE: doctor-dashboard.html
// ════════════════════════════════════════════════════════════════
async function initDoctorDashboard() {
  const user = requireLogin('doctor');
  if (!user) return;

  const h1 = document.querySelector('h1');
  if (h1) h1.textContent = `Welcome, ${user.name} 👨‍⚕️`;

  // Load stat cards
  try {
    const stats = await api('/appointments/stats');
    const cardPs = document.querySelectorAll('.card p');
    if (cardPs[0]) cardPs[0].textContent = stats.totalPatients;
    if (cardPs[1]) cardPs[1].textContent = stats.todayAppts;
    if (cardPs[2]) cardPs[2].textContent = stats.pending;
  } catch (_) {}

  // Load today's appointments table
  try {
    const appts = await api('/appointments/today');
    const tables = document.querySelectorAll('.appointments-table');
    if (tables[0]) {
      tables[0].querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());
      if (appts.length === 0) {
        tables[0].insertAdjacentHTML('beforeend', '<tr><td colspan="3" style="color:#999;padding:15px">No appointments today.</td></tr>');
      } else {
        appts.forEach(a => {
          const color = { pending:'orange', approved:'green', completed:'#007bff', cancelled:'red' }[a.status] || '#333';
          tables[0].insertAdjacentHTML('beforeend', `<tr>
            <td>${a.patient?.name || '—'}</td>
            <td>${a.time}</td>
            <td style="color:${color};font-weight:bold">${capitalize(a.status)}</td>
          </tr>`);
        });
      }
    }
  } catch (_) {}

  setupLogout();
}

// ════════════════════════════════════════════════════════════════
//  PAGE: book-appointment.html
// ════════════════════════════════════════════════════════════════
async function initBookAppointment() {
  const user = requireLogin('patient');
  if (!user) return;

  // Populate doctor dropdown from live API
  const doctorSelect = document.querySelector('select');
  if (doctorSelect) {
    try {
      const doctors = await api('/users/doctors');
      doctorSelect.innerHTML = '<option value="">Choose Doctor</option>';
      doctors.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = `${d.name} - ${d.specialization}`;
        doctorSelect.appendChild(opt);
      });
    } catch (_) {}
  }

  const form = document.querySelector('form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const selects = form.querySelectorAll('select');
    const inputs  = form.querySelectorAll('input');
    const btn     = form.querySelector('button[type="submit"]') || form.querySelector('.btn');

    const doctorId       = selects[0]?.value;
    const date           = inputs[0]?.value;
    const time           = inputs[1]?.value;
    const reason         = form.querySelector('textarea')?.value;
    const appointmentType = selects[1]?.value?.toLowerCase() || 'normal';

    if (!doctorId) { showToast('Please select a doctor.', 'error'); return; }
    if (!date)     { showToast('Please select a date.', 'error'); return; }
    if (!time)     { showToast('Please select a time.', 'error'); return; }

    btn.textContent = 'Booking...';
    btn.disabled = true;

    try {
      const res = await api('/appointments', {
        method: 'POST',
        body: JSON.stringify({ doctorId, date, time, reason, appointmentType })
      });
      showToast(res.message);
      setTimeout(() => window.location.href = 'my-appointments.html', 1500);
    } catch (err) {
      showToast(err.message, 'error');
      btn.textContent = 'Book Appointment';
      btn.disabled = false;
    }
  });

  setupLogout();
}

// ════════════════════════════════════════════════════════════════
//  PAGE: my-appointments.html  (patient)
// ════════════════════════════════════════════════════════════════
async function initMyAppointments() {
  const user = requireLogin('patient');
  if (!user) return;

  const table = document.querySelector('.appointments-table');
  if (!table) return;
  table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());

  try {
    const appts = await api('/appointments');
    if (appts.length === 0) {
      table.insertAdjacentHTML('beforeend', `<tr><td colspan="5" style="color:#999;padding:20px">
        No appointments yet. <a href="book-appointment.html" style="color:#007bff">Book one now!</a>
      </td></tr>`);
      return;
    }
    appts.forEach(a => {
      const color    = statusColor(a.status);
      const canAct   = ['pending','approved'].includes(a.status);
      table.insertAdjacentHTML('beforeend', `<tr>
        <td>${a.doctor?.name || '—'}</td>
        <td>${a.date}</td>
        <td>${a.time}</td>
        <td style="color:${color};font-weight:bold">${capitalize(a.status)}</td>
        <td>
          ${canAct ? `
            <button class="edit-btn" onclick="editAppointment('${a.id}','${a.date}','${a.time}','${a.reason||''}')">Edit</button>
            <button class="cancel-btn" onclick="cancelAppointment('${a.id}')">Cancel</button>
          ` : '<span style="color:#999">—</span>'}
        </td>
      </tr>`);
    });
  } catch (err) { showToast(err.message, 'error'); }

  setupLogout();
}

window.cancelAppointment = async function(id) {
  if (!confirm('Are you sure you want to cancel this appointment?')) return;
  try {
    await api(`/appointments/${id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ cancellationReason: 'Cancelled by patient' })
    });
    showToast('Appointment cancelled successfully.');
    setTimeout(() => location.reload(), 900);
  } catch (err) { showToast(err.message, 'error'); }
};

window.editAppointment = function(id, date, time, reason) {
  // Build an inline edit form in a simple modal
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center';
  modal.innerHTML = `
    <div style="background:#fff;padding:30px;border-radius:15px;width:350px;box-shadow:0 10px 30px rgba(0,0,0,0.3)">
      <h3 style="color:#007bff;margin-bottom:20px">Edit Appointment</h3>
      <label>Date</label>
      <input id="edit-date" type="date" value="${date}" style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc">
      <label>Time</label>
      <input id="edit-time" type="time" value="${time}" style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc">
      <label>Reason</label>
      <textarea id="edit-reason" rows="2" style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc">${reason}</textarea>
      <div style="display:flex;gap:10px;margin-top:10px">
        <button id="save-edit" style="flex:1;padding:10px;background:#007bff;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:15px">Save</button>
        <button id="close-edit" style="flex:1;padding:10px;background:#ccc;border:none;border-radius:8px;cursor:pointer;font-size:15px">Cancel</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  document.getElementById('close-edit').onclick = () => modal.remove();
  document.getElementById('save-edit').onclick = async () => {
    const newDate   = document.getElementById('edit-date').value;
    const newTime   = document.getElementById('edit-time').value;
    const newReason = document.getElementById('edit-reason').value;
    try {
      await api(`/appointments/${id}`, { method:'PUT', body: JSON.stringify({ date:newDate, time:newTime, reason:newReason }) });
      showToast('Appointment updated!');
      modal.remove();
      setTimeout(() => location.reload(), 900);
    } catch (err) { showToast(err.message, 'error'); }
  };
};

// ════════════════════════════════════════════════════════════════
//  PAGE: manage-appointments.html  (doctor)
// ════════════════════════════════════════════════════════════════
async function initManageAppointments() {
  const user = requireLogin('doctor');
  if (!user) return;

  const table = document.querySelector('.appointments-table');
  if (!table) return;
  table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());

  try {
    const appts = await api('/appointments');
    if (appts.length === 0) {
      table.insertAdjacentHTML('beforeend', '<tr><td colspan="5" style="color:#999;padding:20px">No appointments found.</td></tr>');
      return;
    }
    appts.forEach(a => {
      const color   = statusColor(a.status);
      let actions   = '<span style="color:#999">—</span>';
      if (a.status === 'pending') {
        actions = `
          <button class="edit-btn" onclick="setApptStatus('${a.id}','approved')">Accept</button>
          <button class="cancel-btn" onclick="setApptStatus('${a.id}','rejected')">Reject</button>`;
      } else if (a.status === 'approved') {
        actions = `<button class="edit-btn" onclick="setApptStatus('${a.id}','completed')">Complete</button>`;
      }
      table.insertAdjacentHTML('beforeend', `<tr>
        <td>${a.patient?.name || '—'}</td>
        <td>${a.date}</td>
        <td>${a.time}</td>
        <td style="color:${color};font-weight:bold">${capitalize(a.status)}</td>
        <td>${actions}</td>
      </tr>`);
    });
  } catch (err) { showToast(err.message, 'error'); }

  setupLogout();
}

window.setApptStatus = async function(id, status) {
  try {
    await api(`/appointments/${id}/status`, { method:'PATCH', body: JSON.stringify({ status }) });
    showToast(`Appointment ${status}.`);
    setTimeout(() => location.reload(), 900);
  } catch (err) { showToast(err.message, 'error'); }
};

// ════════════════════════════════════════════════════════════════
//  PAGE: medical-records.html  (patient views their own records)
// ════════════════════════════════════════════════════════════════
async function initMedicalRecords() {
  const user = requireLogin();
  if (!user) return;

  const table = document.querySelector('.records-table');
  if (!table) return;
  table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());

  let allRecords = [];

  const render = (records) => {
    table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());
    if (records.length === 0) {
      table.insertAdjacentHTML('beforeend', '<tr><td colspan="4" style="color:#999;padding:20px">No records found.</td></tr>');
      return;
    }
    records.forEach(r => {
      table.insertAdjacentHTML('beforeend', `<tr>
        <td>${r.visit_date}</td>
        <td>${r.diagnosis}</td>
        <td>${r.notes || '—'}</td>
        <td>
          <a href="#" class="btn"
             style="width:auto;padding:6px 16px;font-size:13px;display:inline-block"
             onclick="downloadRecord(event,'${r.visit_date}','${r.diagnosis}','${(r.notes||'').replace(/'/g,'\\\'')}')"
          >Download</a>
        </td>
      </tr>`);
    });
  };

  try {
    allRecords = await api('/medical');
    render(allRecords);
  } catch (err) { showToast(err.message, 'error'); }

  const searchBox = document.querySelector('.search-box');
  if (searchBox) {
    searchBox.addEventListener('input', () => {
      const q = searchBox.value.toLowerCase();
      render(allRecords.filter(r =>
        r.diagnosis?.toLowerCase().includes(q) || r.notes?.toLowerCase().includes(q)
      ));
    });
  }

  setupLogout();
}

window.downloadRecord = function(e, date, diagnosis, notes) {
  e.preventDefault();
  const content = `MediX Medical Record\n${'='.repeat(40)}\nDate:      ${date}\nDiagnosis: ${diagnosis}\nNotes:     ${notes}\n${'='.repeat(40)}\nGenerated: ${new Date().toLocaleString()}`;
  const blob = new Blob([content], { type: 'text/plain' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `MediX_Record_${date}.txt`;
  a.click(); URL.revokeObjectURL(url);
};

// ════════════════════════════════════════════════════════════════
//  PAGE: patient-records.html  (doctor views their patients)
// ════════════════════════════════════════════════════════════════
async function initPatientRecords() {
  const user = requireLogin('doctor');
  if (!user) return;

  const table = document.querySelector('.appointments-table');
  if (!table) return;
  table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());

  let allPatients = [];

  const render = (patients) => {
    table.querySelectorAll('tr:not(:first-child)').forEach(r => r.remove());
    if (patients.length === 0) {
      table.insertAdjacentHTML('beforeend', '<tr><td colspan="4" style="color:#999;padding:20px">No patients found.</td></tr>');
      return;
    }
    patients.forEach(p => {
      table.insertAdjacentHTML('beforeend', `<tr>
        <td>${p.name}</td>
        <td>${p.age || '—'}</td>
        <td>${p.last_visit || 'No visits yet'}</td>
        <td>
          <button class="edit-btn" onclick="viewPatient('${p.id}','${p.name}')">View</button>
          <button class="cancel-btn" onclick="addMedicalRecord('${p.id}')">Update</button>
        </td>
      </tr>`);
    });
  };

  try {
    allPatients = await api('/medical/patients');
    render(allPatients);
  } catch (err) { showToast(err.message, 'error'); }

  const searchBox = document.querySelector('.search-box');
  if (searchBox) {
    searchBox.addEventListener('input', () => {
      const q = searchBox.value.toLowerCase();
      render(allPatients.filter(p => p.name?.toLowerCase().includes(q)));
    });
  }

  setupLogout();
}

window.viewPatient = async function(patientId, name) {
  try {
    const records = await api(`/medical/patient/${patientId}`);
    const info = records.length
      ? records.map(r => `📅 ${r.visit_date}  |  🩺 ${r.diagnosis}\n📝 ${r.notes || 'No notes'}`).join('\n\n')
      : 'No medical records found for this patient.';
    alert(`Medical Records — ${name}\n${'═'.repeat(45)}\n\n${info}`);
  } catch (err) { showToast(err.message, 'error'); }
};

window.addMedicalRecord = function(patientId) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center';
  modal.innerHTML = `
    <div style="background:#fff;padding:30px;border-radius:15px;width:380px;box-shadow:0 10px 30px rgba(0,0,0,0.3)">
      <h3 style="color:#007bff;margin-bottom:20px">Add Medical Record</h3>
      <label>Diagnosis *</label>
      <input id="rec-diag" type="text" placeholder="e.g. Hypertension" style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc">
      <label>Notes</label>
      <textarea id="rec-notes" rows="3" placeholder="Treatment, observations..." style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc"></textarea>
      <label>Visit Date *</label>
      <input id="rec-date" type="date" value="${new Date().toISOString().split('T')[0]}" style="width:100%;padding:10px;margin:8px 0;border-radius:8px;border:1px solid #ccc">
      <div style="display:flex;gap:10px;margin-top:12px">
        <button id="save-rec" style="flex:1;padding:10px;background:#007bff;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:15px">Save</button>
        <button id="close-rec" style="flex:1;padding:10px;background:#ccc;border:none;border-radius:8px;cursor:pointer;font-size:15px">Cancel</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  document.getElementById('close-rec').onclick = () => modal.remove();
  document.getElementById('save-rec').onclick = async () => {
    const diagnosis = document.getElementById('rec-diag').value.trim();
    const notes     = document.getElementById('rec-notes').value.trim();
    const visitDate = document.getElementById('rec-date').value;
    if (!diagnosis) { showToast('Diagnosis is required.', 'error'); return; }
    try {
      await api('/medical', { method:'POST', body: JSON.stringify({ patientId, diagnosis, notes, visitDate }) });
      showToast('Medical record added successfully!');
      modal.remove();
      setTimeout(() => location.reload(), 900);
    } catch (err) { showToast(err.message, 'error'); }
  };
};

// ════════════════════════════════════════════════════════════════
//  Utilities
// ════════════════════════════════════════════════════════════════
function capitalize(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; }
function statusColor(status) {
  return { pending:'orange', approved:'green', completed:'#007bff', cancelled:'red', rejected:'#c82333' }[status] || '#333';
}

// ════════════════════════════════════════════════════════════════
//  Auto-init: detect page and run the right function
// ════════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const pageMap = {
    'login.html':               initLogin,
    'register.html':            initRegister,
    'patient-dashboard.html':   initPatientDashboard,
    'doctor-dashboard.html':    initDoctorDashboard,
    'book-appointment.html':    initBookAppointment,
    'my-appointments.html':     initMyAppointments,
    'manage-appointments.html': initManageAppointments,
    'medical-records.html':     initMedicalRecords,
    'patient-records.html':     initPatientRecords,
  };
  if (pageMap[page]) pageMap[page]();
});
