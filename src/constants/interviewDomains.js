const INTERVIEW_DOMAINS = ["Java", "Web Development", "Data Science"];

function normalizeDomain(inputDomain) {
  const domain = String(inputDomain || "").trim();
  return INTERVIEW_DOMAINS.includes(domain) ? domain : "Web Development";
}

module.exports = {
  INTERVIEW_DOMAINS,
  normalizeDomain
};
