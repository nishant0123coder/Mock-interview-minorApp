const bcrypt = require("bcryptjs");
const { randomInt, randomUUID } = require("crypto");

const {
  clearActiveOtpByMobile,
  cleanupExpiredOtp,
  createOtpChallenge,
  findOtpChallenge,
  incrementOtpAttempts,
  consumeOtpChallenge
} = require("./postgresStore");

const OTP_EXPIRY_SECONDS = Number(process.env.OTP_EXPIRY_SECONDS) || 120;
const MAX_ATTEMPTS = 5;

function generateOtpCode() {
  return String(randomInt(100000, 1000000));
}

async function createAndSendOtp({ userId, mobile }) {
  const otpCode = generateOtpCode();
  const challengeId = randomUUID();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_SECONDS * 1000);

  await cleanupExpiredOtp();
  await clearActiveOtpByMobile(mobile);

  const otpHash = await bcrypt.hash(otpCode, 10);
  await createOtpChallenge({
    userId,
    mobile,
    challengeId,
    otpHash,
    maxAttempts: MAX_ATTEMPTS,
    expiresAt
  });

  // OTP flow for local/manual verification:
  // 1) Generate OTP on backend.
  // 2) Store only hash in DB.
  // 3) Return OTP to frontend so user can view and enter it.

  return {
    challengeId,
    expiresIn: OTP_EXPIRY_SECONDS,
    otpCode
  };
}

async function verifyOtp({ mobile, challengeId, otpCode }) {
  const challenge = await findOtpChallenge({ mobile, challengeId });
  if (!challenge) {
    return { ok: false, message: "No active OTP session. Request OTP again." };
  }

  if (challenge.consumedAt !== null) {
    return { ok: false, message: "OTP already used. Request a new OTP." };
  }

  if (Date.now() > new Date(challenge.expiresAt).getTime()) {
    await consumeOtpChallenge(challenge.id);
    return { ok: false, message: "OTP expired. Request a new OTP." };
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    await consumeOtpChallenge(challenge.id);
    return { ok: false, message: "Too many attempts. Request a new OTP." };
  }

  const isValid = await bcrypt.compare(otpCode, challenge.otpHash);
  if (!isValid) {
    await incrementOtpAttempts(challenge.id);
    return { ok: false, message: "Incorrect OTP." };
  }

  await consumeOtpChallenge(challenge.id);

  return {
    ok: true,
    userId: challenge.userId
  };
}

module.exports = {
  createAndSendOtp,
  verifyOtp
};
