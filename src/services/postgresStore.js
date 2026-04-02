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
    currentStreak: Number(row.current_streak || 0),
    bestStreak: Number(row.best_streak || 0),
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
    questionLimit: Number(row.question_limit || 5),
    currentDifficulty: String(row.current_difficulty || "medium"),
    currentQuestion: row.current_question || null,
    questionStartedAt: row.question_started_at,
    answeredCount: Number(row.answered_count || 0),
    correctCount: Number(row.correct_count || 0),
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

function mapInterviewAttempt(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    sessionId: row.session_id,
    userId: row.user_id,
    domain: row.domain,
    topic: row.topic,
    questionId: row.question_id,
    difficulty: row.difficulty,
    prompt: row.prompt,
    userAnswer: row.user_answer,
    correctAnswer: row.correct_answer,
    explanation: row.explanation,
    feedback: row.feedback,
    score: Number(row.score || 0),
    isCorrect: Boolean(row.is_correct),
    timeTakenSeconds: Number(row.time_taken_seconds || 0),
    timedOut: Boolean(row.timed_out),
    createdAt: row.created_at
  };
}

function getBadgeByStreak(streak) {
  if (streak >= 10) {
    return "Legend Learner";
  }
  if (streak >= 5) {
    return "Consistency Star";
  }
  if (streak >= 3) {
    return "Focused Learner";
  }
  return streak > 0 ? "Getting Started" : "No Active Badge";
}

async function findUserByMobile(mobile) {
  const result = await query(
    `SELECT id, email, mobile, password_hash, current_streak, best_streak, signup_date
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
     RETURNING id, email, mobile, password_hash, current_streak, best_streak, signup_date`,
    [randomUUID(), email, mobile, passwordHash]
  );
  return mapUser(result.rows[0]);
}

async function updateUserStreakByScore({ userId, score }) {
  const current = await query(
    `SELECT current_streak, best_streak
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );

  const existing = current.rows[0] || { current_streak: 0, best_streak: 0 };
  const nextCurrentStreak = score >= 70 ? Number(existing.current_streak || 0) + 1 : 0;
  const nextBestStreak = Math.max(Number(existing.best_streak || 0), nextCurrentStreak);
  const badge = getBadgeByStreak(nextCurrentStreak);

  await query(
    `UPDATE users
     SET current_streak = $2,
         best_streak = $3,
         last_result_date = CURRENT_DATE
     WHERE id = $1`,
    [userId, nextCurrentStreak, nextBestStreak]
  );

  return {
    currentStreak: nextCurrentStreak,
    bestStreak: nextBestStreak,
    badge
  };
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
  questions = [],
  startedAt,
  endsAt,
  status,
  questionLimit = 5,
  currentDifficulty = "medium",
  currentQuestion = null,
  questionStartedAt = null,
  answeredCount = 0,
  correctCount = 0
}) {
  const result = await query(
    `INSERT INTO interview_sessions (
      id, user_id, domain, questions, question_limit, current_difficulty, current_question,
      question_started_at, answered_count, correct_count, started_at, ends_at, status
    )
    VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13)
    RETURNING id, user_id, domain, questions, question_limit, current_difficulty,
              current_question, question_started_at, answered_count, correct_count,
              started_at, ends_at, status, submitted_at`,
    [
      randomUUID(),
      userId,
      domain,
      JSON.stringify(questions),
      questionLimit,
      currentDifficulty,
      JSON.stringify(currentQuestion),
      questionStartedAt,
      answeredCount,
      correctCount,
      startedAt,
      endsAt,
      status
    ]
  );
  return mapInterviewSession(result.rows[0]);
}

async function findInterviewSessionByIdAndUser({ sessionId, userId }) {
  const result = await query(
    `SELECT id, user_id, domain, questions, question_limit, current_difficulty,
            current_question, question_started_at, answered_count, correct_count,
            started_at, ends_at, status, submitted_at
     FROM interview_sessions
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [sessionId, userId]
  );
  return mapInterviewSession(result.rows[0]);
}

