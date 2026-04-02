(function attachApi(global) {
  const API_BASE = "/api";

  async function request(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Something went wrong.");
    }
    return data;
  }

  global.MockInterviewApi = {
    signup(payload) {
      return request("/auth/signup", { method: "POST", body: payload });
    },
    requestOtp(payload) {
      return request("/auth/login/request-otp", { method: "POST", body: payload });
    },
    verifyOtp(payload) {
      return request("/auth/login/verify-otp", { method: "POST", body: payload });
    },
    getDomains(token) {
      return request("/interview/domains", { token });
    },
    startInterview(token, payload) {
      return request("/interview/start", {
        method: "POST",
        token,
        body: payload
      });
    },
    submitAnswer(token, payload) {
      return request("/interview/answer", {
        method: "POST",
        token,
        body: payload
      });
    },
    submitInterview(token, payload) {
      return request("/interview/submit", {
        method: "POST",
        token,
        body: payload
      });
    },
    getDashboard(token) {
      return request("/interview/dashboard", { token });
    },
    getRevision(token, query = "") {
      const safeQuery = query ? `?${query}` : "";
      return request(`/interview/revision${safeQuery}`, { token });
    }
  };
})(window);
