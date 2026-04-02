const { randomUUID } = require("crypto");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const DIFFICULTY_LEVELS = ["easy", "medium", "hard"];
const DEFAULT_DOMAIN = "Web Development";

const FALLBACK_QUESTION_BANK = {
  Java: {
    easy: [
      {
        topic: "OOP Fundamentals",
        prompt:
          "Java me abstraction aur encapsulation me difference explain karo with one practical class example.",
        correctAnswer:
          "Encapsulation bundles data and methods with access control; abstraction hides implementation details via interfaces or abstract classes.",
        explanation:
          "Interviewer checks if you understand design principles and when to expose or hide implementation."
      },
      {
        topic: "Collections",
        prompt:
          "ArrayList aur LinkedList me internal working aur insertion/search complexity compare karo.",
        correctAnswer:
          "ArrayList uses dynamic array (fast random access, slower middle inserts); LinkedList uses nodes (fast edge inserts, slow indexed access).",
        explanation:
          "Choose collection based on access pattern and mutation pattern."
      },
      {
        topic: "Exception Handling",
        prompt:
          "Checked exception aur unchecked exception me kya difference hai? Java me dono ka use-case batao.",
        correctAnswer:
          "Checked exceptions must be handled/declared; unchecked exceptions are RuntimeException subclasses for programming errors.",
        explanation:
          "Strong answer includes API contract, reliability, and validation strategy."
      }
    ],
    medium: [
      {
        topic: "Multithreading",
        prompt:
          "Race condition kya hota hai? Java me synchronized block aur Lock interface se isko kaise handle karte ho?",
        correctAnswer:
          "Race condition occurs when shared mutable state is accessed concurrently; synchronized or ReentrantLock ensures mutual exclusion.",
        explanation:
          "Expect clarity on thread safety, contention, and lock granularity."
      },
      {
        topic: "JVM Memory",
        prompt:
          "Heap, stack, and Metaspace ka role explain karo aur memory leak diagnose karne ka approach batao.",
        correctAnswer:
          "Heap stores objects, stack stores frames, Metaspace stores class metadata; leaks diagnosed via heap dump, profiling, and reference analysis.",
        explanation:
          "This tests runtime internals and production debugging skills."
      },
      {
        topic: "Spring Boot",
        prompt:
          "Spring Boot application me dependency injection kaise work karti hai aur constructor injection kyun prefer ki jati hai?",
        correctAnswer:
          "IoC container resolves beans and injects dependencies; constructor injection improves immutability, testability, and explicit contracts.",
        explanation:
          "Mention bean lifecycle and avoid field injection anti-pattern."
      }
    ],
    hard: [
      {
        topic: "System Design",
        prompt:
          "High-traffic Java API ko low latency banane ke liye caching strategy design karo (cache-aside vs write-through tradeoffs).",
        correctAnswer:
          "Use layered cache with eviction policy, cache-aside for read-heavy workloads, write-through/write-behind as per consistency needs.",
        explanation:
          "Great answers discuss stale data, invalidation, and cache stampede prevention."
      },
      {
        topic: "Concurrency",
        prompt:
          "Thread pool sizing production me kaise decide karoge for CPU-bound vs IO-bound Java workloads?",
        correctAnswer:
          "CPU-bound near core count; IO-bound larger pools based on wait/compute ratio and load testing observations.",
        explanation:
          "Interviewer expects queueing, saturation metrics, and back-pressure discussion."
      },
      {
        topic: "Architecture",
        prompt:
          "Monolith se Java microservices migration strategy design karo with data consistency and observability considerations.",
        correctAnswer:
          "Use strangler pattern, bounded contexts, async events/outbox, distributed tracing, and phased rollout.",
        explanation:
          "Strong response includes rollback strategy and operational risk control."
      }
    ]
  },
  "Web Development": {
    easy: [
      {
        topic: "HTTP Basics",
        prompt:
          "HTTP methods GET, POST, PUT, PATCH, DELETE me practical difference aur idempotency explain karo.",
        correctAnswer:
          "GET reads, POST creates, PUT replaces, PATCH partially updates, DELETE removes; GET/PUT/DELETE are typically idempotent.",
        explanation:
          "This checks API design fundamentals."
      },
      {
        topic: "JavaScript",
        prompt:
          "var, let, const me scope aur hoisting behavior compare karo with one bug example.",
        correctAnswer:
          "var is function-scoped and hoisted; let/const are block-scoped with TDZ; const prevents reassignment.",
        explanation:
          "Interviewers expect understanding of temporal dead zone and closures."
      },
      {
        topic: "CSS",
        prompt:
          "Flexbox aur CSS Grid me difference explain karo and when you would choose each.",
        correctAnswer:
          "Flexbox is one-dimensional layout; Grid is two-dimensional and better for complex page structure.",
        explanation:
          "Answer should map layout requirements to the right tool."
      }
    ],
    medium: [
      {
        topic: "React Performance",
        prompt:
          "React app me unnecessary re-renders identify aur reduce karne ke practical steps batao.",
        correctAnswer:
          "Use React DevTools profiler, memoization (React.memo/useMemo/useCallback), state colocation, and key stability.",
        explanation:
          "Need tradeoff awareness so over-optimization is avoided."
      },
      {
        topic: "Backend API Security",
        prompt:
          "JWT-based authentication flow me major security risks kya hain aur unko kaise mitigate karoge?",
        correctAnswer:
          "Risks include token theft, weak secrets, long expiry; mitigate via HTTPS, short TTL, refresh tokens, rotation, and secure storage.",
        explanation:
          "Mention XSS/CSRF and cookie strategy for full credit."
      },
      {
        topic: "Database + API",
        prompt:
          "Pagination ke liye offset-based aur cursor-based approaches compare karo for large datasets.",
        correctAnswer:
          "Offset is simple but slower/unstable at scale; cursor is stable and performant for large, frequently changing data.",
        explanation:
          "Include index strategy and consistent sort key."
      }
    ],
    hard: [
      {
        topic: "System Design",
        prompt:
          "Real-time collaborative editor design karo (conflict resolution, scaling, and low-latency sync).",
        correctAnswer:
          "Use WebSocket, OT/CRDT strategy, event ordering, snapshotting, and horizontal scaling with pub/sub.",
        explanation:
          "Strong responses discuss consistency model and offline merge handling."
      },
      {
        topic: "Frontend Architecture",
        prompt:
          "Large frontend codebase me module federation or micro-frontend adopt karne ke pros/cons aur rollout plan explain karo.",
        correctAnswer:
          "Benefits are team autonomy and independent deploys; risks are shared dependency/version conflicts and UX inconsistency.",
        explanation:
          "Expect discussion on shared contracts, observability, and governance."
      },
      {
        topic: "Distributed Systems",
        prompt:
          "Rate-limited public API design karo with fairness, burst handling, and abuse prevention.",
        correctAnswer:
          "Use token bucket/leaky bucket, per-tenant quotas, sliding windows, and adaptive throttling with clear client feedback headers.",
        explanation:
          "Mention global vs regional counters and failure fallback."
      }
    ]
  },
  "Data Science": {
    easy: [
      {
        topic: "Supervised Learning",
        prompt:
          "Classification aur regression me difference explain karo and each ka one real-world use case do.",
        correctAnswer:
          "Classification predicts categories (spam detection), regression predicts continuous values (house price).",
        explanation:
          "Good answer includes target variable type and evaluation metric distinction."
      },
      {
        topic: "Data Preprocessing",
        prompt:
          "Missing values handle karne ke common approaches batao aur kab kaunsa choose karoge.",
        correctAnswer:
          "Approaches include deletion, mean/median/mode imputation, model-based imputation; choice depends on missingness pattern and data size.",
        explanation:
          "Interviewers look for bias/variance and leakage awareness."
      },
      {
        topic: "Statistics",
        prompt:
          "Precision, recall, aur F1-score ko fraud detection scenario me kaise interpret karoge?",
        correctAnswer:
          "Recall catches more fraud cases; precision controls false alarms; F1 balances both when classes are imbalanced.",
        explanation:
          "Use business-cost tradeoff to justify metric choice."
      }
    ],
    medium: [
      {
        topic: "Model Validation",
        prompt:
          "Data leakage kya hota hai? Train/validation split aur feature engineering me ise kaise avoid karte ho?",
        correctAnswer:
          "Leakage uses future/target-correlated info; prevent by split-first workflow, pipeline transforms, and strict temporal validation where needed.",
        explanation:
          "This validates ML workflow discipline."
      },
      {
        topic: "Feature Engineering",
        prompt:
          "High-cardinality categorical features ko encode karne ke options compare karo (one-hot, target encoding, embeddings).",
        correctAnswer:
          "One-hot is simple but sparse, target encoding is compact but leakage-prone, embeddings learn dense representations in deep models.",
        explanation:
          "Mention regularization and cross-fold strategy for target encoding."
      },
      {
        topic: "Experimentation",
        prompt:
          "A/B test design karte time sample size, significance, aur practical significance ka role explain karo.",
        correctAnswer:
          "Sample size controls power, significance controls false positives, practical significance ensures business impact.",
        explanation:
          "Best answers include guardrail metrics and experiment duration logic."
      }
    ],
    hard: [
      {
        topic: "ML in Production",
        prompt:
          "Model drift detect aur handle karne ke liye production monitoring architecture design karo.",
        correctAnswer:
          "Track data/label drift, performance metrics, alert thresholds, retraining pipeline, and canary/rollback mechanisms.",
        explanation:
          "Need MLOps focus with observability and governance."
      },
      {
        topic: "Recommendation Systems",
        prompt:
          "Cold-start problem ke liye recommendation system me hybrid strategy design karo.",
        correctAnswer:
          "Combine content-based features, popularity priors, and contextual signals until collaborative data matures.",
        explanation:
          "Good response covers user and item cold-start separately."
      },
      {
        topic: "Model Tradeoffs",
        prompt:
          "Gradient boosting vs deep neural networks ka selection framework batao tabular enterprise data ke context me.",
        correctAnswer:
          "GBMs often win on tabular data with less tuning; deep nets help with massive data/complex representations but need more compute and tuning.",
        explanation:
          "Strong answer balances accuracy, interpretability, latency, and maintenance."
      }
    ]
  }
};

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

