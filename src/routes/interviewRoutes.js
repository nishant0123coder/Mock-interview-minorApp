const express = require("express");

const { requireAuth } = require("../middleware/auth");
const { INTERVIEW_DOMAINS, normalizeDomain } = require("../constants/interviewDomains");
const {
  DIFFICULTY_LEVELS,
  normalizeDifficulty,
  generateAdaptiveQuestion,
  evaluateSingleAnswer
} = require("../services/geminiService");
const {
  createInterviewSession,
  findInterviewSessionByIdAndUser,
  updateInterviewSessionProgress,
  createInterviewAttempt,
  getInterviewAttemptsBySession,
  getRecentQuestionPrompts,
  getWeakTopicsForUser,
  markInterviewSessionSubmitted,
  createInterviewResult,
  getUserResultsHistory,
  getTopicPerformanceByUser,
  getRevisionItemsByUser,
  updateUserStreakByScore
} = require("../services/postgresStore");

const router = express.Router();

const PER_QUESTION_TIME_LIMIT_SECONDS = 120;
const DEFAULT_QUESTION_COUNT = Number(process.env.INTERVIEW_QUESTION_COUNT) || 6;
const MAX_QUESTION_COUNT = 12;
const MIN_QUESTION_COUNT = 3;

function sanitizeQuestionForClient(question, index, totalQuestions) {
  return {
    questionId: question.questionId,
    prompt: question.prompt,
    difficulty: question.difficulty,
    topic: question.topic || "General",
    index,
    totalQuestions
  };
}

function calculateAnalyticsFromAttempts(attempts) {
  const totalQuestions = attempts.length;
  const attempted = attempts.filter((item) => String(item.userAnswer || "").trim().length > 0).length;
  const correctCount = attempts.filter((item) => item.isCorrect).length;
  const totalScore = attempts.reduce((sum, item) => sum + Number(item.score || 0), 0);
  const overallScore = totalQuestions
    ? Math.round((totalScore / (totalQuestions * 10)) * 100)
    : 0;
  const accuracy = totalQuestions ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const averageTimeSeconds = totalQuestions
    ? Math.round(
        attempts.reduce((sum, item) => sum + Number(item.timeTakenSeconds || 0), 0) / totalQuestions
      )
    : 0;

  const topicMap = new Map();
  for (const attempt of attempts) {
    const topic = String(attempt.topic || "General");
    if (!topicMap.has(topic)) {
      topicMap.set(topic, {
        topic,
        attempts: 0,
        correct: 0,
        totalScore: 0
      });
    }
    const current = topicMap.get(topic);
    current.attempts += 1;
    current.correct += attempt.isCorrect ? 1 : 0;
    current.totalScore += Number(attempt.score || 0);
  }

  const topics = Array.from(topicMap.values()).map((item) => ({
    topic: item.topic,
    attempts: item.attempts,
    avgScore: Number((item.totalScore / Math.max(1, item.attempts)).toFixed(1)),
    accuracy: Math.round((item.correct / Math.max(1, item.attempts)) * 100)
  }));

  const strongTopics = [...topics]
    .sort((a, b) => b.avgScore - a.avgScore || b.accuracy - a.accuracy)
    .slice(0, 3);
  const weakTopics = [...topics]
    .sort((a, b) => a.avgScore - b.avgScore || a.accuracy - b.accuracy)
    .slice(0, 3);

  const items = attempts.map((attempt, index) => ({
    index: index + 1,
    questionId: attempt.questionId,
    prompt: attempt.prompt,
    topic: attempt.topic || "General",
    difficulty: attempt.difficulty,
    score: attempt.score,
    isCorrect: attempt.isCorrect,
    feedback: attempt.feedback,
    userAnswer: attempt.userAnswer,
    correctAnswer: attempt.correctAnswer,
    explanation: attempt.explanation,
    timeTakenSeconds: attempt.timeTakenSeconds,
    timedOut: attempt.timedOut
  }));

  return {
    overallScore,
    accuracy,
    averageTimeSeconds,
    attempted,
    totalQuestions,
    strongTopics,
    weakTopics,
    items
  };
}

function getSummaryText({ overallScore, accuracy, weakTopics }) {
  const weakTopicText = weakTopics.length
    ? weakTopics.map((item) => item.topic).join(", ")
    : "No weak topics detected yet";
  return `Score ${overallScore}/100 with ${accuracy}% accuracy. Focus next on: ${weakTopicText}.`;
}

function getNextDifficulty(currentDifficulty, isCorrect) {
  const normalized = normalizeDifficulty(currentDifficulty);
  const currentIndex = DIFFICULTY_LEVELS.indexOf(normalized);
  const step = isCorrect ? 1 : -1;
  const nextIndex = Math.max(0, Math.min(DIFFICULTY_LEVELS.length - 1, currentIndex + step));
  return DIFFICULTY_LEVELS[nextIndex];
}

