const resultRaw = sessionStorage.getItem("latestInterviewResult");
const token = localStorage.getItem("mockInterviewToken");

if (!token) {
  window.location.href = "./login.html";
}

if (!resultRaw) {
  window.location.href = "./interview.html";
}

const result = token && resultRaw ? JSON.parse(resultRaw) : null;

function renderTopicList(containerId, topics) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  const list = Array.isArray(topics) ? topics : [];
  if (!list.length) {
    const item = document.createElement("li");
    item.textContent = "Not enough attempts yet.";
    container.appendChild(item);
    return;
  }

  for (const topic of list) {
    const item = document.createElement("li");
    item.textContent = `${topic.topic} • Avg ${topic.avgScore}/10 • Accuracy ${topic.accuracy}%`;
    container.appendChild(item);
  }
}

function renderFeedback(feedbackItems) {
  const feedbackList = document.getElementById("result-feedback-list");
  feedbackList.innerHTML = "";
  const list = Array.isArray(feedbackItems) ? feedbackItems : [];

  for (const item of list) {
    const card = document.createElement("article");
    card.className = "feedback-item";

    const title = document.createElement("h4");
    const questionIndex = Number(item.index || 0) > 0 ? Number(item.index) : list.indexOf(item) + 1;
    title.textContent = `Question ${questionIndex} • ${item.topic || "General"} • ${
      (item.difficulty || "medium").toUpperCase()
    } • Score ${item.score}/10`;

    const feedback = document.createElement("p");
    feedback.textContent = item.feedback || "No feedback available.";

    const answerMeta = document.createElement("p");
    answerMeta.className = "status";
    answerMeta.textContent = `Time ${item.timeTakenSeconds || 0}s${
      item.timedOut ? " (timed out)" : ""
    } • ${item.isCorrect ? "Correct" : "Needs work"}`;

    const correctAnswer = document.createElement("p");
    correctAnswer.textContent = `Correct answer: ${item.correctAnswer || "Not available"}`;

    const explanation = document.createElement("p");
    explanation.textContent = `Explanation: ${item.explanation || "Not available"}`;

    card.appendChild(title);
    card.appendChild(feedback);
    card.appendChild(answerMeta);
    card.appendChild(correctAnswer);
    card.appendChild(explanation);
    feedbackList.appendChild(card);
  }
}

if (result) {
  document.getElementById("result-domain").textContent = result.domain;
  document.getElementById("result-score").textContent = `${result.score}/100`;
  document.getElementById("result-accuracy").textContent = `${result.accuracy || 0}%`;
  document.getElementById("result-attempted").textContent = `${result.attempted}/${result.totalQuestions}`;
  document.getElementById("result-avg-time").textContent = `${result.averageTimeSeconds || 0}s`;
  document.getElementById("result-streak").textContent = result.streak
    ? `${result.streak.currentStreak} (${result.streak.badge})`
    : "0";
  document.getElementById("result-ended-by").textContent =
    result.endedBy === "timer" ? "Timer Expired" : "Manual Submit";
  document.getElementById("result-summary").textContent = result.summary || "No summary available.";
  renderTopicList("result-strong-topics", result.strongTopics);
  renderTopicList("result-weak-topics", result.weakTopics);
  renderFeedback(result.feedbackItems);

  document.getElementById(
    "result-date"
  ).textContent = `Submitted at: ${new Date(result.createdAt).toLocaleString()}`;
}

document.getElementById("logout-btn").addEventListener("click", () => {
  localStorage.removeItem("mockInterviewToken");
  localStorage.removeItem("mockInterviewUser");
  sessionStorage.removeItem("latestInterviewResult");
});
