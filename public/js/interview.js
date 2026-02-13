const domainScreen = document.getElementById("domain-screen");
const questionScreen = document.getElementById("question-screen");
const domainListEl = document.getElementById("domain-list");
const interviewStatusEl = document.getElementById("interview-status");
const questionStatusEl = document.getElementById("question-status");
const questionProgressEl = document.getElementById("question-progress");
const questionTitleEl = document.getElementById("question-title");
const answerInputEl = document.getElementById("answer-input");
const timerEl = document.getElementById("timer");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const submitBtn = document.getElementById("submit-btn");
const endBtn = document.getElementById("end-btn");
const logoutBtnDomain = document.getElementById("logout-btn-domain");

const token = localStorage.getItem("mockInterviewToken");
if (!token) {
  window.location.href = "./login.html";
}

const state = {
  sessionId: "",
  domain: "",
  questions: [],
  currentIndex: 0,
  answersByQuestionId: {},
  totalDurationSeconds: 1800,
  remainingSeconds: 1800,
  timerRef: null,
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

function saveCurrentAnswer() {
  const question = state.questions[state.currentIndex];
  if (!question) {
    return;
  }
  state.answersByQuestionId[question.questionId] = answerInputEl.value.trim();
}

function renderQuestion() {
  const question = state.questions[state.currentIndex];
  if (!question) {
    return;
  }

  questionProgressEl.textContent = `Question ${state.currentIndex + 1} of ${
    state.questions.length
  }`;
  questionTitleEl.textContent = question.prompt;
  answerInputEl.value = state.answersByQuestionId[question.questionId] || "";
  prevBtn.disabled = state.currentIndex === 0;
  nextBtn.style.display =
    state.currentIndex < state.questions.length - 1 ? "inline-block" : "none";
}

function startInterviewTimer() {
  timerEl.textContent = formatSeconds(state.remainingSeconds);

  if (state.timerRef) {
    clearInterval(state.timerRef);
  }

  // Interview timer logic: one global 30-minute countdown for the full session.
  state.timerRef = setInterval(async () => {
    state.remainingSeconds -= 1;
    timerEl.textContent = formatSeconds(Math.max(state.remainingSeconds, 0));

    if (state.remainingSeconds <= 0) {
      clearInterval(state.timerRef);
      setQuestionStatus("Time ended. Auto-submitting interview...", "error");
      await submitInterview("timer");
    }
  }, 1000);
}

async function submitInterview(endedBy = "manual") {
  if (state.isSubmitting) {
    return;
  }
  state.isSubmitting = true;
  saveCurrentAnswer();

  if (state.timerRef) {
    clearInterval(state.timerRef);
  }

  const answers = state.questions.map((question) => ({
    questionId: question.questionId,
    answerText: state.answersByQuestionId[question.questionId] || ""
  }));

  try {
    submitBtn.disabled = true;
    endBtn.disabled = true;
    nextBtn.disabled = true;
    prevBtn.disabled = true;
    setQuestionStatus("Submitting interview...", "success");

    const response = await window.MockInterviewApi.submitInterview(token, {
      sessionId: state.sessionId,
      endedBy,
      answers
    });

    sessionStorage.setItem("latestInterviewResult", JSON.stringify(response.result));
    window.location.href = "./result.html";
  } catch (error) {
    setQuestionStatus(error.message, "error");
    state.isSubmitting = false;
    submitBtn.disabled = false;
    endBtn.disabled = false;
    nextBtn.disabled = false;
    prevBtn.disabled = false;
    if (state.remainingSeconds > 0) {
      startInterviewTimer();
    }
  }
}

async function startInterview(domain) {
  state.domain = domain;
  setInterviewStatus("Generating interview questions with Gemini...", "success");

  try {
    const response = await window.MockInterviewApi.startInterview(token, {
      domain
    });

    state.sessionId = response.sessionId;
    state.questions = response.questions || [];
    state.currentIndex = 0;
    state.answersByQuestionId = {};
    state.totalDurationSeconds = Number(response.totalDurationSeconds || 1800);
    state.remainingSeconds = state.totalDurationSeconds;

    if (!state.questions.length) {
      setInterviewStatus("No questions generated. Please retry.", "error");
      return;
    }

    domainScreen.style.display = "none";
    questionScreen.style.display = "block";
    renderQuestion();
    startInterviewTimer();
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

prevBtn.addEventListener("click", () => {
  saveCurrentAnswer();
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
    renderQuestion();
  }
});

nextBtn.addEventListener("click", () => {
  saveCurrentAnswer();
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex += 1;
    renderQuestion();
  }
});

submitBtn.addEventListener("click", async () => {
  await submitInterview("manual");
});

endBtn.addEventListener("click", async () => {
  await submitInterview("manual");
});

logoutBtnDomain.addEventListener("click", () => {
  clearAuthAndExit();
});

if (token) {
  loadDomains();
}