async function finalizeSession({
  session,
  endedBy,
  submittedAt,
  userId
}) {
  const attempts = await getInterviewAttemptsBySession(session.id);
  const analytics = calculateAnalyticsFromAttempts(attempts);
  const streak = await updateUserStreakByScore({
    userId,
    score: analytics.overallScore
  });

  const evaluation = {
    overallScore: analytics.overallScore,
    accuracy: analytics.accuracy,
    averageTimeSeconds: analytics.averageTimeSeconds,
    summary: getSummaryText(analytics),
    strongTopics: analytics.strongTopics,
    weakTopics: analytics.weakTopics,
    streak
  };

  const result = await createInterviewResult({
    userId: session.userId,
    sessionId: session.id,
    domain: session.domain,
    questions: attempts.map((attempt) => attempt.prompt),
    answers: attempts.map((attempt) => ({
      questionId: attempt.questionId,
      answerText: attempt.userAnswer
    })),
    evaluation,
    attempted: analytics.attempted,
    totalQuestions: analytics.totalQuestions,
    endedBy,
    submittedAt
  });

  await markInterviewSessionSubmitted({
    sessionId: session.id,
    submittedAt: result.submittedAt
  });

  return {
    resultId: String(result.id),
    domain: result.domain,
    score: analytics.overallScore,
    accuracy: analytics.accuracy,
    totalQuestions: analytics.totalQuestions,
    attempted: analytics.attempted,
    averageTimeSeconds: analytics.averageTimeSeconds,
    summary: evaluation.summary,
    strongTopics: analytics.strongTopics,
    weakTopics: analytics.weakTopics,
    feedbackItems: analytics.items,
    endedBy: result.endedBy,
    streak,
    createdAt: result.submittedAt
  };
}

router.get("/domains", requireAuth, (req, res) => {
  return res.json({ domains: INTERVIEW_DOMAINS });
});

router.post("/start", requireAuth, async (req, res) => {
  try {
    const domain = normalizeDomain(req.body.domain);
    const requestedCount = Number(req.body.questionCount);
    const safeCount = Number.isFinite(requestedCount)
      ? requestedCount
      : DEFAULT_QUESTION_COUNT;
    const questionCount = Math.max(MIN_QUESTION_COUNT, Math.min(MAX_QUESTION_COUNT, safeCount));
    const durationSeconds = questionCount * PER_QUESTION_TIME_LIMIT_SECONDS;
    const weakTopicStats = await getWeakTopicsForUser({
      userId: req.user.userId,
      domain,
      limit: 3
    });
    const weakTopics = weakTopicStats.map((item) => item.topic);
    const recentPrompts = await getRecentQuestionPrompts({
      userId: req.user.userId,
      domain,
      limit: 25
    });

    const firstQuestion = await generateAdaptiveQuestion({
      domain,
      difficulty: "medium",
      weakTopics,
      excludePrompts: recentPrompts
    });

    const startedAt = new Date();
    const endsAt = new Date(startedAt.getTime() + durationSeconds * 1000);

    const session = await createInterviewSession({
      userId: req.user.userId,
      domain,
      questions: [firstQuestion],
      questionLimit: questionCount,
      currentDifficulty: firstQuestion.difficulty,
      currentQuestion: firstQuestion,
      questionStartedAt: startedAt,
      startedAt,
      endsAt,
      status: "active",
      answeredCount: 0,
      correctCount: 0
    });

    return res.json({
      message: "Assessment started.",
      sessionId: String(session.id),
      domain,
      questionLimit: questionCount,
      perQuestionTimeLimitSeconds: PER_QUESTION_TIME_LIMIT_SECONDS,
      totalDurationSeconds: durationSeconds,
      startedAt: session.startedAt,
      endsAt: session.endsAt,
      currentQuestion: sanitizeQuestionForClient(firstQuestion, 1, questionCount)
    });
  } catch (error) {
    return res.status(500).json({
      message:
        error.message ||
        "Failed to start assessment. Please verify Gemini API settings and try again."
    });
  }
});

