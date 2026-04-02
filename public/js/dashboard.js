const token = localStorage.getItem("mockInterviewToken");
if (!token) {
  window.location.href = "./login.html";
}

const statusEl = document.getElementById("dashboard-status");
const recentResultsEl = document.getElementById("dash-recent-results");
const logoutBtn = document.getElementById("dashboard-logout-btn");

let scoreTrendChart = null;
let difficultyChart = null;

function setStatus(message, type = "error") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }
}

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
    item.textContent = `${topic.topic} • Avg ${topic.avgScore}/10 • Accuracy ${topic.accuracy}% • ${topic.attempts} attempts`;
    container.appendChild(item);
  }
}

function renderRecentResults(results) {
  recentResultsEl.innerHTML = "";
  const list = Array.isArray(results) ? results : [];

  if (!list.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "status";
    emptyState.textContent = "No assessments yet. Start one to build your dashboard.";
    recentResultsEl.appendChild(emptyState);
    return;
  }

  for (const result of list) {
    const card = document.createElement("article");
    card.className = "feedback-item";

    const title = document.createElement("h4");
    title.textContent = `${result.domain} • ${result.score}/100`;

    const summary = document.createElement("p");
    summary.textContent = `Accuracy ${result.accuracy || 0}% • Attempted ${result.attempted}/${result.totalQuestions}`;

    const streak = document.createElement("p");
    streak.className = "status";
    streak.textContent = result.streak
      ? `Streak ${result.streak.currentStreak} • Badge ${result.streak.badge}`
      : "No streak data";

    const dateLine = document.createElement("p");
    dateLine.textContent = new Date(result.submittedAt).toLocaleString();

    card.appendChild(title);
    card.appendChild(summary);
    card.appendChild(streak);
    card.appendChild(dateLine);
    recentResultsEl.appendChild(card);
  }
}

function renderCharts(data) {
  if (typeof Chart === "undefined") {
    return;
  }

  const scoreTrendCtx = document.getElementById("score-trend-chart");
  const difficultyCtx = document.getElementById("difficulty-chart");
  if (!scoreTrendCtx || !difficultyCtx) {
    return;
  }

  if (scoreTrendChart) {
    scoreTrendChart.destroy();
  }
  if (difficultyChart) {
    difficultyChart.destroy();
  }

  const scoreTrend = Array.isArray(data.scoreTrend) ? data.scoreTrend : [];
  scoreTrendChart = new Chart(scoreTrendCtx, {
    type: "line",
    data: {
      labels: scoreTrend.map((item) => item.label),
      datasets: [
        {
          label: "Score",
          data: scoreTrend.map((item) => item.score),
          borderColor: "#0c9a84",
          backgroundColor: "rgba(12, 154, 132, 0.15)",
          borderWidth: 2,
          tension: 0.25,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, max: 100 }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });

  const byDifficulty = Array.isArray(data.performanceByDifficulty)
    ? data.performanceByDifficulty
    : [];
  difficultyChart = new Chart(difficultyCtx, {
    type: "bar",
    data: {
      labels: byDifficulty.map((item) => item.difficulty.toUpperCase()),
      datasets: [
        {
          label: "Avg Score / 10",
          data: byDifficulty.map((item) => item.avgScore),
          backgroundColor: ["#90e0ef", "#0c9a84", "#ff7f50"]
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, max: 10 }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

async function loadDashboard() {
  try {
    setStatus("Loading analytics...", "success");
    const data = await window.MockInterviewApi.getDashboard(token);
    const summary = data.summary || {};

    setText("dash-total-tests", String(summary.totalTests || 0));
    setText("dash-average-score", `${summary.averageScore || 0}/100`);
    setText("dash-best-score", `${summary.bestScore || 0}/100`);
    setText("dash-accuracy", `${summary.accuracy || 0}%`);
    setText("dash-average-time", `${summary.averageTimeSeconds || 0}s`);
    setText("dash-total-questions", String(summary.totalQuestions || 0));

    renderTopicList("dash-strong-topics", data.strongTopics);
    renderTopicList("dash-weak-topics", data.weakTopics);
    renderRecentResults(data.recentResults);
    renderCharts(data);
    setStatus("Dashboard updated.", "success");
  } catch (error) {
    setStatus(error.message || "Failed to load dashboard analytics.", "error");
  }
}

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("mockInterviewToken");
  localStorage.removeItem("mockInterviewUser");
  sessionStorage.removeItem("latestInterviewResult");
});

loadDashboard();