async function updateInterviewSessionProgress({
  sessionId,
  questions,
  currentQuestion,
  currentDifficulty,
  questionStartedAt,
  answeredCount,
  correctCount
}) {
  const result = await query(
    `UPDATE interview_sessions
     SET questions = $2::jsonb,
         current_question = $3::jsonb,
         current_difficulty = $4,
         question_started_at = $5,
         answered_count = $6,
         correct_count = $7
     WHERE id = $1
     RETURNING id, user_id, domain, questions, question_limit, current_difficulty,
               current_question, question_started_at, answered_count, correct_count,
               started_at, ends_at, status, submitted_at`,
    [
      sessionId,
      JSON.stringify(Array.isArray(questions) ? questions : []),
      JSON.stringify(currentQuestion),
      currentDifficulty,
      questionStartedAt,
      answeredCount,
      correctCount
    ]
  );
  return mapInterviewSession(result.rows[0]);
}

async function markInterviewSessionSubmitted({ sessionId, submittedAt }) {
  await query(
    `UPDATE interview_sessions
     SET status = 'submitted',
         submitted_at = $2,
         current_question = NULL
     WHERE id = $1`,
    [sessionId, submittedAt]
  );
}

async function createInterviewAttempt({
  sessionId,
  userId,
  domain,
  topic,
  questionId,
  difficulty,
  prompt,
  userAnswer,
  correctAnswer,
  explanation,
  feedback,
  score,
  isCorrect,
  timeTakenSeconds,
  timedOut
}) {
  const result = await query(
    `INSERT INTO interview_question_attempts (
      id, session_id, user_id, domain, topic, question_id, difficulty, prompt,
      user_answer, correct_answer, explanation, feedback, score, is_correct,
      time_taken_seconds, timed_out
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, $13, $14,
      $15, $16
    )
    RETURNING id, session_id, user_id, domain, topic, question_id, difficulty, prompt,
              user_answer, correct_answer, explanation, feedback, score, is_correct,
              time_taken_seconds, timed_out, created_at`,
    [
      randomUUID(),
      sessionId,
      userId,
      domain,
      topic || "General",
      questionId,
      difficulty,
      prompt,
      userAnswer || "",
      correctAnswer || "",
      explanation || "",
      feedback || "",
      Math.max(0, Math.min(10, Number(score) || 0)),
      Boolean(isCorrect),
      Math.max(0, Number(timeTakenSeconds) || 0),
      Boolean(timedOut)
    ]
  );

  return mapInterviewAttempt(result.rows[0]);
}

async function getInterviewAttemptsBySession(sessionId) {
  const result = await query(
    `SELECT id, session_id, user_id, domain, topic, question_id, difficulty, prompt,
            user_answer, correct_answer, explanation, feedback, score, is_correct,
            time_taken_seconds, timed_out, created_at
     FROM interview_question_attempts
     WHERE session_id = $1
     ORDER BY created_at ASC`,
    [sessionId]
  );

  return result.rows.map(mapInterviewAttempt);
}

async function getRecentQuestionPrompts({ userId, domain, limit = 20 }) {
  const result = await query(
    `SELECT DISTINCT prompt
     FROM interview_question_attempts
     WHERE user_id = $1 AND domain = $2
     ORDER BY prompt
     LIMIT $3`,
    [userId, domain, limit]
  );
  return result.rows.map((row) => String(row.prompt || "").trim()).filter(Boolean);
}

