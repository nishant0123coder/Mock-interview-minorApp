const loginForm = document.getElementById("login-form");
const otpPanel = document.getElementById("otp-panel");
const otpTimerEl = document.getElementById("otp-timer");
const otpVisibleEl = document.getElementById("otp-visible");
const loginStatusEl = document.getElementById("login-status");
const verifyOtpBtn = document.getElementById("verify-otp-btn");
const resendOtpBtn = document.getElementById("resend-otp-btn");
const requestOtpBtn = document.getElementById("request-otp-btn");

let challengeId = "";
let countdownInterval = null;
let expiresInSeconds = 0;

function setLoginStatus(message, type = "error") {
  loginStatusEl.textContent = message;
  loginStatusEl.className = `status ${type}`;
}

function formatSeconds(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function startOtpCountdown(seconds) {
  expiresInSeconds = seconds;
  otpTimerEl.textContent = formatSeconds(expiresInSeconds);

  if (countdownInterval) {
    clearInterval(countdownInterval);
  }

  countdownInterval = setInterval(() => {
    expiresInSeconds -= 1;
    otpTimerEl.textContent = formatSeconds(Math.max(expiresInSeconds, 0));

    if (expiresInSeconds <= 0) {
      clearInterval(countdownInterval);
      setLoginStatus("OTP expired. Please resend OTP.", "error");
    }
  }, 1000);
}

async function handleRequestOtp() {
  const mobile = document.getElementById("mobile").value.trim();
  const password = document.getElementById("password").value;

  if (!/^\+?\d{10,15}$/.test(mobile)) {
    setLoginStatus("Enter a valid 10-15 digit mobile number (optional +country).");
    return;
  }
  if (!password) {
    setLoginStatus("Password is required.");
    return;
  }

  requestOtpBtn.disabled = true;
  requestOtpBtn.textContent = "Sending OTP...";
  setLoginStatus("");
  otpVisibleEl.textContent = "";
  otpVisibleEl.className = "status";

  try {
    const response = await window.MockInterviewApi.requestOtp({ mobile, password });
    challengeId = response.challengeId;
    otpPanel.style.display = "grid";
    startOtpCountdown(response.expiresIn || 120);
    setLoginStatus("OTP generated. Please verify to login.", "success");
    if (response.otp) {
      otpVisibleEl.textContent = `Your OTP: ${response.otp}`;
      otpVisibleEl.className = "status success";
    }
  } catch (error) {
    setLoginStatus(error.message, "error");
  } finally {
    requestOtpBtn.disabled = false;
    requestOtpBtn.textContent = "Send OTP";
  }
}

async function handleVerifyOtp() {
  const mobile = document.getElementById("mobile").value.trim();
  const otp = document.getElementById("otp").value.trim();

  if (!challengeId) {
    setLoginStatus("Request OTP first.");
    return;
  }

  if (!/^\d{6}$/.test(otp)) {
    setLoginStatus("Enter a valid 6-digit OTP.");
    return;
  }

  verifyOtpBtn.disabled = true;
  verifyOtpBtn.textContent = "Verifying...";

  try {
    const response = await window.MockInterviewApi.verifyOtp({
      mobile,
      otp,
      challengeId
    });

    localStorage.setItem("mockInterviewToken", response.token);
    localStorage.setItem("mockInterviewUser", JSON.stringify(response.user));
    setLoginStatus("Login successful. Redirecting...", "success");
    setTimeout(() => {
      window.location.href = "./interview.html";
    }, 600);
  } catch (error) {
    setLoginStatus(error.message, "error");
  } finally {
    verifyOtpBtn.disabled = false;
    verifyOtpBtn.textContent = "Verify OTP";
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await handleRequestOtp();
});

verifyOtpBtn.addEventListener("click", async () => {
  await handleVerifyOtp();
});

resendOtpBtn.addEventListener("click", async () => {
  await handleRequestOtp();
});
