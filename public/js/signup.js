const signupForm = document.getElementById("signup-form");
const statusEl = document.getElementById("signup-status");
const signupBtn = document.getElementById("signup-btn");

function setStatus(message, type = "error") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function validateSignup({ email, mobile, password, confirmPassword }) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const mobileRegex = /^\+?\d{10,15}$/;
  const strongPasswordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

  if (!email || !mobile || !password || !confirmPassword) {
    return "All fields are required.";
  }
  if (!emailRegex.test(email)) {
    return "Please enter a valid email.";
  }
  if (!mobileRegex.test(mobile)) {
    return "Mobile number must be 10-15 digits.";
  }
  if (!strongPasswordRegex.test(password)) {
    return "Password must include upper, lower, number, special char, and 8+ length.";
  }
  if (password !== confirmPassword) {
    return "Password and Confirm Password must match.";
  }
  return null;
}

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus("");

  const payload = {
    email: document.getElementById("email").value.trim(),
    mobile: document.getElementById("mobile").value.trim(),
    password: document.getElementById("password").value,
    confirmPassword: document.getElementById("confirmPassword").value
  };

  const validationError = validateSignup(payload);
  if (validationError) {
    setStatus(validationError, "error");
    return;
  }

  signupBtn.disabled = true;
  signupBtn.textContent = "Creating Account...";

  try {
    const response = await window.MockInterviewApi.signup(payload);
    setStatus(response.message, "success");
    setTimeout(() => {
      window.location.href = "./login.html";
    }, 900);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    signupBtn.disabled = false;
    signupBtn.textContent = "Signup";
  }
});
