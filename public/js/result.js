const resultRaw = sessionStorage.getItem("latestInterviewResult");
const token = localStorage.getItem("mockInterviewToken");

if (!token) {
  window.location.href = "./login.html";
}

if (!resultRaw) {
  window.location.href = "./interview.html";
}

const result = token && resultRaw ? JSON.parse(resultRaw) : null;

if (result) {
  document.getElementById("result-domain").textContent = result.domain;
  document.getElementById("result-score").textContent = `${result.score}/100`;
  document.getElementById("result-attempted").textContent = `${result.attempted}/${result.totalQuestions}`;
  document.getElementById("result-ended-by").textContent =
    result.endedBy === "timer" ? "Timer Expired" : "Manual Submit";
  document.getElementById("result-summary").textContent = result.summary || "No summary available.";
  const feedbackList = document.getElementById("result-feedback-list");
  const feedbackItems = Array.isArray(result.feedbackItems) ? result.feedbackItems : [];
  feedbackList.innerHTML = feedbackItems
    .map(
      (item, index) => `
        <article class="feedback-item">
          <h4>Question ${index + 1} • Score: ${item.score}/10</h4>
          <p>${item.feedback}</p>
        </article>
      `
    )
    .join("");

  document.getElementById(
    "result-date"
  ).textContent = `Submitted at: ${new Date(result.createdAt).toLocaleString()}`;
}

document.getElementById("logout-btn").addEventListener("click", () => {
  localStorage.removeItem("mockInterviewToken");
  localStorage.removeItem("mockInterviewUser");
  sessionStorage.removeItem("latestInterviewResult");
});
