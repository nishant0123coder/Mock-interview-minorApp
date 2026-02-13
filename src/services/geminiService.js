const { randomUUID } = require("crypto");
const { GoogleGenerativeAI } = require("@google/generative-ai");

function getGeminiModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash"
  });
}

function extractJsonPayload(text) {
  const cleaned = String(text || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1) {
    return cleaned.slice(firstBracket, lastBracket + 1);
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }

  return cleaned;
}

async function generateInterviewQuestions({ domain, questionCount }) {
  const model = getGeminiModel();
  const prompt = `
Generate ${questionCount} unique English interview questions for the domain: ${domain}.
Rules:
- Questions must be paragraph-style theoretical interview prompts.
- Questions must be suitable for a mock interview (non-MCQ, descriptive answers expected).
- Return ONLY valid JSON array in this exact format:
[
  { "question": "..." }
]
`;

  const result = await model.generateContent(prompt);
  const rawText = result.response.text();
  const parsed = JSON.parse(extractJsonPayload(rawText));

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Gemini did not return valid question list.");
  }

  return parsed
    .map((item) => ({
      questionId: randomUUID(),
      prompt: String(item.question || "").trim()
    }))
    .filter((item) => item.prompt.length > 0);
}

function fallbackEvaluation({ questions, answerLookup }) {
  const items = questions.map((question) => {
    const answerText = String(answerLookup.get(question.questionId) || "").trim();
    // Heuristic fallback if Gemini evaluation fails.
    const score = Math.min(10, Math.floor(answerText.split(/\s+/).filter(Boolean).length / 20));
    return {
      questionId: question.questionId,
      score,
      feedback:
        answerText.length > 0
          ? "Answer captured. Add more depth, examples, and structure for higher quality."
          : "No answer provided."
    };
  });

  const total = items.reduce((sum, item) => sum + item.score, 0);
  const overallScore = questions.length
    ? Math.round((total / (questions.length * 10)) * 100)
    : 0;

  return {
    overallScore,
    summary:
      "Evaluation generated using fallback scoring because AI evaluation was unavailable.",
    items
  };
}

async function evaluateInterviewAnswers({ domain, questions, answers }) {
  const answerLookup = new Map(
    answers.map((item) => [item.questionId, String(item.answerText || "")])
  );

  const qaPairs = questions.map((question) => ({
    questionId: question.questionId,
    question: question.prompt,
    answer: answerLookup.get(question.questionId) || ""
  }));

  try {
    const model = getGeminiModel();
    const prompt = `
You are evaluating mock interview answers for domain: ${domain}.
Evaluate each answer on:
- technical accuracy
- conceptual clarity
- communication quality
Give each question a score from 0 to 10.

Return ONLY valid JSON in this format:
{
  "overallScore": 0,
  "summary": "overall evaluation summary in 2-3 lines",
  "items": [
    {
      "questionId": "id",
      "score": 0,
      "feedback": "short actionable feedback"
    }
  ]
}

Questions and answers JSON:
${JSON.stringify(qaPairs)}
`;

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const parsed = JSON.parse(extractJsonPayload(rawText));

    if (
      typeof parsed !== "object" ||
      typeof parsed.overallScore !== "number" ||
      !Array.isArray(parsed.items)
    ) {
      throw new Error("Invalid Gemini evaluation format.");
    }

    const aiItems = parsed.items.map((item) => ({
      questionId: String(item.questionId),
      score: Math.max(0, Math.min(10, Number(item.score) || 0)),
      feedback: String(item.feedback || "No feedback provided.").trim()
    }));
    const aiLookup = new Map(aiItems.map((item) => [item.questionId, item]));
    const items = questions.map((question) => {
      const fromAi = aiLookup.get(question.questionId);
      if (fromAi) {
        return fromAi;
      }
      return {
        questionId: question.questionId,
        score: 0,
        feedback: "No evaluation returned for this answer."
      };
    });

    return {
      overallScore: Math.max(0, Math.min(100, Math.round(parsed.overallScore))),
      summary: String(parsed.summary || "Evaluation completed.").trim(),
      items
    };
  } catch (error) {
    return fallbackEvaluation({ questions, answerLookup });
  }
}

module.exports = {
  generateInterviewQuestions,
  evaluateInterviewAnswers
};
