const express = require("express");

const { requireAuth } = require("../middleware/auth");
const { INTERVIEW_DOMAINS, normalizeDomain } = require("../constants/interviewDomains");
const {
  generateInterviewQuestions,
  evaluateInterviewAnswers
} = require("../services/geminiService");
const {
  createInterviewSession,
  findInterviewSessionByIdAndUser,
  markInterviewSessionSubmitted,
  createInterviewResult
} = require("../services/postgresStore");

const router = express.Router();

const DEFAULT_DURATION_SECONDS = Number(process.env.INTERVIEW_DURATION_SECONDS) || 1800;
const DEFAULT_QUESTION_COUNT = Number(process.env.INTERVIEW_QUESTION_COUNT) || 5;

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
    const questionCount = Math.max(3, Math.min(8, safeCount));
    const durationSeconds = DEFAULT_DURATION_SECONDS;
    const questions = await generateInterviewQuestions({
      domain,
      questionCount
    });

    if (!questions.length) {
      return res.status(500).json({ message: "Could not generate interview questions." });
    }

    const startedAt = new Date();
    const endsAt = new Date(startedAt.getTime() + durationSeconds * 1000);

    const session = await createInterviewSession({
      userId: req.user.userId,
      domain,
      questions,
      startedAt,
      endsAt,
      status: "active"
    });

    return res.json({
      message: "Interview started.",
      sessionId: String(session.id),
      domain,
      totalDurationSeconds: durationSeconds,
      startedAt: session.startedAt,
      endsAt: session.endsAt,
      questions: session.questions
    });
  } catch (error) {
    return res.status(500).json({
      message:
        error.message || "Failed to start interview. Please verify Gemini API settings."
    });
  }
});

router.post("/submit", requireAuth, async (req, res) => {
  try {
    const sessionId = String(req.body.sessionId || "");
    const clientAnswers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const requestedEndedBy = String(req.body.endedBy || "manual");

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

    const isTimedOut = Date.now() > session.endsAt.getTime();
    const endedBy = isTimedOut || requestedEndedBy === "timer" ? "timer" : "manual";

    const answerLookup = new Map(
      clientAnswers.map((item) => [
        String(item.questionId || ""),
        String(item.answerText || "").trim()
      ])
    );

    const answers = session.questions.map((question) => ({
      questionId: question.questionId,
      prompt: question.prompt,
      answerText: answerLookup.get(question.questionId) || ""
    }));

    const attempted = answers.filter((item) => item.answerText.length > 0).length;
    const evaluation = await evaluateInterviewAnswers({
      domain: session.domain,
      questions: session.questions,
      answers
    });

    const result = await createInterviewResult({
      userId: session.userId,
      sessionId: session.id,
      domain: session.domain,
      questions: session.questions.map((q) => q.prompt),
      answers,
      evaluation,
      attempted,
      totalQuestions: session.questions.length,
      endedBy,
      submittedAt: new Date()
    });

    await markInterviewSessionSubmitted({
      sessionId: session.id,
      submittedAt: result.submittedAt
    });

    return res.json({
      message: "Interview submitted successfully.",
      result: {
        resultId: String(result.id),
        domain: result.domain,
        score: result.evaluation.overallScore,
        totalQuestions: result.totalQuestions,
        attempted: result.attempted,
        summary: result.evaluation.summary,
        feedbackItems: result.evaluation.items,
        endedBy: result.endedBy,
        createdAt: result.submittedAt
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to submit interview." });
  }
});

module.exports = router;
