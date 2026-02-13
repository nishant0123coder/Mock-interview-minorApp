# Mock Interview Web Application

Full-stack mock interview app with:
- PostgreSQL-backed user and interview storage
- On-screen OTP login verification
- Gemini-generated dynamic interview questions
- 30-minute global interview timer
- Paragraph-style answers with AI evaluation

## Tech Stack
- Frontend: HTML, CSS, Vanilla JavaScript
- Backend: Node.js, Express
- Database: PostgreSQL (`pg`)
- Auth: bcrypt + JWT
- AI: Google Gemini API

## Features
1. Signup
- Stores `email`, `mobile`, `password_hash`, `signup_date` in PostgreSQL.
- Mobile number uniqueness enforced at DB level (`UNIQUE`).

2. Login + OTP
- Mobile + password check first.
- Backend generates OTP and stores only hash.
- OTP is shown on login page for manual verification.
- OTP expires in 2 minutes and supports attempt limits.
- Login token is issued only after OTP verification.

3. Interview
- Domain selection (`Java`, `Web Development`, `Data Science`).
- Questions are generated dynamically from Gemini per interview start.
- One question visible at a time with `Previous/Next`.
- User answers in large textarea (descriptive format).
- Total interview timer is 30 minutes.
- User can submit manually anytime, or timer auto-submits.

4. Result
- Stores userId, sessionId, domain, questions, answers, evaluation, timestamp.
- Shows overall score, summary, and per-question feedback.

## Folder Structure
```text
Mock-Interview-webapp/
  public/
    css/
      styles.css
    js/
      api.js
      interview.js
      login.js
      result.js
      signup.js
    index.html
    interview.html
    login.html
    result.html
    signup.html
  src/
    config/
      database.js
    constants/
      interviewDomains.js
    middleware/
      auth.js
    routes/
      authRoutes.js
      interviewRoutes.js
    services/
      geminiService.js
      otpService.js
      postgresStore.js
    utils/
      mobile.js
      validators.js
  .env.example
  .gitignore
  package.json
  server.js
  README.md
```

## PostgreSQL Schema
The app auto-creates these tables at startup:
- `users`
- `otp_challenges`
- `interview_sessions`
- `interview_results`

### users
- `id UUID PRIMARY KEY`
- `email TEXT NOT NULL`
- `mobile VARCHAR(15) UNIQUE NOT NULL`
- `password_hash TEXT NOT NULL`
- `signup_date TIMESTAMPTZ`
- `created_at TIMESTAMPTZ`

### otp_challenges
- `id UUID PRIMARY KEY`
- `user_id UUID REFERENCES users(id)`
- `mobile VARCHAR(15)`
- `challenge_id UUID UNIQUE`
- `otp_hash TEXT`
- `attempts INTEGER`
- `max_attempts INTEGER`
- `expires_at TIMESTAMPTZ`
- `consumed_at TIMESTAMPTZ NULL`

### interview_sessions
- `id UUID PRIMARY KEY`
- `user_id UUID REFERENCES users(id)`
- `domain TEXT`
- `questions JSONB`
- `started_at TIMESTAMPTZ`
- `ends_at TIMESTAMPTZ`
- `status TEXT` (`active|submitted|expired`)
- `submitted_at TIMESTAMPTZ NULL`

### interview_results
- `id UUID PRIMARY KEY`
- `user_id UUID REFERENCES users(id)`
- `session_id UUID UNIQUE REFERENCES interview_sessions(id)`
- `domain TEXT`
- `questions JSONB`
- `answers JSONB`
- `evaluation JSONB`
- `attempted INTEGER`
- `total_questions INTEGER`
- `ended_by TEXT` (`manual|timer`)
- `submitted_at TIMESTAMPTZ`

## API Routes
### Auth
- `POST /api/auth/signup`
- `POST /api/auth/login/request-otp`
- `POST /api/auth/login/verify-otp`

### Interview (JWT required)
- `GET /api/interview/domains`
- `POST /api/interview/start`
- `POST /api/interview/submit`

## Setup
1. Install dependencies:
```bash
npm install
```

2. Create `.env`:
```bash
copy .env.example .env
```

3. Configure `.env`:
```env
PORT=3000
JWT_SECRET=replace_with_a_long_random_secret
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mock_interview_app
PG_SSL=false
OTP_EXPIRY_SECONDS=120
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-1.5-flash
INTERVIEW_DURATION_SECONDS=1800
INTERVIEW_QUESTION_COUNT=5
```

4. Ensure PostgreSQL is running and DB exists:
```sql
CREATE DATABASE mock_interview_app;
```

5. Start app:
```bash
npm run dev
```
or
```bash
npm start
```

6. Open:
```text
http://localhost:3000
```

## Security Notes
- Password hashing with bcrypt.
- JWT protection for interview endpoints.
- OTP hash storage (no plain-text OTP in DB), expiry and attempt limits.
- Input validation on backend and frontend.
- Secure headers using `helmet`.
