
/* =========================================
   MYSHOP AUTHENTICATION
   Backend: Node.js + Express + MongoDB
========================================= */

// Backend address
window.MYSHOP_API_BASE = window.MYSHOP_API_BASE || `http://${window.location.hostname || "localhost"}:5000`;

const TOKEN_KEY = "myshop_token";
const USER_KEY = "myshop_user";

// =========================================
// 1. AUTH STORAGE
// =========================================

function saveAuth(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function getUser() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
        return null;
    }
}

function isLoggedIn() {
    return Boolean(getToken());
}

function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem("myshop_session");
    window.location.href = "login.html";
}

// =========================================
// 2. API REQUEST
// =========================================

async function authRequest(endpoint, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (options.body) {
        headers["Content-Type"] = "application/json";
    }

    const token = getToken();

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    let response;

    try {
        response = await fetch(
            `${window.MYSHOP_API_BASE}${endpoint}`,
            {
                ...options,
                headers
            }
        );
    } catch (error) {
        console.error("API connection error:", error);

        throw new Error(
            `Cannot connect to backend at ${window.MYSHOP_API_BASE}. Check that server.js is running.`
        );
    }

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Server returned an invalid response.");
    }

    if (!response.ok) {
        throw new Error(data.message || "Request failed.");
    }

    return data;
}

// =========================================
// 3. AUTH MESSAGES
// =========================================

function showAuthMessage(message, isError = true) {
    const element = document.getElementById("auth-message");

    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#dc2626" : "#15803d";
}

// =========================================
// 4. LOGIN / SIGNUP MODE
// =========================================

function setAuthMode(mode) {
    const signup = mode === "signup";

    const loginTab = document.getElementById("tab-login");
    const signupTab = document.getElementById("tab-signup");
    const nameGroup = document.getElementById("name-group");
    const nameInput = document.getElementById("name");
    const passwordInput = document.getElementById("password");
    const title = document.getElementById("auth-title");
    const subtitle = document.getElementById("auth-subtitle");
    const submit = document.getElementById("auth-submit");

    if (!loginTab || !signupTab) return;

    loginTab.classList.toggle("active", !signup);
    signupTab.classList.toggle("active", signup);

    if (nameGroup) nameGroup.hidden = !signup;
    if (nameInput) nameInput.required = signup;

    if (passwordInput) {
        passwordInput.autocomplete = signup
            ? "new-password"
            : "current-password";
    }

    if (title) {
        title.textContent = signup
            ? "Create Account"
            : "Welcome Back";
    }

    if (subtitle) {
        subtitle.textContent = signup
            ? "Create your MyShop account"
            : "Login to your MyShop account";
    }

    if (submit) {
        submit.textContent = signup ? "Sign Up" : "Login";
    }

    showAuthMessage("");
}

// =========================================
// 5. LOGIN / REGISTER
// =========================================

async function handleAuthSubmit(event) {
    event.preventDefault();

    const form = document.getElementById("auth-form");
    const submit = document.getElementById("auth-submit");

    if (!form) return;

    const identifier =
        document.getElementById("identifier")?.value.trim();

    const password =
        document.getElementById("password")?.value;

    const name =
        document.getElementById("name")?.value.trim();

    const isSignup =
        document.getElementById("tab-signup")
            ?.classList.contains("active");

    if (!identifier || !password) {
        showAuthMessage("Please enter your email/mobile and password.");
        return;
    }

    if (isSignup && !name) {
        showAuthMessage("Please enter your full name.");
        return;
    }

    if (password.length < 8) {
        showAuthMessage("Password must contain at least 8 characters.");
        return;
    }

    const endpoint = isSignup
        ? "/api/auth/register"
        : "/api/auth/login";

    const payload = isSignup
        ? { name, identifier, password }
        : { identifier, password };

    try {
        if (submit) {
            submit.disabled = true;
            submit.textContent = "Please wait...";
        }

        const data = await authRequest(endpoint, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (!data.token || !data.user) {
            throw new Error("Authentication response is incomplete.");
        }

        saveAuth(data.token, data.user);

        showAuthMessage("Login successful!", false);

        // Both admin and customer use account.html
        window.location.href = "account.html";

    } catch (error) {
        showAuthMessage(error.message || "Unable to authenticate.");
    } finally {
        if (submit) {
            submit.disabled = false;

            submit.textContent =
                document.getElementById("tab-signup")
                    ?.classList.contains("active")
                    ? "Sign Up"
                    : "Login";
        }
    }
}

// =========================================
// 6. VERIFY USER WITH DATABASE
// =========================================

async function verifyLogin() {
    if (!getToken()) return null;

    try {
        const data = await authRequest("/api/auth/me");

        if (!data.user) {
            throw new Error("User not found.");
        }

        saveAuth(getToken(), data.user);

        return data.user;

    } catch (error) {
        console.error("Login verification failed:", error);

        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);

        return null;
    }
}

// =========================================
// 7. PAGE ACCESS HELPERS
// =========================================

async function requireLogin() {
    const user = await verifyLogin();

    if (!user) {
        window.location.href = "login.html";
        return null;
    }

    return user;
}

async function requireAdmin() {
    const user = await verifyLogin();

    if (!user || user.role !== "admin") {
        window.location.href = "login.html";
        return null;
    }

    return user;
}

// =========================================
// 8. INITIALIZE LOGIN PAGE
// =========================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("auth-form");

    if (form) {
        form.addEventListener("submit", handleAuthSubmit);
    }

    const loginTab = document.getElementById("tab-login");
    const signupTab = document.getElementById("tab-signup");

    loginTab?.addEventListener("click", () => {
        setAuthMode("login");
    });

    signupTab?.addEventListener("click", () => {
        setAuthMode("signup");
    });

    if (form) {
        setAuthMode("login");
    }
});

// =========================================
// 9. GLOBAL FUNCTIONS
// =========================================

window.getToken = getToken;
window.getUser = getUser;
window.isLoggedIn = isLoggedIn;
window.logout = logout;
window.setAuthMode = setAuthMode;
window.authRequest = authRequest;
window.requireLogin = requireLogin;
window.requireAdmin = requireAdmin;
window.verifyLogin = verifyLogin;
