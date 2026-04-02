const token = localStorage.getItem("mockInterviewToken");
if (!token) {
  window.location.href = "./login.html";
}

const statusEl = document.getElementById("revision-status");
const revisionListEl = document.getElementById("revision-list");
const domainFilterEl = document.getElementById("revision-domain");
const refreshBtn = document.getElementById("revision-refresh-btn");
const logoutBtn = document.getElementById("revision-logout-btn");

function setStatus(message, type = "error") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function renderRevisionItems(items) {
  revisionListEl.innerHTML = "";
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "status";
    emptyState.textContent = "No saved questions yet. Complete assessments to build revision history.";
    revisionListEl.appendChild(emptyState);
    return;
  }

  for (const item of list) {
    const card = document.createElement("article");
    card.className = "feedback-item";

    const heading = document.createElement("h4");
    heading.textContent = `${item.domain} • ${item.topic} • ${item.difficulty.toUpperCase()} • Score ${item.score}/10`;

    const prompt = document.createElement("p");
    prompt.textContent = `Q: ${item.prompt}`;

    const userAnswer = document.createElement("p");
    userAnswer.textContent = `Your answer: ${item.userAnswer || "(No answer submitted)"}`;

    const correctAnswer = document.createElement("p");
    correctAnswer.textContent = `Correct answer: ${item.correctAnswer || "Not available"}`;

    const explanation = document.createElement("p");
    explanation.textContent = `Explanation: ${item.explanation || "Not available"}`;

    const feedback = document.createElement("p");
    feedback.className = "status";
    feedback.textContent = `${item.isCorrect ? "Correct" : "Needs improvement"} • ${
      item.feedback
    } • Time ${item.timeTakenSeconds}s${item.timedOut ? " (timed out)" : ""}`;

    const attemptedAt = document.createElement("p");
    attemptedAt.textContent = `Attempted at: ${new Date(item.attemptedAt).toLocaleString()}`;

    card.appendChild(heading);
    card.appendChild(prompt);
    card.appendChild(userAnswer);
    card.appendChild(correctAnswer);
    card.appendChild(explanation);
    card.appendChild(feedback);
    card.appendChild(attemptedAt);
    revisionListEl.appendChild(card);
  }
}

async function loadRevision() {
  try {
    setStatus("Loading revision questions...", "success");
    refreshBtn.disabled = true;
    const domain = domainFilterEl.value.trim();
    const query = new URLSearchParams();
    query.set("limit", "250");
    if (domain) {
      query.set("domain", domain);
    }

    const response = await window.MockInterviewApi.getRevision(token, query.toString());
    renderRevisionItems(response.items || []);
    setStatus(`Loaded ${response.total || 0} saved questions.`, "success");
  } catch (error) {
    setStatus(error.message || "Failed to load revision mode data.", "error");
  } finally {
    refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener("click", () => {
  loadRevision();
});

domainFilterEl.addEventListener("change", () => {
  loadRevision();
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("mockInterviewToken");
  localStorage.removeItem("mockInterviewUser");
  sessionStorage.removeItem("latestInterviewResult");
});

loadRevision();
