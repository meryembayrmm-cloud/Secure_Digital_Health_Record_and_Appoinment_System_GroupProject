# Secure_Digital_Health_Record_and_Appoinment_System_GroupProject
Healthcare web application project
## Database Design
Database Member: Ghazaleh Afarid
## Test Login Credentials

### Doctor Login

Role: doctor

Email:
[doctor@gmail.com]

Password:
Doctor@123456789

### Patient Login

Role: patient

Email:
[patient@gmail.com]

Password:
Patient@123456789

### Users Collection
-name
-email
-password
-role(patient/doctor)
-age
-address
-gender
-createdAt

### Doctor Fields:
-specialty

### Appointments Collection
-patientId
-doctorId
-doctorName
-doctorSpecialty
-date
-time
-status (pending / approved / cancelled / completed)
-symptoms
-appointmentType (Normal / Emergency)
-cancelledAt

### MedicalRecords Collection
-patientId
-doctorId
-date
-diagnosis
-prescription
-notes
-createdAt

## Relationships:
- One patient → many appointments
- One doctor → many appointments
- One patient → many medical records

## Optimization:
- use patientId and doctorId for fast queries
- store doctorName to avoid extra queries
## Authentication & Security Features

Implemented by Beri

### JWT Authentication

* Secure JWT-based login system
* Backend authentication using Express.js
* Role-based login for patients and doctors
* Token storage using localStorage

### Protected Pages

Protected doctor-side pages:

* doctor-dashboard.html
* manage-appointments.html
* patient-records.html

Protected patient-side pages:

* patient-dashboard.html

Unauthorized users are redirected to login page.

### Dynamic Dashboard Handling

Doctor dashboard values dynamically rendered using JavaScript:

* Total Patients
* Today Appointments
* Pending Requests

### Appointment Management Features

Interactive doctor appointment handling:

* Approve appointments
* Reject appointments
* Complete appointments

Appointment statuses update dynamically without page reload.

### Error Handling

Implemented frontend authentication and security checks:

* Invalid token handling
* Invalid role handling
* Unauthorized access protection
* Backend connection error handling
* Secure logout cleanup