async function getWeakTopicsForUser({ userId, domain, limit = 3 }) {
  const result = await query(
    `SELECT topic, AVG(score)::float AS avg_score, COUNT(*)::int AS attempts
     FROM interview_question_attempts
     WHERE user_id = $1 AND domain = $2
     GROUP BY topic
     HAVING COUNT(*) >= 1
     ORDER BY avg_score ASC, attempts DESC
     LIMIT $3`,
    [userId, domain, limit]
  );

  return result.rows.map((row) => ({
    topic: String(row.topic || "General"),
    avgScore: Number(row.avg_score || 0),
    attempts: Number(row.attempts || 0)
  }));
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
    ON CONFLICT (session_id) DO UPDATE
      SET evaluation = EXCLUDED.evaluation,
          attempted = EXCLUDED.attempted,
          total_questions = EXCLUDED.total_questions,
          ended_by = EXCLUDED.ended_by,
          submitted_at = EXCLUDED.submitted_at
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

async function getUserResultsHistory({ userId, limit = 15 }) {
  const result = await query(
    `SELECT id, user_id, session_id, domain, questions, answers, evaluation,
            attempted, total_questions, ended_by, submitted_at
     FROM interview_results
     WHERE user_id = $1
     ORDER BY submitted_at DESC
     LIMIT $2`,
    [userId, limit]
  );
  return result.rows.map(mapInterviewResult);
}

async function getTopicPerformanceByUser({ userId, onlySubmitted = false }) {
  const result = onlySubmitted
    ? await query(
        `SELECT a.topic,
                COUNT(*)::int AS attempts,
                AVG(a.score)::float AS avg_score,
                SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END)::int AS correct_count
         FROM interview_question_attempts a
         INNER JOIN interview_sessions s ON s.id = a.session_id
         WHERE a.user_id = $1 AND s.status = 'submitted'
         GROUP BY a.topic
         ORDER BY attempts DESC, avg_score DESC`,
        [userId]
      )
    : await query(
        `SELECT topic,
                COUNT(*)::int AS attempts,
                AVG(score)::float AS avg_score,
                SUM(CASE WHEN is_correct THEN 1 ELSE 0 END)::int AS correct_count
         FROM interview_question_attempts
         WHERE user_id = $1
         GROUP BY topic
         ORDER BY attempts DESC, avg_score DESC`,
        [userId]
      );

  return result.rows.map((row) => {
    const attempts = Number(row.attempts || 0);
    const correctCount = Number(row.correct_count || 0);
    return {
      topic: String(row.topic || "General"),
      attempts,
      avgScore: Number(row.avg_score || 0),
      accuracy: attempts > 0 ? Math.round((correctCount / attempts) * 100) : 0
    };
  });
}

async function getRevisionItemsByUser({
  userId,
  domain = "",
  limit = 100,
  onlySubmitted = false
}) {
  const hasDomainFilter = String(domain || "").trim().length > 0;
  const result = onlySubmitted
    ? hasDomainFilter
      ? await query(
          `SELECT a.id, a.session_id, a.user_id, a.domain, a.topic, a.question_id,
                  a.difficulty, a.prompt, a.user_answer, a.correct_answer, a.explanation,
                  a.feedback, a.score, a.is_correct, a.time_taken_seconds, a.timed_out, a.created_at
           FROM interview_question_attempts a
           INNER JOIN interview_sessions s ON s.id = a.session_id
           WHERE a.user_id = $1 AND a.domain = $2 AND s.status = 'submitted'
           ORDER BY a.created_at DESC
           LIMIT $3`,
          [userId, domain, limit]
        )
      : await query(
          `SELECT a.id, a.session_id, a.user_id, a.domain, a.topic, a.question_id,
                  a.difficulty, a.prompt, a.user_answer, a.correct_answer, a.explanation,
                  a.feedback, a.score, a.is_correct, a.time_taken_seconds, a.timed_out, a.created_at
           FROM interview_question_attempts a
           INNER JOIN interview_sessions s ON s.id = a.session_id
           WHERE a.user_id = $1 AND s.status = 'submitted'
           ORDER BY a.created_at DESC
           LIMIT $2`,
          [userId, limit]
        )
    : hasDomainFilter
      ? await query(
          `SELECT id, session_id, user_id, domain, topic, question_id, difficulty, prompt,
                  user_answer, correct_answer, explanation, feedback, score, is_correct,
                  time_taken_seconds, timed_out, created_at
           FROM interview_question_attempts
           WHERE user_id = $1 AND domain = $2
           ORDER BY created_at DESC
           LIMIT $3`,
          [userId, domain, limit]
        )
      : await query(
          `SELECT id, session_id, user_id, domain, topic, question_id, difficulty, prompt,
                  user_answer, correct_answer, explanation, feedback, score, is_correct,
                  time_taken_seconds, timed_out, created_at
           FROM interview_question_attempts
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT $2`,
          [userId, limit]
        );

  return result.rows.map(mapInterviewAttempt);
}

module.exports = {
  findUserByMobile,
  createUser,
  updateUserStreakByScore,
  clearActiveOtpByMobile,
  cleanupExpiredOtp,
  createOtpChallenge,
  findOtpChallenge,
  incrementOtpAttempts,
  consumeOtpChallenge,
  createInterviewSession,
  findInterviewSessionByIdAndUser,
  updateInterviewSessionProgress,
  markInterviewSessionSubmitted,
  createInterviewAttempt,
  getInterviewAttemptsBySession,
  getRecentQuestionPrompts,
  getWeakTopicsForUser,
  createInterviewResult,
  getUserResultsHistory,
  getTopicPerformanceByUser,
  getRevisionItemsByUser,
  getBadgeByStreak
};