function normalizeDifficulty(value) {
  const difficulty = String(value || "").toLowerCase();
  return DIFFICULTY_LEVELS.includes(difficulty) ? difficulty : "medium";
}

function clampScore(value, max = 10) {
  return Math.max(0, Math.min(max, Number(value) || 0));
}

function chooseFallbackQuestion({ domain, difficulty }) {
  const normalizedDifficulty = normalizeDifficulty(difficulty);
  const domainKey = FALLBACK_QUESTION_BANK[domain] ? domain : DEFAULT_DOMAIN;
  const bankForDomain = FALLBACK_QUESTION_BANK[domainKey];
  const list = bankForDomain[normalizedDifficulty] || bankForDomain.medium;
  const picked = list[Math.floor(Math.random() * list.length)];

  return {
    questionId: randomUUID(),
    topic: picked.topic,
    difficulty: normalizedDifficulty,
    prompt: picked.prompt,
    correctAnswer: picked.correctAnswer,
    explanation: picked.explanation
  };
}

async function generateAdaptiveQuestion({
  domain,
  difficulty = "medium",
  weakTopics = [],
  excludePrompts = []
}) {
  const normalizedDifficulty = normalizeDifficulty(difficulty);
  const weakTopicText = Array.isArray(weakTopics) && weakTopics.length
    ? weakTopics.join(", ")
    : "General fundamentals";
  const bannedPrompts = Array.isArray(excludePrompts) ? excludePrompts.slice(0, 25) : [];

  try {
    const model = getGeminiModel();
    const prompt = `
Generate ONE unique ${normalizedDifficulty.toUpperCase()} TECHNICAL interview question for domain: ${domain}.
Prioritize weak topics when possible: ${weakTopicText}
Avoid repeating any of these prompts:
${JSON.stringify(bannedPrompts)}

Return ONLY valid JSON object in this exact format:
{
  "topic": "short topic label",
  "difficulty": "${normalizedDifficulty}",
  "question": "question text",
  "correctAnswer": "concise model answer",
  "explanation": "short learning explanation"
}
`;

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const parsed = JSON.parse(extractJsonPayload(rawText));

    const generated = {
      questionId: randomUUID(),
      topic: String(parsed.topic || "General").trim() || "General",
      difficulty: normalizeDifficulty(parsed.difficulty || normalizedDifficulty),
      prompt: String(parsed.question || "").trim(),
      correctAnswer: String(parsed.correctAnswer || "").trim(),
      explanation: String(parsed.explanation || "").trim()
    };

    if (!generated.prompt) {
      throw new Error("AI did not generate question text.");
    }

    if (bannedPrompts.includes(generated.prompt)) {
      throw new Error("AI generated duplicate question.");
    }

    if (!generated.correctAnswer) {
      generated.correctAnswer =
        "A good answer should be accurate, structured, and include practical examples.";
    }
    if (!generated.explanation) {
      generated.explanation = "Review key concepts and apply them with real-world context.";
    }

    return generated;
  } catch (error) {
    console.warn(
      `Falling back to local question bank for domain "${domain}" (${normalizedDifficulty}): ${error.message}`
    );
    return chooseFallbackQuestion({ domain, difficulty: normalizedDifficulty });
  }
}

