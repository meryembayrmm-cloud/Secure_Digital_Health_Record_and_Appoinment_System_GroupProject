// CHECK LOGIN STATUS

function checkLogin() {

    let loggedIn = localStorage.getItem("loggedIn");

    if (loggedIn === "true") {

        window.location.href = "patient-dashboard.html";

    } else {

        window.location.href = "login.html";
    }
}


// LOGIN FUNCTION

async function loginUser() {

    let role = document.getElementById("role").value;
    let email = document.getElementById("loginEmail").value.trim();
    let password = document.getElementById("loginPassword").value;

    if (role === "") {

        alert("Please select login role");
        return;
    }

    try {

        const response = await fetch("http://localhost:5000/login", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                email,
                password,
                role
            })
        });

        const data = await response.json();

        if (!response.ok) {

            alert(data.message);
            return;
        }

        localStorage.setItem("token", data.token);

        localStorage.setItem("userRole", role);

        localStorage.setItem("loggedIn", "true");

        alert("Login successful!");

        if (role === "patient") {

            window.location.href =
            "patient-dashboard.html";

        } else {

            window.location.href =
            "doctor-dashboard.html";
        }

    } catch (error) {

        console.error(error);

        alert(
        "Unable to connect to server. Please ensure backend is running."
        );
    }
}


// LOGOUT

function logoutUser() {

    localStorage.removeItem("token");

    localStorage.removeItem("userRole");

    localStorage.removeItem("loggedIn");

    window.location.href = "login.html";
}


// REGISTER FUNCTION

function registerUser() {

    let role = document.getElementById("registerRole").value;
    let fullName = document.getElementById("fullName").value.trim();
    let address = document.getElementById("address").value.trim();
    let age = document.getElementById("age").value.trim();
    let gender = document.getElementById("gender").value;
    let phone = document.getElementById("phone").value.trim();
    let email = document.getElementById("email").value.trim();
    let password = document.getElementById("password").value;
    let confirmPassword = document.getElementById("confirmPassword").value;

    if (role === "") {
        alert("Please select a role");
        return;
    }

    let namePattern = /^[A-Za-z ]+$/;

    if (!namePattern.test(fullName)) {
        alert("Name can contain only letters");
        return;
    }

    if (address.length < 5) {
        alert("Please enter a valid address");
        return;
    }

    if (age < 1 || age > 120) {
        alert("Please enter a valid age");
        return;
    }

    if (gender === "") {
        alert("Please select gender");
        return;
    }

    let phonePattern = /^[0-9]{10,15}$/;

    if (!phonePattern.test(phone)) {
        alert("Phone number must contain only numbers");
        return;
    }

    let emailPattern = /^[^ ]+@[^ ]+\.[a-z]{2,3}$/;

    if (!emailPattern.test(email)) {
        alert("Please enter a valid email");
        return;
    }

    let passwordPattern =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{16,}$/;

    if (!passwordPattern.test(password)) {

        alert(
        "Password must contain at least 16 characters, including uppercase, lowercase, number, and special character."
        );

        return;
    }

    if (password !== confirmPassword) {
        alert("Passwords do not match");
        return;
    }

    alert("Registration Successful!");

    window.location.href = "login.html";
}


// BOOK APPOINTMENT FUNCTION

function bookAppointment() {

    let doctor = document.getElementById("doctor").value;
    let date = document.getElementById("appointmentDate").value;
    let time = document.getElementById("appointmentTime").value;
    let symptoms = document.getElementById("symptoms").value.trim();
    let type = document.getElementById("appointmentType").value;

    if (doctor === "") {

        alert("Please select a doctor");
        return;
    }

    if (date === "") {

        alert("Please select appointment date");
        return;
    }

    let today = new Date().toISOString().split("T")[0];

    if (date < today) {

        alert("Past dates are not allowed");
        return;
    }

    if (time === "") {

        alert("Please select appointment time");
        return;
    }

    if (symptoms.length < 10) {

        alert("Symptoms description is too short");
        return;
    }

    if (symptoms.length > 300) {

        alert("Symptoms description is too long");
        return;
    }

    if (type === "") {

        alert("Please select appointment type");
        return;
    }

    let appointmentKey = doctor + date + time;

    if (localStorage.getItem(appointmentKey)) {

        alert("This appointment slot is already booked");
        return;
    }

    localStorage.setItem(appointmentKey, "booked");

    alert("Appointment booked successfully!");

    setTimeout(() => {

        window.location.href = "my-appointments.html";

    }, 1000);
}


