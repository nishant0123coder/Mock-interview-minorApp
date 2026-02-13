function sanitizeMobileInput(value) {
  return String(value || "")
    .trim()
    .replace(/[\s\-()]/g, "");
}

function normalizeMobile(value) {
  const sanitized = sanitizeMobileInput(value);
  return sanitized.startsWith("+") ? sanitized.slice(1) : sanitized;
}

function isValidNormalizedMobile(mobile) {
  return /^\d{10,15}$/.test(mobile);
}

module.exports = {
  sanitizeMobileInput,
  normalizeMobile,
  isValidNormalizedMobile
};