function keywordScore({ userAnswer, correctAnswer }) {
  const userTokens = String(userAnswer || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 3);
  const correctTokens = String(correctAnswer || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 3);

  if (!userTokens.length || !correctTokens.length) {
    return 0;
  }

  const correctSet = new Set(correctTokens);
  const matchCount = userTokens.reduce(
    (count, token) => (correctSet.has(token) ? count + 1 : count),
    0
  );
  const ratio = matchCount / Math.max(1, correctSet.size);
  return clampScore(Math.round(ratio * 10));
}

function fallbackSingleEvaluation({ answerText, question }) {
  const baseLengthScore = Math.min(
    6,
    Math.floor(String(answerText || "").split(/\s+/).filter(Boolean).length / 20)
  );
  const semanticScore = keywordScore({
    userAnswer: answerText,
    correctAnswer: question.correctAnswer
  });
  const score = clampScore(Math.max(baseLengthScore, semanticScore));
  return {
    score,
    isCorrect: score >= 6,
    feedback:
      score >= 6
        ? "Solid attempt. Add sharper structure and examples to improve further."
        : "Answer needs more depth and closer alignment to the expected concept."
  };
}

async function evaluateSingleAnswer({ domain, question, answerText }) {
  const safeAnswer = String(answerText || "").trim();
  if (!safeAnswer) {
    return {
      score: 0,
      isCorrect: false,
      feedback: "No answer submitted. Review the concept and try again."
    };
  }

  try {
    const model = getGeminiModel();
    const prompt = `
Evaluate this student answer strictly for domain: ${domain}

Question:
${question.prompt}

Expected answer:
${question.correctAnswer}

Student answer:
${safeAnswer}

Return ONLY valid JSON:
{
  "score": 0,
  "isCorrect": false,
  "feedback": "short actionable feedback"
}
`;

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const parsed = JSON.parse(extractJsonPayload(rawText));

    const score = clampScore(parsed.score);
    const isCorrect = typeof parsed.isCorrect === "boolean" ? parsed.isCorrect : score >= 6;
    const feedback = String(parsed.feedback || "").trim() || "Evaluation completed.";

    return { score, isCorrect, feedback };
  } catch (error) {
    return fallbackSingleEvaluation({ answerText: safeAnswer, question });
  }
}