// CHECK EDIT RESTRICTION

function editAppointment(date, time, type) {

    let appointmentDateTime = new Date(date + "T" + time);

    let currentTime = new Date();

    let difference =
    (appointmentDateTime - currentTime) / (1000 * 60 * 60);

    if (type === "Normal" && difference < 8) {

        alert(
        "Normal appointments cannot be edited within 8 hours."
        );

        return;
    }

    if (type === "Emergency" && difference < 1) {

        alert(
        "Emergency appointments cannot be edited within 1 hour."
        );

        return;
    }

    localStorage.setItem("editDate", date);
    localStorage.setItem("editTime", time);
    localStorage.setItem("editType", type);

    window.location.href = "edit-appointment.html";
}


// CANCEL APPOINTMENT

function cancelAppointment(date, time, type) {

    let appointmentDateTime = new Date(date + "T" + time);

    let currentTime = new Date();

    let difference =
    (appointmentDateTime - currentTime) / (1000 * 60 * 60);

    if (type === "Normal" && difference < 8) {

        alert(
        "Normal appointments cannot be cancelled within 8 hours."
        );

        return;
    }

    if (type === "Emergency" && difference < 1) {

        alert(
        "Emergency appointments cannot be cancelled within 1 hour."
        );

        return;
    }

    let confirmCancel =
    confirm("Are you sure you want to cancel this appointment?");

    if (confirmCancel) {

        alert("Appointment cancelled successfully!");
    }
}


// LOAD EDIT DATA

window.onload = function () {

    let date =
    document.getElementById("editAppointmentDate");

    let time =
    document.getElementById("editAppointmentTime");

    let type =
    document.getElementById("editAppointmentType");

    if (date && time && type) {

        date.value =
        localStorage.getItem("editDate");

        time.value =
        localStorage.getItem("editTime");

        type.value =
        localStorage.getItem("editType");
    }
};


// SAVE EDITED APPOINTMENT

function saveAppointmentChanges() {

    let date =
    document.getElementById("editAppointmentDate").value;

    let time =
    document.getElementById("editAppointmentTime").value;

    let type =
    document.getElementById("editAppointmentType").value;

    if (date === "") {

        alert("Please select a date");
        return;
    }

    if (time === "") {

        alert("Please select time");
        return;
    }

    let today =
    new Date().toISOString().split("T")[0];

    if (date < today) {

        alert("Past dates are not allowed");
        return;
    }

    alert("Appointment updated successfully!");

    window.location.href = "my-appointments.html";
}


// MEDICAL RECORD SEARCH

function searchRecords() {

    let input =
    document.getElementById("searchInput");

    let filter =
    input.value.toLowerCase();

    let table =
    document.getElementById("recordsTable");

    let tr =
    table.getElementsByTagName("tr");

    for (let i = 1; i < tr.length; i++) {

        let rowText =
        tr[i].textContent.toLowerCase();

        if (rowText.includes(filter)) {

            tr[i].style.display = "";

        } else {

            tr[i].style.display = "none";
        }
    }
}


// DOWNLOAD RECORD

function downloadRecord() {

    alert(
    "Medical record download started securely."
    );
}
function acceptAppointment() {

    document.getElementById("appointmentStatus1").innerText =
    "Approved";

    alert("Appointment approved successfully!");
}

function rejectAppointment() {

    document.getElementById("appointmentStatus1").innerText =
    "Rejected";

    alert("Appointment rejected.");
}
function completeAppointment() {

    document.getElementById("appointmentStatus2").innerText =
    "Completed";

    alert("Appointment marked as completed!");
}
/*
window.addEventListener("load", function () {

    let loggedIn =
    localStorage.getItem("loggedIn");

    if (loggedIn !== "true") {

        alert("Please login first.");

        window.location.href = "login.html";
    }
});
*/