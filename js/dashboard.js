const API = "http://127.0.0.1:8000";

function setText(id, value) { const node = document.getElementById(id); if (node) node.textContent = value; }
function percent(value) { return `${Number(value).toFixed(1)}%`; }

async function loadDashboard() {
  const session = JSON.parse(sessionStorage.getItem("secureAccessSession") || "null");
  if (!session?.userId) { window.location.href = "login.html"; return; }

  try {
    const response = await fetch(`${API}/dashboard/${session.userId}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Could not load dashboard.");
    const auth = data.latest_auth;
    if (!auth || auth.status !== "granted") { window.location.href = "login.html"; return; }

    setText("dashUsername", data.user.username);
    setText("welcomeName", data.user.full_name);
    setText("avatarInitial", data.user.full_name.charAt(0).toUpperCase());
    setText("authTime", `Authenticated ${new Date(auth.created_at).toLocaleString()}`);
    setText("verifyTime", `${(auth.authentication_time_ms / 1000).toFixed(2)}s`);
    setText("scoreOverall", percent(auth.overall_score));
    setText("scoreFace", percent(auth.face_score));
    setText("scoreVoice", percent(auth.voice_score));
    setText("scoreBehavior", percent(auth.behavior_score));
    setText("scoreBadge", `Verified · ${percent(auth.overall_score)}`);
    setText("sessionToken", `SAS-${session.userId}-${new Date(auth.created_at).getTime().toString(36).toUpperCase()}`);
    setText("deviceInfo", `${navigator.userAgent.includes("Chrome") ? "Chrome" : "Browser"} · ${/Mobi/.test(navigator.userAgent) ? "Mobile" : "Desktop"}`);
    setText("lastLogin", data.recent_auth[1] ? new Date(data.recent_auth[1].created_at).toLocaleString() : "No previous login");
    setText("activity1Time", new Date(auth.created_at).toLocaleString());
    setText("enrollmentStatus", `Face ${data.enrollment.face ? "enrolled" : "missing"} · Voice ${data.enrollment.voice ? "enrolled" : "missing"} · Behavior ${data.enrollment.behavior ? "enrolled" : "missing"}`);
  } catch (error) {
    setText("dashboardError", error.message);
    document.getElementById("dashboardError")?.classList.remove("d-none");
  }
}

function logout() { sessionStorage.removeItem("secureAccessSession"); window.location.href = "login.html"; }
document.addEventListener("DOMContentLoaded", loadDashboard);
