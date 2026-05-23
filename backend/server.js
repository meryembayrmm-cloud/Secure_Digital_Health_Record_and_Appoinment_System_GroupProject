const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");

const app = express();

app.use(cors());
app.use(express.json());

const SECRET_KEY = "medix_secret_key";


// TEST USERS
const users = [
    {
        email: "patient@gmail.com",
        password: "Patient@123456789",
        role: "patient"
    },
    {
        email: "doctor@gmail.com",
        password: "Doctor@123456789",
        role: "doctor"
    }
];


// LOGIN API
app.post("/login", (req, res) => {

    const { email, password, role } = req.body;

    const user = users.find(
        u =>
            u.email === email &&
            u.password === password &&
            u.role === role
    );

    if (!user) {

        return res.status(401).json({
            message: "Invalid email or password"
        });
    }

    const token = jwt.sign(
        {
            email: user.email,
            role: user.role
        },
        SECRET_KEY,
        {
            expiresIn: "1h"
        }
    );

    res.json({
        message: "Login successful",
        token
    });
});


// TEST ROUTE
app.get("/", (req, res) => {
    res.send("Backend server running with JWT");
});


app.listen(5000, () => {
    console.log("Server running on port 5000");
});