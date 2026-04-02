const { Pool } = require("pg");

let pool = null;

function getPool() {
  if (pool) {
    return pool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL environment variable.");
  }

  const useSsl = String(process.env.PG_SSL || "false").toLowerCase() === "true";
  pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false
  });
  return pool;
}

async function query(text, params = []) {
  const activePool = getPool();
  return activePool.query(text, params);
}

async function initializeSchema() {
  const schemaSql = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      email TEXT NOT NULL,
      mobile VARCHAR(15) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      current_streak INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      last_result_date DATE NULL,
      signup_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mobile VARCHAR(15) NOT NULL,
      challenge_id UUID NOT NULL UNIQUE,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      domain TEXT NOT NULL,
      questions JSONB NOT NULL DEFAULT '[]'::jsonb,
      question_limit INTEGER NOT NULL DEFAULT 5,
      current_difficulty TEXT NOT NULL DEFAULT 'medium',
      current_question JSONB NULL,
      question_started_at TIMESTAMPTZ NULL,
      answered_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      started_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active', 'submitted', 'expired')),
      submitted_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS interview_results (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id UUID NOT NULL UNIQUE REFERENCES interview_sessions(id) ON DELETE CASCADE,
      domain TEXT NOT NULL,
      questions JSONB NOT NULL DEFAULT '[]'::jsonb,
      answers JSONB NOT NULL DEFAULT '[]'::jsonb,
      evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
      attempted INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL,
      ended_by TEXT NOT NULL CHECK (ended_by IN ('manual', 'timer')),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS interview_question_attempts (
      id UUID PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      domain TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT 'General',
      question_id UUID NOT NULL,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
      prompt TEXT NOT NULL,
      user_answer TEXT NOT NULL DEFAULT '',
      correct_answer TEXT NOT NULL DEFAULT '',
      explanation TEXT NOT NULL DEFAULT '',
      feedback TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL DEFAULT 0,
      is_correct BOOLEAN NOT NULL DEFAULT FALSE,
      time_taken_seconds INTEGER NOT NULL DEFAULT 0,
      timed_out BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS current_streak INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS best_streak INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS last_result_date DATE NULL;

    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS question_limit INTEGER NOT NULL DEFAULT 5;
    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS current_difficulty TEXT NOT NULL DEFAULT 'medium';
    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS current_question JSONB NULL;
    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS question_started_at TIMESTAMPTZ NULL;
    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS answered_count INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS correct_count INTEGER NOT NULL DEFAULT 0;

    CREATE INDEX IF NOT EXISTS idx_otp_mobile ON otp_challenges(mobile);
    CREATE INDEX IF NOT EXISTS idx_otp_expires_at ON otp_challenges(expires_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_results_user ON interview_results(user_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user ON interview_question_attempts(user_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_session ON interview_question_attempts(session_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_topic ON interview_question_attempts(user_id, topic);
  `;

  await query(schemaSql);
}

async function connectDatabase() {
  await query("SELECT 1");
  await initializeSchema();
  console.log("Connected to PostgreSQL.");
}

module.exports = {
  connectDatabase,
  query,
  getPool
};
