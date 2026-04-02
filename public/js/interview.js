const domainScreen = document.getElementById("domain-screen");
const questionScreen = document.getElementById("question-screen");
const domainListEl = document.getElementById("domain-list");
const interviewStatusEl = document.getElementById("interview-status");
const questionStatusEl = document.getElementById("question-status");
const questionProgressEl = document.getElementById("question-progress");
const questionMetaEl = document.getElementById("question-meta");
const questionTitleEl = document.getElementById("question-title");
const answerInputEl = document.getElementById("answer-input");
const timerEl = document.getElementById("timer");
const submitBtn = document.getElementById("submit-btn");
const endBtn = document.getElementById("end-btn");
const logoutBtnDomain = document.getElementById("logout-btn-domain");
const progressFillEl = document.getElementById("progress-fill");
const progressTextEl = document.getElementById("progress-text");
const answerFeedbackEl = document.getElementById("answer-feedback");
const feedbackScoreEl = document.getElementById("feedback-score");
const feedbackTextEl = document.getElementById("feedback-text");
const feedbackCorrectEl = document.getElementById("feedback-correct");
const feedbackExplanationEl = document.getElementById("feedback-explanation");

const token = localStorage.getItem("mockInterviewToken");
if (!token) {
  window.location.href = "./login.html";
}

const state = {
  sessionId: "",
  domain: "",
  questionLimit: 0,
  answeredCount: 0,
  correctCount: 0,
  currentQuestion: null,
  questionRemainingSeconds: 120,
  questionTimerRef: null,
  questionStartedAtMs: 0,
  isSubmitting: false
};

function setInterviewStatus(message, type = "error") {
  interviewStatusEl.textContent = message;
  interviewStatusEl.className = `status ${type}`;
}

function setQuestionStatus(message, type = "error") {
  questionStatusEl.textContent = message;
  questionStatusEl.className = `status ${type}`;
}

function clearAuthAndExit() {
  localStorage.removeItem("mockInterviewToken");
  localStorage.removeItem("mockInterviewUser");
  sessionStorage.removeItem("latestInterviewResult");
  window.location.href = "./login.html";
}

function formatSeconds(seconds) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function renderQuestion() {
  const question = state.currentQuestion;
  if (!question) {
    return;
  }

  questionProgressEl.textContent = `Question ${question.index} of ${state.questionLimit}`;
  questionMetaEl.textContent = `${question.difficulty.toUpperCase()} • ${question.topic}`;
  questionTitleEl.textContent = question.prompt;
  answerInputEl.value = "";
  updateProgress();
}

function updateProgress() {
  const total = Math.max(1, state.questionLimit);
  const percent = Math.round((state.answeredCount / total) * 100);
  progressFillEl.style.width = `${percent}%`;
  progressTextEl.textContent = `${state.answeredCount}/${state.questionLimit} answered • ${state.correctCount} correct`;
}

function startQuestionTimer(seconds) {
  state.questionRemainingSeconds = Math.max(0, Number(seconds) || 120);
  timerEl.textContent = formatSeconds(state.questionRemainingSeconds);
  state.questionStartedAtMs = Date.now();

  if (state.questionTimerRef) {
    clearInterval(state.questionTimerRef);
  }

  state.questionTimerRef = setInterval(async () => {
    state.questionRemainingSeconds -= 1;
    timerEl.textContent = formatSeconds(Math.max(state.questionRemainingSeconds, 0));
    if (state.questionRemainingSeconds <= 0) {
      clearInterval(state.questionTimerRef);
      setQuestionStatus("Time expired. Auto-submitting answer...", "error");
      await submitCurrentAnswer({ timedOut: true });
    }
  }, 1000);
}

function renderAnswerFeedback(feedback) {
  answerFeedbackEl.style.display = "block";
  feedbackScoreEl.className = `status ${feedback.isCorrect ? "success" : "error"}`;
  feedbackScoreEl.textContent = `Score ${feedback.score}/10 • ${
    feedback.isCorrect ? "Correct" : "Needs Improvement"
  } • Time ${feedback.timeTakenSeconds}s${feedback.timedOut ? " (timed out)" : ""}`;
  feedbackTextEl.textContent = feedback.feedback || "Evaluation completed.";
  feedbackCorrectEl.textContent = feedback.correctAnswer || "No reference answer available.";
  feedbackExplanationEl.textContent = feedback.explanation || "No explanation available.";
}

