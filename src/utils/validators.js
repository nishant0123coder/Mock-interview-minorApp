function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isValidMobile(mobile) {
  // Accepts optional leading + and 10-15 digits for international compatibility.
  const mobileRegex = /^\+?\d{10,15}$/;
  return mobileRegex.test(mobile);
}

function isStrongPassword(password) {
  // Minimum 8 chars, one uppercase, one lowercase, one number, one special char.
  const passwordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;
  return passwordRegex.test(password);
}

function sanitizeText(value) {
  return String(value || "").trim();
}

module.exports = {
  isValidEmail,
  isValidMobile,
  isStrongPassword,
  sanitizeText
};