router.post("/answer", requireAuth, async (req, res) => {
  try {
    const sessionId = String(req.body.sessionId || "");
    const answerText = String(req.body.answerText || "").trim();
    const providedTimeTaken = Number(req.body.timeTakenSeconds);
    const providedTimedOut = Boolean(req.body.timedOut);

    if (!sessionId) {
      return res.status(400).json({ message: "sessionId is required." });
    }

    const session = await findInterviewSessionByIdAndUser({
      sessionId,
      userId: req.user.userId
    });
    if (!session) {
      return res.status(404).json({ message: "Interview session not found." });
    }

    if (session.status === "submitted") {
      return res.status(409).json({ message: "Interview already submitted." });
    }

    if (!session.currentQuestion || !session.currentQuestion.questionId) {
      return res.status(400).json({ message: "No active question found for this session." });
    }

    const now = new Date();
    const sessionExpired = now.getTime() > session.endsAt.getTime();
    const elapsedSeconds = session.questionStartedAt
      ? Math.floor((now.getTime() - new Date(session.questionStartedAt).getTime()) / 1000)
      : PER_QUESTION_TIME_LIMIT_SECONDS;
    const serverTimedOut = elapsedSeconds >= PER_QUESTION_TIME_LIMIT_SECONDS;
    const timedOut = providedTimedOut || serverTimedOut;
    const timeTakenSeconds = Number.isFinite(providedTimeTaken)
      ? Math.max(0, Math.min(PER_QUESTION_TIME_LIMIT_SECONDS, Math.round(providedTimeTaken)))
      : Math.max(0, Math.min(PER_QUESTION_TIME_LIMIT_SECONDS, elapsedSeconds));

    const currentQuestion = session.currentQuestion;
    const evaluation = await evaluateSingleAnswer({
      domain: session.domain,
      question: currentQuestion,
      answerText
    });

    const adjustedEvaluation = timedOut && !answerText
      ? {
          score: 0,
          isCorrect: false,
          feedback: "Time expired before an answer was submitted."
        }
      : evaluation;

    const attempt = await createInterviewAttempt({
      sessionId: session.id,
      userId: session.userId,
      domain: session.domain,
      topic: currentQuestion.topic || "General",
      questionId: currentQuestion.questionId,
      difficulty: normalizeDifficulty(currentQuestion.difficulty),
      prompt: currentQuestion.prompt,
      userAnswer: answerText,
      correctAnswer: currentQuestion.correctAnswer || "",
      explanation: currentQuestion.explanation || "",
      feedback: adjustedEvaluation.feedback,
      score: adjustedEvaluation.score,
      isCorrect: adjustedEvaluation.isCorrect,
      timeTakenSeconds,
      timedOut
    });

    const nextAnsweredCount = session.answeredCount + 1;
    const nextCorrectCount = session.correctCount + (attempt.isCorrect ? 1 : 0);
    const hasFinished = nextAnsweredCount >= session.questionLimit || sessionExpired;

    if (hasFinished) {
      const resultPayload = await finalizeSession({
        session: {
          ...session,
          answeredCount: nextAnsweredCount,
          correctCount: nextCorrectCount
        },
        endedBy: sessionExpired ? "timer" : "manual",
        submittedAt: now,
        userId: req.user.userId
      });

      return res.json({
        message: "Assessment submitted successfully.",
        complete: true,
        result: resultPayload
      });
    }

    const weakTopicStats = await getWeakTopicsForUser({
      userId: req.user.userId,
      domain: session.domain,
      limit: 3
    });
    const weakTopics = weakTopicStats.map((item) => item.topic);

    const recentPrompts = await getRecentQuestionPrompts({
      userId: req.user.userId,
      domain: session.domain,
      limit: 25
    });
    const currentSessionPrompts = Array.isArray(session.questions)
      ? session.questions.map((item) => String(item.prompt || ""))
      : [];
    const nextDifficulty = getNextDifficulty(session.currentDifficulty, attempt.isCorrect);
    const nextQuestion = await generateAdaptiveQuestion({
      domain: session.domain,
      difficulty: nextDifficulty,
      weakTopics,
      excludePrompts: [...recentPrompts, ...currentSessionPrompts]
    });
    const nextQuestions = [...(session.questions || []), nextQuestion];

    await updateInterviewSessionProgress({
      sessionId: session.id,
      questions: nextQuestions,
      currentQuestion: nextQuestion,
      currentDifficulty: nextQuestion.difficulty,
      questionStartedAt: now,
      answeredCount: nextAnsweredCount,
      correctCount: nextCorrectCount
    });

    return res.json({
      message: "Answer saved.",
      complete: false,
      answerFeedback: {
        score: attempt.score,
        isCorrect: attempt.isCorrect,
        feedback: attempt.feedback,
        correctAnswer: attempt.correctAnswer,
        explanation: attempt.explanation,
        timeTakenSeconds: attempt.timeTakenSeconds,
        timedOut: attempt.timedOut
      },
      progress: {
        answeredCount: nextAnsweredCount,
        totalQuestions: session.questionLimit,
        correctCount: nextCorrectCount
      },
      nextQuestion: sanitizeQuestionForClient(
        nextQuestion,
        nextAnsweredCount + 1,
        session.questionLimit
      ),
      perQuestionTimeLimitSeconds: PER_QUESTION_TIME_LIMIT_SECONDS
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to submit answer." });
  }
});

router.post("/submit", requireAuth, async (req, res) => {
  try {
    const sessionId = String(req.body.sessionId || "");
    if (!sessionId) {
      return res.status(400).json({ message: "sessionId is required." });
    }

    const session = await findInterviewSessionByIdAndUser({
      sessionId,
      userId: req.user.userId
    });
    if (!session) {
      return res.status(404).json({ message: "Interview session not found." });
    }
    if (session.status === "submitted") {
      return res.status(409).json({ message: "Interview already submitted." });
    }

    const resultPayload = await finalizeSession({
      session,
      endedBy: "manual",
      submittedAt: new Date(),
      userId: req.user.userId
    });

    return res.json({
      message: "Assessment submitted successfully.",
      result: resultPayload
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to submit assessment." });
  }
});

router.get("/dashboard", requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const results = await getUserResultsHistory({ userId, limit: 20 });
    const topicPerformance = await getTopicPerformanceByUser({
      userId,
      onlySubmitted: true
    });
    const attempts = await getRevisionItemsByUser({
      userId,
      limit: 500,
      onlySubmitted: true
    });

    const totalQuestions = attempts.length;
    const totalCorrect = attempts.filter((item) => item.isCorrect).length;
    const averageTimeSeconds = totalQuestions
      ? Math.round(
          attempts.reduce((sum, item) => sum + Number(item.timeTakenSeconds || 0), 0) /
            totalQuestions
        )
      : 0;
    const accuracy = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

    const scoreTrend = results
      .slice()
      .reverse()
      .map((item) => ({
        label: new Date(item.submittedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric"
        }),
        score: Number(item.evaluation?.overallScore || 0),
        domain: item.domain
      }));

    const performanceByDifficulty = DIFFICULTY_LEVELS.map((difficulty) => {
      const filtered = attempts.filter((item) => item.difficulty === difficulty);
      const count = filtered.length;
      const avgScore = count
        ? Number(
            (
              filtered.reduce((sum, item) => sum + Number(item.score || 0), 0) /
              count
            ).toFixed(1)
          )
        : 0;
      const accuracyForDifficulty = count
        ? Math.round((filtered.filter((item) => item.isCorrect).length / count) * 100)
        : 0;
      return {
        difficulty,
        attempts: count,
        avgScore,
        accuracy: accuracyForDifficulty
      };
    });

    return res.json({
      summary: {
        totalTests: results.length,
        totalQuestions,
        totalCorrect,
        averageScore:
          results.length > 0
            ? Math.round(
                results.reduce(
                  (sum, item) => sum + Number(item.evaluation?.overallScore || 0),
                  0
                ) / results.length
              )
            : 0,
        bestScore:
          results.length > 0
            ? Math.max(...results.map((item) => Number(item.evaluation?.overallScore || 0)))
            : 0,
        accuracy,
        averageTimeSeconds
      },
      strongTopics: [...topicPerformance]
        .sort((a, b) => b.avgScore - a.avgScore || b.accuracy - a.accuracy)
        .slice(0, 3),
      weakTopics: [...topicPerformance]
        .sort((a, b) => a.avgScore - b.avgScore || a.accuracy - b.accuracy)
        .slice(0, 3),
      scoreTrend,
      performanceByDifficulty,
      recentResults: results.slice(0, 10).map((item) => ({
        resultId: item.id,
        domain: item.domain,
        score: Number(item.evaluation?.overallScore || 0),
        accuracy: Number(item.evaluation?.accuracy || 0),
        attempted: item.attempted,
        totalQuestions: item.totalQuestions,
        submittedAt: item.submittedAt,
        streak: item.evaluation?.streak || null
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load dashboard analytics." });
  }
});

router.get("/revision", requireAuth, async (req, res) => {
  try {
    const rawDomain = String(req.query.domain || "").trim();
    const useDomain = rawDomain.length > 0;
    if (useDomain && !INTERVIEW_DOMAINS.includes(rawDomain)) {
      return res.status(400).json({ message: "Invalid domain filter." });
    }
    const domain = rawDomain;
    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(500, requestedLimit))
      : 150;
    const items = await getRevisionItemsByUser({
      userId: req.user.userId,
      domain: useDomain ? domain : "",
      limit
    });

    return res.json({
      total: items.length,
      items: items.map((item) => ({
        id: item.id,
        sessionId: item.sessionId,
        domain: item.domain,
        topic: item.topic,
        difficulty: item.difficulty,
        prompt: item.prompt,
        userAnswer: item.userAnswer,
        correctAnswer: item.correctAnswer,
        explanation: item.explanation,
        feedback: item.feedback,
        score: item.score,
        isCorrect: item.isCorrect,
        timeTakenSeconds: item.timeTakenSeconds,
        timedOut: item.timedOut,
        attemptedAt: item.createdAt
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load revision questions." });
  }
});

module.exports = router;