async function submitCurrentAnswer({ timedOut = false } = {}) {
  if (state.isSubmitting) {
    return;
  }
  if (!state.sessionId || !state.currentQuestion) {
    setQuestionStatus("No active assessment session.", "error");
    return;
  }

  state.isSubmitting = true;
  if (state.questionTimerRef) {
    clearInterval(state.questionTimerRef);
  }

  const elapsedSeconds = Math.min(
    120,
    Math.max(0, Math.round((Date.now() - state.questionStartedAtMs) / 1000))
  );
  const answerText = answerInputEl.value.trim();

  try {
    submitBtn.disabled = true;
    endBtn.disabled = true;
    setQuestionStatus("Checking answer and generating next question...", "success");

    const response = await window.MockInterviewApi.submitAnswer(token, {
      sessionId: state.sessionId,
      answerText,
      timeTakenSeconds: elapsedSeconds,
      timedOut
    });

    if (response.complete) {
      sessionStorage.setItem("latestInterviewResult", JSON.stringify(response.result));
      window.location.href = "./result.html";
      return;
    }

    state.answeredCount = Number(response.progress?.answeredCount || state.answeredCount + 1);
    state.correctCount = Number(response.progress?.correctCount || state.correctCount);
    state.currentQuestion = response.nextQuestion || null;

    if (response.answerFeedback) {
      renderAnswerFeedback(response.answerFeedback);
    }

    if (!state.currentQuestion) {
      setQuestionStatus("No next question generated. You can end assessment now.", "error");
      return;
    }

    renderQuestion();
    startQuestionTimer(response.perQuestionTimeLimitSeconds || 120);
    setQuestionStatus("Answer saved. Next question is ready.", "success");
  } catch (error) {
    setQuestionStatus(error.message, "error");
    if (!timedOut) {
      startQuestionTimer(Math.max(1, state.questionRemainingSeconds));
    }
  } finally {
    state.isSubmitting = false;
    submitBtn.disabled = false;
    endBtn.disabled = false;
  }
}

async function startInterview(domain) {
  state.domain = domain;
  setInterviewStatus("Generating adaptive assessment question...", "success");

  try {
    const response = await window.MockInterviewApi.startInterview(token, {
      domain
    });

    state.sessionId = response.sessionId;
    state.questionLimit = Number(response.questionLimit || 6);
    state.answeredCount = 0;
    state.correctCount = 0;
    state.currentQuestion = response.currentQuestion || null;

    if (!state.currentQuestion) {
      setInterviewStatus("No question generated. Please retry.", "error");
      return;
    }

    domainScreen.style.display = "none";
    questionScreen.style.display = "block";
    renderQuestion();
    startQuestionTimer(response.perQuestionTimeLimitSeconds || 120);
    setQuestionStatus("", "success");
  } catch (error) {
    setInterviewStatus(error.message, "error");
  }
}

async function loadDomains() {
  try {
    const response = await window.MockInterviewApi.getDomains(token);
    domainListEl.innerHTML = response.domains
      .map(
        (domain) => `
          <button class="domain-button" type="button" data-domain="${domain}">
            <strong>${domain}</strong><br />
            <span style="color: var(--muted); font-size: 0.9rem">Start 30-minute interview</span>
          </button>
        `
      )
      .join("");

    for (const button of domainListEl.querySelectorAll(".domain-button")) {
      button.addEventListener("click", () => startInterview(button.dataset.domain));
    }
  } catch (error) {
    if (error.message.includes("token")) {
      clearAuthAndExit();
      return;
    }
    setInterviewStatus(error.message, "error");
  }
}

submitBtn.addEventListener("click", async () => {
  await submitCurrentAnswer({ timedOut: false });
});

endBtn.addEventListener("click", async () => {
  if (!state.sessionId) {
    return;
  }
  try {
    submitBtn.disabled = true;
    endBtn.disabled = true;
    const response = await window.MockInterviewApi.submitInterview(token, {
      sessionId: state.sessionId
    });
    sessionStorage.setItem("latestInterviewResult", JSON.stringify(response.result));
    window.location.href = "./result.html";
  } catch (error) {
    setQuestionStatus(error.message, "error");
    submitBtn.disabled = false;
    endBtn.disabled = false;
  }
});

logoutBtnDomain.addEventListener("click", () => {
  clearAuthAndExit();
});

if (token) {
  loadDomains();
}
