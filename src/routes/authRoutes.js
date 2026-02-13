const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { createAndSendOtp, verifyOtp } = require("../services/otpService");
const { createUser, findUserByMobile } = require("../services/postgresStore");
const {
  isValidEmail,
  isValidMobile,
  isStrongPassword,
  sanitizeText
} = require("../utils/validators");
const {
  sanitizeMobileInput,
  normalizeMobile,
  isValidNormalizedMobile
} = require("../utils/mobile");

const router = express.Router();

router.post("/signup", async (req, res) => {
  try {
    const email = sanitizeText(req.body.email).toLowerCase();
    const rawMobile = sanitizeMobileInput(req.body.mobile);
    const mobile = normalizeMobile(rawMobile);
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirmPassword || "");

    if (!email || !rawMobile || !password || !confirmPassword) {
      return res.status(400).json({ message: "All fields are required." });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email." });
    }

    if (!isValidMobile(rawMobile) || !isValidNormalizedMobile(mobile)) {
      return res
        .status(400)
        .json({ message: "Mobile number must be 10-15 digits." });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters and include upper, lower, number, and special character."
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const existing = await findUserByMobile(mobile);
    if (existing) {
      return res
        .status(409)
        .json({ message: "Mobile number is already registered." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await createUser({
      email,
      mobile,
      passwordHash
    });

    return res.status(201).json({
      message: "Signup successful. Please login to continue."
    });
  } catch (error) {
    if (error && error.code === "23505") {
      return res
        .status(409)
        .json({ message: "Mobile number is already registered." });
    }
    return res.status(500).json({ message: "Signup failed." });
  }
});

router.post("/login/request-otp", async (req, res) => {
  try {
    const rawMobile = sanitizeMobileInput(req.body.mobile);
    const mobile = normalizeMobile(rawMobile);
    const password = String(req.body.password || "");

    if (!rawMobile || !password) {
      return res
        .status(400)
        .json({ message: "Mobile number and password are required." });
    }

    if (!isValidMobile(rawMobile) || !isValidNormalizedMobile(mobile)) {
      return res
        .status(400)
        .json({ message: "Mobile number must be 10-15 digits." });
    }

    const user = await findUserByMobile(mobile);
    if (!user) {
      return res.status(401).json({ message: "Invalid mobile or password." });
    }

    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      return res.status(401).json({ message: "Invalid mobile or password." });
    }

    // OTP flow:
    // 1) Generate OTP on backend and store only hash in DB.
    // 2) Return OTP to frontend for manual entry.
    // 3) Require OTP verification before issuing login token.
    const otpSession = await createAndSendOtp({
      userId: user.id,
      mobile
    });

    return res.json({
      message: "OTP generated successfully.",
      challengeId: otpSession.challengeId,
      expiresIn: otpSession.expiresIn,
      otp: otpSession.otpCode
    });
  } catch (error) {
    return res
      .status(500)
      .json({ message: error.message || "Failed to generate OTP." });
  }
});

router.post("/login/verify-otp", async (req, res) => {
  try {
    const rawMobile = sanitizeMobileInput(req.body.mobile);
    const mobile = normalizeMobile(rawMobile);
    const otp = sanitizeText(req.body.otp);
    const challengeId = sanitizeText(req.body.challengeId);

    if (!rawMobile || !otp || !challengeId) {
      return res
        .status(400)
        .json({ message: "Mobile, OTP, and challengeId are required." });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: "Enter a valid 6-digit OTP." });
    }

    const user = await findUserByMobile(mobile);
    if (!user) {
      return res.status(401).json({ message: "User not found." });
    }

    const otpResult = await verifyOtp({
      mobile,
      challengeId,
      otpCode: otp
    });
    if (!otpResult.ok) {
      return res.status(401).json({ message: otpResult.message });
    }

    const token = jwt.sign(
      { userId: String(user.id), mobile: user.mobile, email: user.email },
      process.env.JWT_SECRET || "dev-secret",
      { expiresIn: "2h" }
    );

    return res.json({
      message: "Login successful.",
      token,
      user: {
        id: String(user.id),
        email: user.email,
        mobile: user.mobile
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "OTP verification failed." });
  }
});

module.exports = router;
