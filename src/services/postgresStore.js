const { randomUUID } = require("crypto");
const { query } = require("../config/database");

function mapUser(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    mobile: row.mobile,
    passwordHash: row.password_hash,
    signupDate: row.signup_date
  };
}

function mapOtpChallenge(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    mobile: row.mobile,
    challengeId: row.challenge_id,
    otpHash: row.otp_hash,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at
  };
}

function mapInterviewSession(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    domain: row.domain,
    questions: row.questions || [],
    startedAt: row.started_at,
    endsAt: row.ends_at,
    status: row.status,
    submittedAt: row.submitted_at
  };
}

function mapInterviewResult(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    sessionId: row.session_id,
    domain: row.domain,
    questions: row.questions || [],
    answers: row.answers || [],
    evaluation: row.evaluation || {},
    attempted: row.attempted,
    totalQuestions: row.total_questions,
    endedBy: row.ended_by,
    submittedAt: row.submitted_at
  };
}

async function findUserByMobile(mobile) {
  const result = await query(
    `SELECT id, email, mobile, password_hash, signup_date
     FROM users
     WHERE mobile = $1
     LIMIT 1`,
    [mobile]
  );
  return mapUser(result.rows[0]);
}

async function createUser({ email, mobile, passwordHash }) {
  const result = await query(
    `INSERT INTO users (id, email, mobile, password_hash, signup_date)
     VALUES ($1, $2, $3, $4, NOW())
     RETURNING id, email, mobile, password_hash, signup_date`,
    [randomUUID(), email, mobile, passwordHash]
  );
  return mapUser(result.rows[0]);
}

async function clearActiveOtpByMobile(mobile) {
  await query(
    `UPDATE otp_challenges
     SET consumed_at = NOW()
     WHERE mobile = $1 AND consumed_at IS NULL`,
    [mobile]
  );
}

async function cleanupExpiredOtp() {
  await query(
    `DELETE FROM otp_challenges
     WHERE expires_at < NOW() - INTERVAL '1 day'`,
    []
  );
}

async function createOtpChallenge({
  userId,
  mobile,
  challengeId,
  otpHash,
  maxAttempts,
  expiresAt
}) {
  const result = await query(
    `INSERT INTO otp_challenges (
      id, user_id, mobile, challenge_id, otp_hash, attempts, max_attempts, expires_at
    )
    VALUES ($1, $2, $3, $4, $5, 0, $6, $7)
    RETURNING id, user_id, mobile, challenge_id, otp_hash, attempts, max_attempts, expires_at, consumed_at`,
    [randomUUID(), userId, mobile, challengeId, otpHash, maxAttempts, expiresAt]
  );
  return mapOtpChallenge(result.rows[0]);
}

async function findOtpChallenge({ mobile, challengeId }) {
  const result = await query(
    `SELECT id, user_id, mobile, challenge_id, otp_hash, attempts, max_attempts, expires_at, consumed_at
     FROM otp_challenges
     WHERE mobile = $1 AND challenge_id = $2
     LIMIT 1`,
    [mobile, challengeId]
  );
  return mapOtpChallenge(result.rows[0]);
}

async function incrementOtpAttempts(id) {
  await query(
    `UPDATE otp_challenges
     SET attempts = attempts + 1
     WHERE id = $1`,
    [id]
  );
}

async function consumeOtpChallenge(id) {
  await query(
    `UPDATE otp_challenges
     SET consumed_at = NOW()
     WHERE id = $1`,
    [id]
  );
}

async function createInterviewSession({
  userId,
  domain,
  questions,
  startedAt,
  endsAt,
  status
}) {
  const result = await query(
    `INSERT INTO interview_sessions (
      id, user_id, domain, questions, started_at, ends_at, status
    )
    VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
    RETURNING id, user_id, domain, questions, started_at, ends_at, status, submitted_at`,
    [randomUUID(), userId, domain, JSON.stringify(questions), startedAt, endsAt, status]
  );
  return mapInterviewSession(result.rows[0]);
}

async function findInterviewSessionByIdAndUser({ sessionId, userId }) {
  const result = await query(
    `SELECT id, user_id, domain, questions, started_at, ends_at, status, submitted_at
     FROM interview_sessions
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [sessionId, userId]
  );
  return mapInterviewSession(result.rows[0]);
}

async function markInterviewSessionSubmitted({ sessionId, submittedAt }) {
  await query(
    `UPDATE interview_sessions
     SET status = 'submitted', submitted_at = $2
     WHERE id = $1`,
    [sessionId, submittedAt]
  );
}

async function createInterviewResult({
  userId,
  sessionId,
  domain,
  questions,
  answers,
  evaluation,
  attempted,
  totalQuestions,
  endedBy,
  submittedAt
}) {
  const result = await query(
    `INSERT INTO interview_results (
      id, user_id, session_id, domain, questions, answers, evaluation,
      attempted, total_questions, ended_by, submitted_at
    )
    VALUES (
      $1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb,
      $8, $9, $10, $11
    )
    RETURNING id, user_id, session_id, domain, questions, answers, evaluation,
              attempted, total_questions, ended_by, submitted_at`,
    [
      randomUUID(),
      userId,
      sessionId,
      domain,
      JSON.stringify(questions),
      JSON.stringify(answers),
      JSON.stringify(evaluation),
      attempted,
      totalQuestions,
      endedBy,
      submittedAt
    ]
  );
  return mapInterviewResult(result.rows[0]);
}

module.exports = {
  findUserByMobile,
  createUser,
  clearActiveOtpByMobile,
  cleanupExpiredOtp,
  createOtpChallenge,
  findOtpChallenge,
  incrementOtpAttempts,
  consumeOtpChallenge,
  createInterviewSession,
  findInterviewSessionByIdAndUser,
  markInterviewSessionSubmitted,
  createInterviewResult
};