async function generateInterviewQuestions({ domain, questionCount }) {
  const total = Math.max(1, Math.min(12, Number(questionCount) || 5));
  const questions = [];
  const usedPrompts = [];
  for (let index = 0; index < total; index += 1) {
    const difficulty = index < 2 ? "easy" : index < 4 ? "medium" : "hard";
    const question = await generateAdaptiveQuestion({
      domain,
      difficulty,
      weakTopics: [],
      excludePrompts: usedPrompts
    });
    usedPrompts.push(question.prompt);
    questions.push({
      questionId: question.questionId,
      prompt: question.prompt
    });
  }
  return questions;
}

async function evaluateInterviewAnswers({ domain, questions, answers }) {
  const answerLookup = new Map(
    answers.map((item) => [String(item.questionId), String(item.answerText || "")])
  );
  const items = [];
  let totalScore = 0;

  for (const question of questions) {
    const answerText = answerLookup.get(String(question.questionId)) || "";
    const evaluation = await evaluateSingleAnswer({
      domain,
      question: {
        prompt: question.prompt,
        correctAnswer:
          "Expected answer should be domain-correct and include key reasoning points."
      },
      answerText
    });

    totalScore += evaluation.score;
    items.push({
      questionId: question.questionId,
      score: evaluation.score,
      feedback: evaluation.feedback
    });
  }

  const overallScore = questions.length
    ? Math.round((totalScore / (questions.length * 10)) * 100)
    : 0;
  return {
    overallScore,
    summary:
      "Assessment completed. Focus on weak areas highlighted in per-question feedback.",
    items
  };
}

module.exports = {
  DIFFICULTY_LEVELS,
  normalizeDifficulty,
  generateAdaptiveQuestion,
  evaluateSingleAnswer,
  generateInterviewQuestions,
  evaluateInterviewAnswers
};
