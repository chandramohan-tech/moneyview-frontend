/**
 * CredNexa Mock Authentication & Role-Based Access Service
 * ---------------------------------------------------------
 * Structured to mirror future FastAPI + MySQL REST endpoints:
 *   POST /api/auth/register
 *   POST /api/auth/login
 *   POST /api/auth/otp/request
 *   POST /api/auth/otp/verify
 *   POST /api/auth/password/reset
 *   GET  /api/auth/me
 *
 * Security Note:
 * - Fictional demo credentials only.
 * - Passwords are NEVER stored in localStorage or sessionStorage.
 */
(function (global) {
  "use strict";

  var SESSION_KEY = "crednexa_session";
  var CSRF_KEY = "crednexa_csrf_token";
  var API_BASE = "http://localhost:5000/api";
  var BORROWERS_KEY = "crednexa_borrowers";
  var PENDING_REG_KEY = "crednexa_pending_reg";
  var CONTACT_KEY = "crednexa_contact";
  var RESET_ALLOW_KEY = "crednexa_reset_verified";

  function isFileProtocol() {
    return Boolean(global.location && global.location.protocol === "file:");
  }

  function isNestedAgentRoute() {
    return Boolean(global.location && global.location.pathname && global.location.pathname.indexOf("/collection-agent/") !== -1);
  }

  function resolveRootRelative(page) {
    if (isFileProtocol() || !isNestedAgentRoute()) return page;
    return "../../" + page;
  }

  function resolveLoginUrl() {
    return resolveRootRelative("login.html");
  }

  var ROLE_ROUTES = {
    borrower: "borrower-dashboard.html",
    lender: "lender-dashboard.html",
    super_admin: "admin-dashboard.html",
    collection_agent: "agent-dashboard.html"
  };

  var MANAGED_AGENTS_KEY = "crednexa_managed_agents_v1";

  function mockPasswordVerifier(pwd) {
    // Non-reversible salted hash for mock frontend testing (never stores plaintext)
    var s = "crednexa_salt_v1:" + String(pwd || "");
    var h1 = 0x811c9dc5;
    var h2 = 0x9e3779b9;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193);
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
    }
    return "v1_" + (h1 >>> 0).toString(16) + "_" + (h2 >>> 0).toString(16);
  }

  var SEED_MANAGED_AGENTS = [
    {
      id: "AGT-001",
      name: "Rohan Verma",
      email: "agent@crednexa.demo",
      mobile: "+91 9876543210",
      area: "West (Mumbai / Pune)",
      lender: "Crescent Lending",
      status: "Active",
      role: "collection_agent",
      assignedCustomers: ["CUS-101", "CUS-102", "CUS-103", "CUS-104"],
      passwordVerifier: mockPasswordVerifier("Agent@123456"),
      createdAt: "2026-08-12"
    },
    {
      id: "AGT-002",
      name: "Sneha Kulkarni",
      email: "sneha.agent@crednexa.demo",
      mobile: "+91 9822334455",
      area: "West Zone · Pune",
      lender: "Crescent Lending",
      status: "Active",
      role: "collection_agent",
      assignedCustomers: ["CUS-102"],
      passwordVerifier: mockPasswordVerifier("Agent@123456"),
      createdAt: "2026-09-04"
    },
    {
      id: "AGT-003",
      name: "Avinash Singh",
      email: "avinash.agent@crednexa.demo",
      mobile: "+91 9811223344",
      area: "North Zone · Noida",
      lender: "Northstar Finance",
      status: "Deactivated",
      role: "collection_agent",
      assignedCustomers: [],
      passwordVerifier: mockPasswordVerifier("Agent@123456"),
      createdAt: "2026-10-15"
    }
  ];

  function readManagedAgentsRaw() {
    try {
      var raw = localStorage.getItem(MANAGED_AGENTS_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    var copy = SEED_MANAGED_AGENTS.map(function (a) { return Object.assign({}, a); });
    try { localStorage.setItem(MANAGED_AGENTS_KEY, JSON.stringify(copy)); } catch (e) {}
    return copy;
  }

  function writeManagedAgentsRaw(list) {
    try { localStorage.setItem(MANAGED_AGENTS_KEY, JSON.stringify(list)); } catch (e) {}
  }

  // No AI-invented demo accounts; borrowers register directly and lenders/admins use real MySQL auth
  var DEMO_ACCOUNTS = [];

  var BORROWER_PORTFOLIOS = {};

  function getRegisteredBorrowers() {
    try {
      var raw = localStorage.getItem(BORROWERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveRegisteredBorrowers(list) {
    localStorage.setItem(BORROWERS_KEY, JSON.stringify(list));
  }

  function normalize(val) {
    return String(val || "").trim().toLowerCase();
  }

  function findAccountByIdentity(identity) {
    var q = normalize(identity);
    if (!q) return null;
    for (var i = 0; i < DEMO_ACCOUNTS.length; i++) {
      var acc = DEMO_ACCOUNTS[i];
      if (normalize(acc.email) === q || normalize(acc.mobile) === q) {
        return acc;
      }
    }
    var registered = getRegisteredBorrowers();
    for (var j = 0; j < registered.length; j++) {
      var bor = registered[j];
      if (normalize(bor.email) === q || normalize(bor.mobile) === q) {
        return bor;
      }
    }
    var agents = readManagedAgentsRaw();
    for (var k = 0; k < agents.length; k++) {
      var ag = agents[k];
      if (normalize(ag.email) === q || normalize(ag.mobile) === q) {
        return ag;
      }
    }
    return null;
  }

  function isEmailTaken(email) {
    var q = normalize(email);
    if (!q) return false;
    return Boolean(findAccountByIdentity(q));
  }

  function createSession(user) {
    // Store only non-sensitive display & role metadata
    var session = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      area: user.area || "",
      lender: user.lender || "",
      token: "mock_jwt_" + Math.random().toString(36).slice(2),
      issuedAt: Date.now()
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function getCurrentSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function getDashboardUrl(role) {
    var target = ROLE_ROUTES[role];
    if (!target) return null;
    if (target.charAt(0) === "/") return target;
    return resolveRootRelative(target);
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(PENDING_REG_KEY);
    sessionStorage.removeItem(CONTACT_KEY);
    sessionStorage.removeItem(RESET_ALLOW_KEY);
    window.location.href = resolveLoginUrl();
  }

  function requireAuth(allowedRoles) {
    var session = getCurrentSession();
    if (!session || !session.role) {
      window.location.replace(resolveLoginUrl());
      return null;
    }
    if (allowedRoles && allowedRoles.indexOf(session.role) === -1) {
      window.location.replace(getDashboardUrl(session.role));
      return null;
    }
    return session;
  }

  function login(identity, password) {
    var cleanId = String(identity || "").trim();
    if (!cleanId || !password) {
      return { ok: false, error: "Please enter your email or mobile number and password." };
    }
    var user = findAccountByIdentity(cleanId);
    if (!user) {
      return { ok: false, error: "Invalid credentials. No account found for this email or mobile." };
    }
    if (user.role === "collection_agent") {
      if (user.status === "Deactivated") {
        return { ok: false, error: "Your Collection Agent account is deactivated. Contact Super Admin." };
      }
      if (mockPasswordVerifier(password) !== user.passwordVerifier) {
        return { ok: false, error: "Invalid password. Please try again." };
      }
      var agSession = createSession(user);
      return { ok: true, session: agSession, redirectTo: getDashboardUrl("collection_agent") };
    }
    // Demo accounts check fictional demoKey; registered demo borrowers require >= 12 chars
    if (user.demoKey) {
      if (password !== user.demoKey) {
        return { ok: false, error: "Invalid password. Please try again." };
      }
    } else if (password.length < 12) {
      return { ok: false, error: "Invalid password. Registered accounts require at least 12 characters." };
    }

    var session = createSession(user);
    return { ok: true, session: session, redirectTo: getDashboardUrl(user.role) };
  }

  function stageBorrowerRegistration(payload) {
    var name = String(payload.name || "").trim();
    var email = normalize(payload.email);
    var mobile = String(payload.mobile || "").trim();
    var password = String(payload.password || "");
    var confirmPassword = String(payload.confirmPassword || "");

    if (name.length < 2) {
      return { ok: false, error: "Please enter your full name." };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    if (!/^\+?\d{10,15}$/.test(mobile.replace(/\s+/g, ""))) {
      return { ok: false, error: "Please enter a valid mobile number." };
    }
    if (password.length < 12) {
      return { ok: false, error: "Password must be at least 12 characters." };
    }
    if (password !== confirmPassword) {
      return { ok: false, error: "Passwords do not match." };
    }
    if (isEmailTaken(email)) {
      return { ok: false, error: "An account with this email already exists. Please log in instead." };
    }

    // Never store password in storage; only stage non-sensitive borrower profile
    var pending = {
      id: "usr_bor_" + Date.now(),
      name: name,
      email: email,
      mobile: mobile,
      role: "borrower" // Forced borrower role for all public registrations
    };
    sessionStorage.setItem(PENDING_REG_KEY, JSON.stringify(pending));
    sessionStorage.setItem(CONTACT_KEY, email);
    return { ok: true, redirectTo: "otp.html?mode=register" };
  }

  function requestOtpLogin(identity) {
    var cleanId = String(identity || "").trim();
    if (!cleanId) {
      return { ok: false, error: "Please enter your registered email or mobile number first." };
    }
    var user = findAccountByIdentity(cleanId);
    if (!user) {
      return { ok: false, error: "No account found for this email or mobile number." };
    }
    sessionStorage.setItem(CONTACT_KEY, user.email);
    return { ok: true, redirectTo: "otp.html?mode=login" };
  }

  function requestPasswordReset(identity) {
    var cleanId = String(identity || "").trim();
    if (!cleanId) {
      return { ok: false, error: "Please enter your registered email or mobile number." };
    }
    var user = findAccountByIdentity(cleanId);
    if (!user) {
      return { ok: false, error: "No registered account matches this email or mobile number." };
    }
    sessionStorage.setItem(CONTACT_KEY, user.email);
    return { ok: true, redirectTo: "otp.html?mode=reset" };
  }

  function verifyOtp(code, mode) {
    if (!/^\d{6}$/.test(String(code || ""))) {
      return { ok: false, error: "Please enter all 6 digits of the verification code." };
    }

    if (mode === "register") {
      var rawPending = sessionStorage.getItem(PENDING_REG_KEY);
      if (!rawPending) {
        return { ok: false, error: "Registration session expired. Please register again." };
      }
      var pending = JSON.parse(rawPending);
      if (isEmailTaken(pending.email)) {
        return { ok: false, error: "This email is already registered. Please log in." };
      }
      pending.role = "borrower";
      pending.createdAt = new Date().toISOString();
      var list = getRegisteredBorrowers();
      list.push(pending);
      saveRegisteredBorrowers(list);
      sessionStorage.removeItem(PENDING_REG_KEY);

      // Flag matching offline customer for lender link prompt
      var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
      var mobDig = normalizeDigits(pending.mobile);
      var custChanged = false;
      custs.forEach(function (c) {
        if (!c.deletedAt && !c.linkedUserId) {
          var emailMatch = normalize(c.email) === normalize(pending.email);
          var mobMatch = mobDig.length >= 7 && normalizeDigits(c.mobile) === mobDig;
          if (emailMatch || mobMatch) {
            c.pendingLinkPrompt = {
              userId: pending.id,
              email: pending.email,
              name: pending.name,
              detectedAt: pending.createdAt
            };
            custChanged = true;
          }
        }
      });
      if (custChanged) writeJsonList(SHARED_CUSTOMERS_KEY, custs);

      var regSession = createSession(pending);
      return { ok: true, session: regSession, redirectTo: getDashboardUrl("borrower") };
    }

    if (mode === "reset") {
      sessionStorage.setItem(RESET_ALLOW_KEY, "true");
      return { ok: true, allowPasswordReset: true };
    }

    // Default: OTP Login
    var contact = sessionStorage.getItem(CONTACT_KEY);
    var user = findAccountByIdentity(contact);
    if (!user) {
      return { ok: false, error: "Unable to find account for OTP login. Please try again." };
    }
    var loginSession = createSession(user);
    return { ok: true, session: loginSession, redirectTo: getDashboardUrl(user.role) };
  }

  function completePasswordReset(newPassword, confirmPassword) {
    if (sessionStorage.getItem(RESET_ALLOW_KEY) !== "true") {
      return { ok: false, error: "Please verify your OTP first." };
    }
    if (String(newPassword || "").length < 12) {
      return { ok: false, error: "New password must be at least 12 characters." };
    }
    if (newPassword !== confirmPassword) {
      return { ok: false, error: "Passwords do not match." };
    }
    sessionStorage.removeItem(RESET_ALLOW_KEY);
    return { ok: true, redirectTo: "login.html" };
  }

  function getBorrowerPortfolio(email) {
    var key = normalize(email);
    if (BORROWER_PORTFOLIOS[key]) {
      return BORROWER_PORTFOLIOS[key];
    }
    // Brand new borrowers start fresh with zero loans and zero payments
    return {
      summary: { activeLoans: 0, nextEmi: 0, nextDueDate: null, outstanding: 0 },
      loans: [],
      payments: []
    };
  }

  var SHARED_APPS_KEY = "crednexa_shared_applications_v1";
  var SHARED_BORROWERS_KEY = "crednexa_shared_borrowers_v1";
  var SHARED_CUSTOMERS_KEY = "crednexa_store_customers_v1";
  var SHARED_LOANS_KEY = "crednexa_store_loans_v1";
  var SHARED_REPAY_REQS_KEY = "crednexa_shared_repay_requests_v1";
  var SHARED_AGENTS_KEY = "crednexa_shared_agents_v1";
  var BORROWER_PROFILES_KEY = "crednexa_borrower_profiles_v1";

  var DOC_TYPES = [
    { key: "PAN", label: "PAN", detail: "PAN Card" },
    { key: "AADHAAR", label: "Identity & Address Proof", detail: "Aadhaar / Address Proof" },
    { key: "INCOME_PROOF", label: "Income Proof", detail: "Salary Slip / ITR" },
    { key: "BANK_STATEMENT", label: "Bank Statement", detail: "Last 3 Months Statement" }
  ];

  var CHANNELS = {
    ONLINE: "ONLINE",
    OFFLINE_OFFICE: "OFFLINE_OFFICE",
    OFFLINE_EMAIL: "OFFLINE_EMAIL"
  };

  function getChannelMeta(channel) {
    if (channel === CHANNELS.OFFLINE_OFFICE) {
      return { code: CHANNELS.OFFLINE_OFFICE, label: "Offline (Office)", shortLabel: "Offline", badgeClass: "badge-amber", group: "Offline" };
    }
    if (channel === CHANNELS.OFFLINE_EMAIL) {
      return { code: CHANNELS.OFFLINE_EMAIL, label: "Offline (Email)", shortLabel: "Offline", badgeClass: "badge-amber", group: "Offline" };
    }
    return { code: CHANNELS.ONLINE, label: "Online", shortLabel: "Online", badgeClass: "badge-lav", group: "Online" };
  }

  function normalizeDigits(val) {
    return String(val || "").replace(/\D/g, "");
  }

  var INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
    "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
    "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim",
    "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
  ];

  function maskEmail(email) {
    var s = String(email || "").trim();
    var at = s.indexOf("@");
    if (at <= 0) return s;
    return s.charAt(0) + "***" + s.slice(at);
  }

  function maskMobile(mobile) {
    var digits = normalizeDigits(mobile);
    if (digits.length < 4) return mobile || "+91 ******0000";
    return "+91 ******" + digits.slice(-4);
  }

  function maskAccountNumber(acct) {
    var s = String(acct || "").replace(/\s+/g, "");
    if (s.length <= 4) return s;
    return "********" + s.slice(-4);
  }

  function readProfileMap() {
    try {
      var raw = localStorage.getItem(BORROWER_PROFILES_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeProfileMap(map) {
    try { localStorage.setItem(BORROWER_PROFILES_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function getBorrowerProfile(userId, email, fallbackName) {
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var cust = custs.find(function (c) {
      return !c.deletedAt && ((email && normalize(c.email) === normalize(email)) || (userId && c.linkedUserId === userId));
    });
    var existing = map[key] || {};
    var kycStatus = cust ? (cust.docRecords ? deriveKycStatus(cust.docRecords) : (cust.kyc || "Pending")) : (existing.kycStatus || "Pending");
    return Object.assign({
      borrowerId: existing.borrowerId || (cust && cust.id ? cust.id.replace("CUS-", "CN-00") : "CN-00124"),
      name: existing.name || (cust && cust.name) || fallbackName || "Borrower",
      email: existing.email || normalize(email) || "borrower@example.com",
      mobile: existing.mobile || (cust && cust.mobile) || "+91 9876544321",
      dob: existing.dob || (cust && cust.dob) || "",
      address: existing.address || (cust && cust.address) || "",
      city: existing.city || (cust && cust.city) || "Chennai",
      state: existing.state || "Tamil Nadu",
      pinCode: existing.pinCode || "",
      emailVerified: existing.emailVerified !== undefined ? existing.emailVerified : true,
      mobileVerified: existing.mobileVerified !== undefined ? existing.mobileVerified : false,
      kycStatus: kycStatus,
      docRecords: (cust && cust.docRecords) || existing.docRecords || null,
      bankAccount: existing.bankAccount || null,
      twoStepEnabled: Boolean(existing.twoStepEnabled),
      sessions: existing.sessions || [
        { id: "ses_1", device: "Chrome on Windows 11", location: "Chennai, IN", lastActive: "Active now", current: true },
        { id: "ses_2", device: "CredNexa Mobile Web", location: "Bengaluru, IN", lastActive: "2 days ago", current: false }
      ],
      preferences: existing.preferences || {
        language: "English",
        emiReminders: true,
        emailNotifications: true,
        smsNotifications: false
      },
      consents: existing.consents || {
        dataSharing: true,
        marketing: false,
        creditBureau: true
      },
      closureRequest: existing.closureRequest || null
    }, existing, { kycStatus: kycStatus, docRecords: (cust && cust.docRecords) || existing.docRecords || null });
  }

  function saveBorrowerProfile(userId, email, updates) {
    var name = String(updates.name || "").trim();
    var newEmail = normalize(updates.email || email);
    var mobile = String(updates.mobile || "").trim();
    var dob = String(updates.dob || "").trim();
    var pin = String(updates.pinCode || "").trim();
    if (!name || name.length < 2) return { ok: false, error: "Full Name is required." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { ok: false, error: "Enter a valid email address." };
    var mobDig = normalizeDigits(mobile);
    if (mobDig.length !== 10 && !(mobDig.length === 12 && mobDig.indexOf("91") === 0)) {
      return { ok: false, error: "Mobile number must have 10 digits after +91." };
    }
    if (dob) {
      var dobMs = Date.parse(dob);
      if (!isNaN(dobMs) && dobMs > Date.now()) return { ok: false, error: "Date of birth cannot be in the future." };
    }
    if (pin && !/^\d{6}$/.test(pin)) return { ok: false, error: "PIN code must be 6 digits." };

    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email, name);
    var identityChanged = cur.name !== name || cur.dob !== dob || normalizeDigits(cur.mobile) !== mobDig;
    map[key] = Object.assign({}, cur, {
      name: name,
      email: newEmail,
      mobile: mobile,
      dob: dob,
      address: String(updates.address || "").trim(),
      city: String(updates.city || "").trim(),
      state: String(updates.state || "Tamil Nadu"),
      pinCode: pin
    });
    writeProfileMap(map);
    return { ok: true, profile: map[key], identityChanged: identityChanged };
  }

  function verifyBorrowerMobileOtp(userId, email, otp) {
    if (!/^\d{6}$/.test(String(otp || ""))) return { ok: false, error: "Enter a valid 6-digit OTP." };
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.mobileVerified = true;
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, profile: cur };
  }

  function saveBorrowerBankAccount(userId, email, bank) {
    var holder = String(bank.holderName || "").trim();
    var bankName = String(bank.bankName || "").trim();
    var acct = String(bank.accountNumber || "").replace(/\s+/g, "");
    var ifsc = String(bank.ifsc || "").trim().toUpperCase();
    if (!holder || !bankName) return { ok: false, error: "Account holder name and bank name are required." };
    if (!/^\d{9,18}$/.test(acct)) return { ok: false, error: "Account number must be 9 to 18 digits." };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { ok: false, error: "Invalid IFSC format (e.g. HDFC0001234)." };
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.bankAccount = {
      holderName: holder,
      bankName: bankName,
      maskedNumber: maskAccountNumber(acct),
      last4: acct.slice(-4),
      ifsc: ifsc,
      linkedAt: new Date().toISOString().slice(0, 10)
    };
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, profile: cur };
  }

  function changeBorrowerPassword(currentPwd, newPwd, confirmPwd) {
    if (!String(currentPwd || "")) return { ok: false, error: "Current password is required." };
    if (String(newPwd || "").length < 12) return { ok: false, error: "New password must be at least 12 characters." };
    if (newPwd !== confirmPwd) return { ok: false, error: "New passwords do not match." };
    return { ok: true };
  }

  function toggleBorrowerTwoStep(userId, email, otp) {
    if (!/^\d{6}$/.test(String(otp || ""))) return { ok: false, error: "Enter a 6-digit OTP to confirm." };
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.twoStepEnabled = !cur.twoStepEnabled;
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, twoStepEnabled: cur.twoStepEnabled };
  }

  function revokeBorrowerSession(userId, email, sessionId) {
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.sessions = (cur.sessions || []).filter(function (s) { return s.id !== sessionId || s.current; });
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, sessions: cur.sessions };
  }

  function saveBorrowerPreferences(userId, email, prefs) {
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.preferences = Object.assign({}, cur.preferences, prefs);
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, preferences: cur.preferences };
  }

  function saveBorrowerConsents(userId, email, consents) {
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.consents = Object.assign({}, cur.consents, consents);
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, consents: cur.consents };
  }

  function requestBorrowerAccountClosure(userId, email) {
    var loans = getStoreLoans(userId, email).filter(function (l) {
      return l.status === "Active" || l.status === "Overdue";
    });
    if (loans.length > 0) {
      return {
        ok: false,
        blocked: true,
        loans: loans.map(function (l) { return l.id + " (" + l.type + ", " + l.status + ")"; }),
        error: "Account closure blocked while active or overdue loans exist."
      };
    }
    var key = String(userId || normalize(email));
    var map = readProfileMap();
    var cur = getBorrowerProfile(userId, email);
    cur.closureRequest = { id: "CLS-" + Math.floor(100 + Math.random() * 899), requestedAt: new Date().toISOString().slice(0, 10), status: "Pending Lender Review" };
    map[key] = cur;
    writeProfileMap(map);
    return { ok: true, closureRequest: cur.closureRequest };
  }

  function getManagedAgents() {
    return readManagedAgentsRaw().map(function (a) {
      var copy = Object.assign({}, a);
      delete copy.passwordVerifier;
      return copy;
    });
  }

  function generateNextAgentId() {
    var list = readManagedAgentsRaw();
    var maxNum = 0;
    list.forEach(function (a) {
      var m = String(a.id || "").match(/^AGT-(\d+)$/);
      if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
    });
    return "AGT-" + String(maxNum + 1).padStart(3, "0");
  }

  function createManagedAgent(payload) {
    var name = String(payload.name || "").trim();
    var email = normalize(payload.email);
    var mobile = String(payload.mobile || "").trim();
    var password = String(payload.password || "");
    var confirmPassword = String(payload.confirmPassword || "");
    var area = String(payload.area || "").trim();
    var lender = String(payload.lender || "Crescent Lending").trim();
    var status = payload.status === "Deactivated" ? "Deactivated" : "Active";

    if (name.length < 2) return { ok: false, error: "Full name is required." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Valid email address is required." };
    if (isEmailTaken(email)) return { ok: false, error: "An account with this email already exists." };
    if (normalizeDigits(mobile).length < 10) return { ok: false, error: "Valid 10-digit mobile number is required." };
    if (password.length < 8) return { ok: false, error: "Password must be at least 8 characters." };
    if (password !== confirmPassword) return { ok: false, error: "Passwords do not match." };
    if (!area) return { ok: false, error: "Assigned area is required." };

    var list = readManagedAgentsRaw();
    var id = generateNextAgentId();
    var newAgent = {
      id: id,
      name: name,
      email: email,
      mobile: mobile,
      area: area,
      lender: lender,
      status: status,
      role: "collection_agent",
      assignedCustomers: Array.isArray(payload.assignedCustomers) ? payload.assignedCustomers : [],
      passwordVerifier: mockPasswordVerifier(password),
      createdAt: new Date().toISOString().slice(0, 10)
    };
    list.unshift(newAgent);
    writeManagedAgentsRaw(list);

    var safe = Object.assign({}, newAgent);
    delete safe.passwordVerifier;
    return { ok: true, agent: safe };
  }

  function updateManagedAgent(agentId, updates) {
    var list = readManagedAgentsRaw();
    var idx = list.findIndex(function (a) { return a.id === agentId; });
    if (idx === -1) return { ok: false, error: "Agent not found." };
    var nextEmail = normalize(updates.email || list[idx].email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) return { ok: false, error: "Valid email address is required." };
    if (nextEmail !== normalize(list[idx].email) && isEmailTaken(nextEmail)) {
      return { ok: false, error: "Email is already used by another account." };
    }
    list[idx].name = String(updates.name || list[idx].name).trim();
    list[idx].email = nextEmail;
    list[idx].mobile = String(updates.mobile || list[idx].mobile).trim();
    list[idx].area = String(updates.area || list[idx].area).trim();
    list[idx].lender = String(updates.lender || list[idx].lender).trim();
    if (updates.status) list[idx].status = updates.status === "Deactivated" ? "Deactivated" : "Active";
    writeManagedAgentsRaw(list);
    var safe = Object.assign({}, list[idx]);
    delete safe.passwordVerifier;
    return { ok: true, agent: safe };
  }

  function toggleManagedAgentStatus(agentId) {
    var list = readManagedAgentsRaw();
    var agent = list.find(function (a) { return a.id === agentId; });
    if (!agent) return { ok: false, error: "Agent not found." };
    agent.status = agent.status === "Active" ? "Deactivated" : "Active";
    writeManagedAgentsRaw(list);
    return { ok: true, status: agent.status, name: agent.name };
  }

  function resetManagedAgentPassword(agentId, newPassword, confirmPassword) {
    if (String(newPassword || "").length < 8) return { ok: false, error: "Password must be at least 8 characters." };
    if (newPassword !== confirmPassword) return { ok: false, error: "Passwords do not match." };
    var list = readManagedAgentsRaw();
    var agent = list.find(function (a) { return a.id === agentId; });
    if (!agent) return { ok: false, error: "Agent not found." };
    agent.passwordVerifier = mockPasswordVerifier(newPassword);
    writeManagedAgentsRaw(list);
    return { ok: true, name: agent.name };
  }

  function assignCustomersToAgent(agentId, customerIds) {
    var list = readManagedAgentsRaw();
    var agent = list.find(function (a) { return a.id === agentId; });
    if (!agent) return { ok: false, error: "Agent not found." };
    agent.assignedCustomers = Array.isArray(customerIds) ? customerIds.slice() : [];
    writeManagedAgentsRaw(list);
    return { ok: true, assignedCustomers: agent.assignedCustomers };
  }

  function assignLenderToAgent(agentId, lenderName) {
    var list = readManagedAgentsRaw();
    var agent = list.find(function (a) { return a.id === agentId; });
    if (!agent) return { ok: false, error: "Agent not found." };
    agent.lender = String(lenderName || "Crescent Lending").trim();
    writeManagedAgentsRaw(list);
    return { ok: true, lender: agent.lender };
  }

  function getAgentDashboardData(agentIdOrEmail, options) {
    var opts = options || {};
    var list = readManagedAgentsRaw();
    var q = normalize(agentIdOrEmail);
    var agent = list.find(function (a) { return a.id === agentIdOrEmail || normalize(a.email) === q; }) || null;
    var customers = getStoreCustomers();
    var loans = selectActiveLoans();
    var useAllAuthorized = opts.allAuthorized !== false && (!agent || agent.id === "AGT-001");

    var assignedCusts = useAllAuthorized
      ? customers
      : customers.filter(function (c) {
          var assignedIds = (agent && agent.assignedCustomers) || [];
          return assignedIds.indexOf(c.id) !== -1 || assignedIds.indexOf(c.customerId) !== -1;
        });

    var assignedLoans = useAllAuthorized
      ? loans
      : (function () {
          var custMap = {};
          assignedCusts.forEach(function (c) {
            custMap[c.id] = c;
            if (c.email) custMap[normalize(c.email)] = c;
          });
          return loans.filter(function (l) {
            return (l.customerId && custMap[l.customerId]) || (l.email && custMap[normalize(l.email)]) || (l.assignedAgentId && agent && l.assignedAgentId === agent.id);
          });
        })();

    var runningLoans = assignedLoans.filter(function (l) { return l.status !== "Closed"; });
    var todayTarget = runningLoans.reduce(function (s, l) { return s + (Number(l.emi) || 0); }, 0);
    var verifiedCol = runningLoans.filter(function (l) { return l.collectedToday; }).reduce(function (s, l) { return s + (Number(l.emi) || 0); }, 0);
    var pendingToday = Math.max(0, todayTarget - verifiedCol);
    var overdueList = runningLoans.filter(function (l) { return l.status === "Overdue"; });
    var repayRequests = selectRepaymentRequests(null, assignedLoans, "ALL");

    return {
      agent: agent
        ? (function () { var c = Object.assign({}, agent); delete c.passwordVerifier; return c; })()
        : { id: "DEPT-COL-01", name: "Collection Department", email: agentIdOrEmail || "collection@crednexa.com", area: "All Authorized Zones", lender: "All Lenders", role: "collection_agent" },
      assignedCustomers: assignedCusts,
      assignedLoans: assignedLoans,
      overdueLoans: overdueList,
      repaymentRequests: repayRequests,
      metrics: {
        assignedCount: assignedCusts.length,
        dueToday: runningLoans.length,
        todayTarget: todayTarget,
        verifiedCollections: verifiedCol,
        pendingToday: pendingToday,
        overdueCount: overdueList.length
      }
    };
  }

  function getBorrowerNotifications(userId, email) {
    var list = [];
    var loans = getStoreLoans(userId, email).filter(function (l) { return l.status === "Active" || l.status === "Overdue"; });
    loans.forEach(function (l) {
      list.push({
        id: "ntf_emi_" + l.id,
        title: "EMI Reminder: " + l.id,
        message: "₹" + Number(l.emi || 0).toLocaleString("en-IN") + " due on " + (l.due || "upcoming cycle"),
        view: "pay"
      });
    });
    getBorrowerApplications(userId, email).forEach(function (a) {
      list.push({
        id: "ntf_app_" + a.id,
        title: "Application " + a.id + ": " + a.stage,
        message: (a.loanType || "Loan") + " · ₹" + Number(a.amount || 0).toLocaleString("en-IN"),
        view: "status"
      });
    });
    getBorrowerRepaymentRequests(userId, email).forEach(function (r) {
      if (r.status === "Approved" || r.status === "Rejected") {
        list.push({
          id: "ntf_req_" + r.id,
          title: "Repayment Request " + r.id + " " + r.status,
          message: r.lenderDecisionReason || r.requestType,
          view: "repayment-change"
        });
      }
    });
    return list;
  }

  function createEmptyDocSlots() {
    var out = {};
    DOC_TYPES.forEach(function (d) {
      out[d.key] = {
        type: d.key,
        label: d.label,
        detail: d.detail,
        isSeed: false,
        source: null,
        fileName: "",
        mimeType: "",
        sizeBytes: 0,
        blobKey: null,
        uploadedAt: null,
        receivedAt: null,
        receivedFrom: "",
        emailSubject: "",
        originalSeenInOffice: false,
        reviewStatus: "NOT_RECEIVED",
        viewedAt: null,
        verifiedAt: null,
        verifiedBy: "",
        rejectionReason: "",
        history: []
      };
    });
    return out;
  }

  // Pure Selectors (single source of truth, exclude deletedAt / Trashed)
  function calcDaysPastDue(dueDateStr, refDate) {
    if (!dueDateStr || dueDateStr === "Closed") return 0;
    var parsed = Date.parse(dueDateStr);
    if (isNaN(parsed)) return 0;
    var base = refDate ? new Date(refDate) : new Date();
    var todayUtc = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate());
    var dueDt = new Date(parsed);
    var dueUtc = Date.UTC(dueDt.getUTCFullYear(), dueDt.getUTCMonth(), dueDt.getUTCDate());
    return Math.max(0, Math.round((todayUtc - dueUtc) / 86400000));
  }

  function selectActiveLoans(loans) {
    var list = Array.isArray(loans) ? loans : readStore(SHARED_LOANS_KEY, SEED_LOANS);
    return list.filter(function (l) { return !l.deletedAt && l.status !== "Trashed"; });
  }

  function selectOverdueLoans(loans, refDate) {
    return selectActiveLoans(loans)
      .filter(function (l) { return l.status === "Overdue"; })
      .map(function (l) {
        return Object.assign({}, l, {
          daysPastDue: calcDaysPastDue(l.due, refDate) || 12
        });
      });
  }

  function selectAgentQueue(agentId, backendData) {
    var localLoans = selectActiveLoans();
    var remoteLoans = (backendData && Array.isArray(backendData.loans)) ? backendData.loans : [];
    var seenLoan = {};
    var merged = [];
    remoteLoans.forEach(function (l) {
      if (!l || l.deletedAt || l.status === "Trashed") return;
      seenLoan[l.id] = true;
      merged.push(l);
    });
    localLoans.forEach(function (l) {
      if (!l || l.deletedAt || l.status === "Trashed" || seenLoan[l.id]) return;
      seenLoan[l.id] = true;
      merged.push(l);
    });

    var queueLoans = merged.filter(function (l) {
      if (l.status !== "Active" && l.status !== "Overdue") return false;
      if (l.assignedAgentId && agentId && String(l.assignedAgentId) !== String(agentId)) return false;
      return true;
    }).map(function (l) {
      return Object.assign({}, l, {
        customer: l.customer || l.customerName || l.borrower_name || "Borrower",
        email: l.email || l.customerEmail || "",
        channel: l.channel || "ONLINE"
      });
    });

    var allStoreCusts = getStoreCustomers();
    var custByEmail = {};
    var custByName = {};
    allStoreCusts.forEach(function (c) {
      if (c.email) custByEmail[normalize(c.email)] = c;
      if (c.name) custByName[normalize(c.name)] = c;
    });

    var seenCust = {};
    var customers = [];
    queueLoans.forEach(function (l) {
      var cKey = normalize(l.email || l.customer || l.id);
      if (seenCust[cKey]) return;
      seenCust[cKey] = true;
      var matched = (l.email && custByEmail[normalize(l.email)]) || custByName[normalize(l.customer)] || null;
      customers.push({
        id: (matched && matched.id) || (l.borrowerId ? ("USR-" + l.borrowerId) : l.id),
        loanId: l.id,
        name: l.customer,
        city: (matched && matched.city) || l.city || "-",
        mobile: (matched && matched.mobile) || l.mobile || "-",
        email: l.email || (matched && matched.email) || "-",
        channel: (matched && matched.channel) || l.channel || "ONLINE",
        kyc: (matched && (matched.docRecords ? deriveKycStatus(matched.docRecords) : matched.kyc)) || "Verified",
        status: l.status
      });
    });

    var payments = (backendData && Array.isArray(backendData.payments)) ? backendData.payments : [];
    var todayStr = new Date().toISOString().slice(0, 10);
    var todayTarget = queueLoans.reduce(function (s, l) { return s + (Number(l.emi) || 0); }, 0);
    var verifiedToday = payments
      .filter(function (p) { return String(p.date || p.payment_date || "").slice(0, 10) === todayStr; })
      .reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    var totalCollected = payments.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    var overdueLoans = queueLoans.filter(function (l) { return l.status === "Overdue"; });
    var pendingPayments = queueLoans.filter(function (l) { return !l.collectedToday; });

    return {
      loans: queueLoans,
      customers: customers,
      overdueLoans: overdueLoans,
      pendingPayments: pendingPayments,
      metrics: {
        assignedCount: customers.length,
        dueToday: queueLoans.length,
        todayTarget: todayTarget,
        verifiedCollections: verifiedToday || totalCollected,
        pendingToday: Math.max(0, todayTarget - verifiedToday),
        overdueCount: overdueLoans.length
      }
    };
  }

  function selectRepaymentRequests(requests, loans, filterStatus) {
    var reqList = Array.isArray(requests) ? requests : readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var activeLoans = selectActiveLoans(loans);
    var activeLoanMap = {};
    activeLoans.forEach(function (l) { activeLoanMap[l.id] = l; });
    return reqList.filter(function (r) {
      if (r.deletedAt || r.status === "Trashed") return false;
      if (r.loanId && !activeLoanMap[r.loanId]) return false;
      if (filterStatus && filterStatus !== "ALL" && r.status !== filterStatus) return false;
      return true;
    });
  }

  function selectPendingRepaymentRequests(requests, loans) {
    return selectRepaymentRequests(requests, loans, "Pending");
  }

  function selectAllAgents(agents, loans) {
    var agList = Array.isArray(agents) ? agents : readStore(SHARED_AGENTS_KEY, SEED_AGENTS);
    var activeLoans = selectActiveLoans(loans).filter(function (l) { return l.status !== "Closed"; });
    return agList
      .filter(function (a) { return !a.deletedAt && a.status !== "Trashed"; })
      .map(function (a) {
        var assigned = activeLoans.filter(function (l) { return l.assignedAgentId === a.id; });
        return Object.assign({}, a, {
          assignedCount: assigned.length,
          assignedLoanIds: assigned.map(function (l) { return l.id; })
        });
      });
  }

  function selectActiveAgents(agents, loans) {
    return selectAllAgents(agents, loans).filter(function (a) { return a.status === "Active"; });
  }

  function selectCashFlowNext7Days(loans, refDate) {
    var activeLoans = selectActiveLoans(loans).filter(function (l) {
      return l.status === "Active" || l.status === "Overdue";
    });
    var base = refDate ? new Date(refDate) : new Date();
    var startUtc = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate());
    var endUtc = startUtc + 7 * 86400000;
    return activeLoans.reduce(function (sum, l) {
      if (!l.due || l.due === "Closed") return sum;
      var p = Date.parse(l.due);
      if (isNaN(p)) return sum;
      var d = new Date(p);
      var dueUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      if (dueUtc >= startUtc && dueUtc <= endUtc) {
        return sum + (Number(l.emi) || 0);
      }
      return sum;
    }, 0);
  }

  function selectDailyCollections(loans) {
    return selectActiveLoans(loans)
      .filter(function (l) { return l.status === "Active" || l.status === "Overdue"; })
      .map(function (l) {
        var isPaid = Boolean(l.collectedToday);
        return {
          ref: "COL-" + l.id,
          customer: l.customer,
          loanId: l.id,
          expected: Number(l.emi) || 0,
          collected: isPaid ? (Number(l.emi) || 0) : 0,
          method: l.lastPaymentMethod || "UPI",
          status: isPaid ? "Paid" : "Pending"
        };
      });
  }

  function selectOverviewMetrics(state) {
    var loans = state && state.loans ? state.loans : readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var requests = state && state.requests ? state.requests : readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var agents = state && state.agents ? state.agents : readStore(SHARED_AGENTS_KEY, SEED_AGENTS);
    var activeLoans = selectActiveLoans(loans);
    var runningLoans = activeLoans.filter(function (l) { return l.status === "Active" || l.status === "Overdue"; });
    var totalDisbursed = activeLoans.reduce(function (s, l) { return s + (Number(l.principal) || 0); }, 0);
    var totalOutstanding = runningLoans.reduce(function (s, l) { return s + (Number(l.outstanding) || 0); }, 0);
    var dailyCols = selectDailyCollections(loans);
    var expectedToday = dailyCols.reduce(function (s, c) { return s + c.expected; }, 0);
    var collectedToday = dailyCols.reduce(function (s, c) { return s + c.collected; }, 0);
    return {
      overdueCount: selectOverdueLoans(loans).length,
      pendingRequestsCount: selectPendingRepaymentRequests(requests, loans).length,
      activeAgentsCount: selectActiveAgents(agents, loans).length,
      cashFlowNext7Days: selectCashFlowNext7Days(loans),
      activeLoanCount: runningLoans.length,
      totalDisbursed: totalDisbursed,
      totalOutstanding: totalOutstanding,
      totalRecovered: Math.max(0, totalDisbursed - totalOutstanding),
      expectedToday: expectedToday,
      collectedToday: collectedToday,
      remainingToday: Math.max(0, expectedToday - collectedToday)
    };
  }

  // Repayment Requests & Collection Agent Services
  function createRepaymentRequest(payload) {
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var loan = loans.find(function (l) { return l.id === payload.loanId && !l.deletedAt && l.status !== "Trashed" && l.status !== "Closed"; });
    if (!loan) return { ok: false, error: "Selected loan is not active." };

    var reqs = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var maxNum = 2;
    reqs.forEach(function (r) {
      var m = String(r.id || "").match(/^REQ-(\d+)$/);
      if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
    });
    var reqId = "REQ-" + String(maxNum + 1).padStart(2, "0");
    var item = {
      id: reqId,
      requestId: reqId,
      loanId: loan.id,
      customerId: loan.customerId || "",
      borrowerId: payload.borrowerId || loan.userId || loan.email,
      customer: payload.customer || loan.customer,
      email: normalize(payload.email || loan.email),
      requestType: payload.requestType || "EMI Reschedule",
      requestedAmount: Number(payload.requestedAmount) || 0,
      requestedDate: String(payload.requestedDate || "").trim(),
      reason: String(payload.reason || "").trim(),
      status: "Pending",
      lenderDecisionReason: "",
      decidedAt: null,
      decidedBy: "",
      deletedAt: null
    };
    reqs.unshift(item);
    writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
    return { ok: true, request: item };
  }

  function decideRepaymentRequest(requestId, decision, options) {
    var opts = options || {};
    var reqsSnapshot = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var loansSnapshot = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    try {
      var reqs = JSON.parse(JSON.stringify(reqsSnapshot));
      var loans = JSON.parse(JSON.stringify(loansSnapshot));
      var req = reqs.find(function (r) { return r.id === requestId && !r.deletedAt; });
      if (!req) return { ok: false, error: "Repayment request not found." };
      var loan = loans.find(function (l) { return l.id === req.loanId && !l.deletedAt && l.status !== "Trashed"; });
      if (!loan) {
        req.status = "Cancelled";
        writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
        return { ok: false, error: "Linked loan is no longer active; request cancelled." };
      }

      var reason = String(opts.reason || "").trim();
      if (decision === "Rejected" && !reason) {
        return { ok: false, error: "Decision reason is required to reject a request." };
      }

      var nowIso = new Date().toISOString();
      req.status = decision;
      req.lenderDecisionReason = reason || (decision === "Approved" ? "Approved by Lender" : "");
      req.decidedAt = nowIso;
      req.decidedBy = opts.decidedBy || "CredNexa Lender";

      if (decision === "Approved") {
        if (req.requestType === "Part Prepayment") {
          var prepayAmt = Number(opts.approvedAmount || req.requestedAmount) || 0;
          loan.outstanding = Math.max(0, (Number(loan.outstanding) || 0) - prepayAmt);
          var rRate = (Number(loan.rate) || 12) / 12 / 100;
          var remMonths = Math.max(1, (Number(loan.tenureMonths) || 12) - (Number(loan.paidEmis) || 0));
          if (loan.outstanding === 0) {
            loan.status = "Closed";
            loan.due = "Closed";
            loan.assignedAgentId = "";
            loan.assignedAgentName = "";
          } else if (opts.recalcMode === "tenure") {
            var curEmi = Number(loan.emi) || 1;
            if (rRate > 0 && curEmi > loan.outstanding * rRate) {
              var newTen = Math.ceil(Math.log(curEmi / (curEmi - loan.outstanding * rRate)) / Math.log(1 + rRate));
              loan.tenureMonths = Math.max(1, (Number(loan.paidEmis) || 0) + newTen);
            }
          } else {
            loan.emi = rRate > 0
              ? Math.round((loan.outstanding * rRate * Math.pow(1 + rRate, remMonths)) / (Math.pow(1 + rRate, remMonths) - 1))
              : Math.round(loan.outstanding / remMonths);
          }
        } else if (req.requestType === "EMI Reschedule" || req.requestType === "Shift EMI Due Date" || req.requestType === "Extend Loan Tenure") {
          if (opts.newDueDate || req.requestedDate) {
            loan.due = opts.newDueDate || req.requestedDate;
          }
          if (opts.newEmi && Number(opts.newEmi) > 0) {
            loan.emi = Number(opts.newEmi);
          }
        } else if (req.requestType === "Foreclosure") {
          loan.outstanding = 0;
          loan.status = "Closed";
          loan.due = "Closed";
          loan.assignedAgentId = "";
          loan.assignedAgentName = "";
          reqs.forEach(function (other) {
            if (other.id !== req.id && other.loanId === loan.id && other.status === "Pending") {
              other.status = "Cancelled";
              other.lenderDecisionReason = "Loan foreclosed";
            }
          });
        }
      }

      writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
      writeJsonList(SHARED_LOANS_KEY, loans);
      return { ok: true, request: req, loan: loan };
    } catch (e) {
      writeJsonList(SHARED_REPAY_REQS_KEY, reqsSnapshot);
      writeJsonList(SHARED_LOANS_KEY, loansSnapshot);
      return { ok: false, error: "Failed to process repayment request." };
    }
  }

  function cancelRepaymentRequest(requestId, borrowerId, email) {
    var reqs = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var req = reqs.find(function (r) { return r.id === requestId && !r.deletedAt; });
    if (!req) return { ok: false, error: "Request not found." };
    if (req.status !== "Pending") return { ok: false, error: "Only Pending requests can be cancelled." };
    var targetEmail = normalize(email);
    if (borrowerId && req.borrowerId !== borrowerId && (!targetEmail || normalize(req.email) !== targetEmail)) {
      return { ok: false, error: "Unauthorized." };
    }
    req.status = "Cancelled";
    req.lenderDecisionReason = "Cancelled by borrower";
    req.decidedAt = new Date().toISOString();
    writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
    return { ok: true, request: req };
  }

  function getBorrowerRepaymentRequests(userId, email) {
    var reqs = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var targetEmail = normalize(email);
    var loanMap = {};
    loans.forEach(function (l) { loanMap[l.id] = l; });
    var custMap = {};
    custs.forEach(function (c) { custMap[c.id] = c; });

    return reqs
      .filter(function (r) {
        if (userId && r.borrowerId === userId) return true;
        if (targetEmail && normalize(r.email) === targetEmail) return true;
        return false;
      })
      .map(function (r) {
        var ln = loanMap[r.loanId];
        var cust = r.customerId ? custMap[r.customerId] : null;
        var loanInactive = !ln || Boolean(ln.deletedAt) || ln.status === "Trashed" || (cust && Boolean(cust.deletedAt));
        return {
          id: r.id,
          requestId: r.requestId || r.id,
          loanId: r.loanId,
          requestType: r.requestType,
          requestedAmount: r.requestedAmount,
          requestedDate: r.requestedDate,
          reason: r.reason,
          status: loanInactive ? "Cancelled" : r.status,
          lenderDecisionReason: loanInactive ? "" : (r.lenderDecisionReason || ""),
          decidedAt: r.decidedAt,
          loanInactiveNotice: loanInactive ? "This loan is no longer active with this lender" : ""
        };
      });
  }

  function escalateOverdueLoan(loanId, agentId) {
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var agents = readStore(SHARED_AGENTS_KEY, SEED_AGENTS).filter(function (a) { return !a.deletedAt && a.status === "Active"; });
    var loan = loans.find(function (l) { return l.id === loanId && !l.deletedAt && l.status === "Overdue"; });
    if (!loan) return { ok: false, error: "Overdue loan not found." };
    var agent = agentId
      ? agents.find(function (a) { return a.id === agentId; })
      : (agents.find(function (a) { return a.id !== loan.assignedAgentId; }) || agents[0]);
    if (!agent) return { ok: false, error: "No active collection agent available." };

    var nowIso = new Date().toISOString();
    loan.assignedAgentId = agent.id;
    loan.assignedAgentName = agent.name;
    loan.escalationLevel = (Number(loan.escalationLevel) || 0) + 1;
    loan.followUpHistory = Array.isArray(loan.followUpHistory) ? loan.followUpHistory : [];
    loan.followUpHistory.push({
      at: nowIso,
      agentId: agent.id,
      agentName: agent.name,
      level: loan.escalationLevel
    });
    writeJsonList(SHARED_LOANS_KEY, loans);
    return { ok: true, loan: loan, agent: agent };
  }

  function markLoanCollectionPaid(loanId, amount, payDate, method, receipt) {
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var loan = loans.find(function (l) { return l.id === loanId && !l.deletedAt; });
    if (!loan) return { ok: false, error: "Loan not found." };
    var paidAmt = Number(amount) > 0 ? Number(amount) : (Number(loan.emi) || 0);
    loan.collectedToday = true;
    loan.lastPaidAmount = paidAmt;
    loan.lastPaidDate = payDate || new Date().toISOString().slice(0, 10);
    loan.lastPaymentMethod = method || "UPI";
    loan.lastReceipt = receipt || ("RCP-" + Math.floor(1000 + Math.random() * 8999));
    loan.paidEmis = (Number(loan.paidEmis) || 0) + 1;
    loan.paymentsCount = (Number(loan.paymentsCount) || 0) + 1;
    loan.outstanding = Math.max(0, (Number(loan.outstanding) || 0) - paidAmt);
    if (loan.status === "Overdue") {
      loan.status = "Active";
      loan.assignedAgentId = "";
      loan.assignedAgentName = "";
    }
    if (loan.outstanding === 0) {
      loan.status = "Closed";
      loan.due = "Closed";
    }
    writeJsonList(SHARED_LOANS_KEY, loans);
    return { ok: true, loan: loan };
  }

  function markLoanCollectionUnpaid(loanId) {
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var loan = loans.find(function (l) { return l.id === loanId && !l.deletedAt; });
    if (!loan) return { ok: false, error: "Loan not found." };
    var prevAmt = Number(loan.lastPaidAmount) || 0;
    if (loan.collectedToday && prevAmt > 0) {
      loan.outstanding = Math.min(Number(loan.principal) || (Number(loan.outstanding) + prevAmt), (Number(loan.outstanding) || 0) + prevAmt);
      loan.paidEmis = Math.max(0, (Number(loan.paidEmis) || 0) - 1);
      loan.paymentsCount = Math.max(0, (Number(loan.paymentsCount) || 0) - 1);
    }
    loan.collectedToday = false;
    loan.lastPaidAmount = 0;
    if (loan.status === "Closed" && loan.outstanding > 0) loan.status = "Active";
    writeJsonList(SHARED_LOANS_KEY, loans);
    return { ok: true, loan: loan };
  }

  function deleteCollectionAgent(agentId) {
    var agents = readStore(SHARED_AGENTS_KEY, SEED_AGENTS);
    var agent = agents.find(function (a) { return a.id === agentId && !a.deletedAt; });
    if (!agent) return { ok: false, error: "Agent not found." };
    var assignedOverdue = selectOverdueLoans().filter(function (l) { return l.assignedAgentId === agentId; });
    if (assignedOverdue.length > 0) {
      return {
        ok: false,
        blocked: true,
        assignedLoans: assignedOverdue.map(function (l) { return l.id + " (" + l.customer + ")"; }),
        error: "Blocked: " + agent.name + " has assigned overdue loan(s): " + assignedOverdue.map(function (l) { return l.id; }).join(", ") + ". Reassign first."
      };
    }
    agent.deletedAt = new Date().toISOString();
    agent.status = "Trashed";
    writeJsonList(SHARED_AGENTS_KEY, agents);
    return { ok: true, name: agent.name };
  }

  function createSeedDocs() {
    var out = {};
    DOC_TYPES.forEach(function (d) {
      out[d.key] = {
        type: d.key,
        label: d.label,
        detail: d.detail,
        isSeed: true,
        fileName: "Seed record",
        mimeType: "",
        sizeBytes: 0,
        blobKey: null,
        uploadedAt: "Seeded",
        reviewStatus: "SEED_VERIFIED",
        viewedAt: null,
        verifiedAt: "Seeded",
        rejectionReason: ""
      };
    });
    return out;
  }

  function deriveKycStatus(docRecords) {
    if (!docRecords) return "Pending";
    var list = DOC_TYPES.map(function (d) { return docRecords[d.key]; }).filter(Boolean);
    if (list.length === 0) return "Pending";
    if (list.some(function (d) { return d.reviewStatus === "REJECTED"; })) return "Rejected";
    var verifiedCount = list.filter(function (d) { return d.reviewStatus === "VERIFIED" || d.reviewStatus === "SEED_VERIFIED"; }).length;
    if (verifiedCount === DOC_TYPES.length) return "Verified";
    if (verifiedCount > 0) return "Partially Verified";
    return "Pending";
  }

  // IndexedDB wrapper for binary document blobs (max 2 MB each)
  var IDB_NAME = "CredNexaDocsDB";
  var IDB_STORE = "files";

  function openDocsDb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB not supported"));
        return;
      }
      var req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "blobKey" });
        }
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function (e) { reject(e.target.error || new Error("IndexedDB open failed")); };
    });
  }

  function saveFileBlob(blobKey, file) {
    return openDocsDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, "readwrite");
        var store = tx.objectStore(IDB_STORE);
        store.put({
          blobKey: blobKey,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          blob: file
        });
        tx.oncomplete = function () { resolve({ blobKey: blobKey }); };
        tx.onerror = function (e) { reject(e.target.error || new Error("Failed to store file")); };
      });
    });
  }

  function getFileBlob(blobKey) {
    if (!blobKey) return Promise.resolve(null);
    return openDocsDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, "readonly");
        var req = tx.objectStore(IDB_STORE).get(blobKey);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function (e) { reject(e.target.error); };
      });
    });
  }

  function deleteFileBlob(blobKey) {
    if (!blobKey) return Promise.resolve();
    return openDocsDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(blobKey);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    });
  }

  function validateDocumentFile(file) {
    if (!file) return { ok: false, error: "No file selected." };
    var name = String(file.name || "").toLowerCase();
    var mime = String(file.type || "").toLowerCase();
    var extOk = /\.(pdf|jpg|jpeg|png)$/.test(name);
    var mimeOk = mime === "application/pdf" || mime === "image/jpeg" || mime === "image/jpg" || mime === "image/png";
    if (!extOk || !mimeOk) {
      return { ok: false, error: "Only PDF, JPG, or PNG files are allowed." };
    }
    var maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      var mb = (file.size / (1024 * 1024)).toFixed(1);
      return { ok: false, error: "File is " + mb + " MB. Maximum allowed size is 2 MB. Please upload a smaller file." };
    }
    return { ok: true };
  }

  function formatFileSize(bytes) {
    var b = Number(bytes || 0);
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + " MB";
    if (b >= 1024) return Math.round(b / 1024) + " KB";
    return b + " B";
  }

  var SEED_CUSTOMERS = [
    { id: "CUS-101", customerId: "CUS-101", channel: "ONLINE", status: "Active", name: "Kumar", mobile: "+91 ******3210", city: "Chennai", loans: 1, kyc: "Verified", joined: "12 Aug 2026", email: "kumar@example.in", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CUS-102", customerId: "CUS-102", channel: "ONLINE", status: "Active", name: "Priya", mobile: "+91 ******4544", city: "Bengaluru", loans: 1, kyc: "Verified", joined: "03 Sep 2026", email: "priya@example.in", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CUS-103", customerId: "CUS-103", channel: "ONLINE", status: "Active", name: "Ravi", mobile: "+91 ******1190", city: "Hyderabad", loans: 1, kyc: "Verified", joined: "19 Oct 2026", email: "ravi@example.in", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CUS-104", customerId: "CUS-104", channel: "ONLINE", status: "Active", name: "Meena", mobile: "+91 ******7721", city: "Coimbatore", loans: 1, kyc: "Verified", joined: "24 Nov 2026", email: "meena@example.in", isSeed: true, deletedAt: null, docRecords: createSeedDocs() }
  ];

  var SEED_APPLICATIONS = [
    { id: "CN-APP-1024", customerId: "CUS-101", channel: "ONLINE", applicant: "Kumar", loanType: "Personal Loan", amount: 50000, tenureMonths: 12, kyc: "Verified", stage: "Pending Review", email: "kumar@example.in", mobile: "+91 ******3210", dob: "15 Aug 1995", employment: "Salaried", monthlyIncome: 45000, purpose: "Personal expenses", lender: "Crescent Lending", submittedAt: "2027-01-10", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CN-APP-1025", customerId: "CUS-102", channel: "ONLINE", applicant: "Priya", loanType: "Business Loan", amount: 200000, tenureMonths: 24, kyc: "Verified", stage: "Approved", email: "priya@example.in", mobile: "+91 ******4544", dob: "22 Mar 1992", employment: "Business Owner", monthlyIncome: 85000, purpose: "Business expansion", lender: "Crescent Lending", submittedAt: "2027-01-08", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CN-APP-1026", customerId: "CUS-103", channel: "ONLINE", applicant: "Ravi", loanType: "Vehicle Loan", amount: 300000, tenureMonths: 36, kyc: "Verified", stage: "More Info Requested", email: "ravi@example.in", mobile: "+91 ******1190", dob: "09 Nov 1990", employment: "Salaried", monthlyIncome: 60000, purpose: "Vehicle purchase", lender: "Crescent Lending", submittedAt: "2027-01-05", isSeed: true, deletedAt: null, docRecords: createSeedDocs() },
    { id: "CN-APP-1027", customerId: "CUS-104", channel: "ONLINE", applicant: "Meena", loanType: "Education Loan", amount: 150000, tenureMonths: 24, kyc: "Verified", stage: "Pending Review", email: "meena@example.in", mobile: "+91 ******7721", dob: "01 Jul 1998", employment: "Salaried", monthlyIncome: 40000, purpose: "Higher education", lender: "Crescent Lending", submittedAt: "2027-01-12", isSeed: true, deletedAt: null, docRecords: createSeedDocs() }
  ];

  var SEED_LOANS = [
    { id: "CLN-001", customerId: "CUS-101", channel: "ONLINE", customer: "Kumar", email: "kumar@example.in", type: "Personal Loan", principal: 50000, outstanding: 31000, rate: 12, tenureMonths: 12, emi: 4442, paidEmis: 4, due: "2027-02-10", status: "Active", deletedAt: null, paymentsCount: 4, assignedAgentId: "", assignedAgentName: "", escalationLevel: 0, followUpHistory: [] },
    { id: "CLN-002", customerId: "CUS-102", channel: "ONLINE", customer: "Priya", email: "priya@example.in", type: "Business Loan", principal: 200000, outstanding: 185000, rate: 13.5, tenureMonths: 24, emi: 9510, paidEmis: 2, due: "2027-02-05", status: "Active", deletedAt: null, paymentsCount: 2, assignedAgentId: "", assignedAgentName: "", escalationLevel: 0, followUpHistory: [] },
    { id: "CLN-003", customerId: "CUS-103", channel: "ONLINE", customer: "Ravi", email: "ravi@example.in", type: "Vehicle Loan", principal: 300000, outstanding: 190000, rate: 11.5, tenureMonths: 36, emi: 9800, paidEmis: 6, due: "2026-12-09", status: "Overdue", deletedAt: null, paymentsCount: 6, assignedAgentId: "AGT-01", assignedAgentName: "Rohan Verma", escalationLevel: 1, followUpHistory: [{ at: "2026-12-15T10:00:00.000Z", agentId: "AGT-01", agentName: "Rohan Verma", level: 1, note: "Initial overdue assignment" }] },
    { id: "CLN-004", customerId: "CUS-104", channel: "ONLINE", customer: "Anitha", email: "anitha@example.in", type: "Personal Loan", principal: 50000, outstanding: 0, rate: 12, tenureMonths: 24, emi: 2110, paidEmis: 24, due: "Closed", status: "Closed", deletedAt: null, paymentsCount: 24, assignedAgentId: "", assignedAgentName: "", escalationLevel: 0, followUpHistory: [] }
  ];

  var SEED_REPAY_REQUESTS = [
    { id: "REQ-02", requestId: "REQ-02", loanId: "CLN-002", customerId: "CUS-102", borrowerId: "priya@example.in", customer: "Priya", email: "priya@example.in", requestType: "Part Prepayment", requestedAmount: 25000, requestedDate: "2027-02-05", reason: "Requesting ₹25,000 part payment next cycle", status: "Pending", lenderDecisionReason: "", decidedAt: null, decidedBy: "", isSeed: true, deletedAt: null }
  ];

  var SEED_AGENTS = [
    { id: "AGT-01", name: "Rohan Verma", zone: "South Zone · Bengaluru", status: "Active", recoveryRate: 91.4, isSeed: true, deletedAt: null },
    { id: "AGT-02", name: "Sneha Kulkarni", zone: "West Zone · Pune", status: "Active", recoveryRate: 88.5, isSeed: true, deletedAt: null },
    { id: "AGT-03", name: "Avinash Singh", zone: "North Zone · Noida", status: "On Leave", recoveryRate: 84.2, isSeed: true, deletedAt: null }
  ];

  var PURGED_IDS_KEY = "crednexa_purged_ids_v1";

  function getPurgedIds() {
    return readJsonList(PURGED_IDS_KEY);
  }

  function addPurgedId(id) {
    var list = getPurgedIds();
    if (list.indexOf(id) === -1) {
      list.push(id);
      writeJsonList(PURGED_IDS_KEY, list);
    }
  }

  function readStore(key, seed) {
    var purged = getPurgedIds();
    var parsed = null;
    try {
      var raw = localStorage.getItem(key);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) parsed = arr;
      }
    } catch (e) {
      // ignore
    }
    if (!parsed) {
      if (!seed) return [];
      var copy = seed.filter(function (x) { return purged.indexOf(x.id) === -1; }).map(function (x) { return Object.assign({}, x); });
      writeJsonList(key, copy);
      return copy;
    }
    if (seed) {
      var existingIds = {};
      var seedById = {};
      seed.forEach(function (s) { seedById[s.id] = s; });
      var changed = false;
      parsed.forEach(function (x) {
        existingIds[x.id] = true;
        if (!x.channel) {
          x.channel = CHANNELS.ONLINE;
          changed = true;
        }
        if (seedById[x.id] && seedById[x.id].isSeed && !x.isSeed) {
          x.isSeed = true;
          x.docRecords = x.docRecords || createSeedDocs();
          changed = true;
        }
      });
      seed.forEach(function (s) {
        if (!existingIds[s.id] && purged.indexOf(s.id) === -1) {
          parsed.push(Object.assign({}, s));
          changed = true;
        }
      });
      if (changed) writeJsonList(key, parsed);
    }
    return parsed;
  }

  function readJsonList(key) {
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeJsonList(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {
      // ignore storage quota errors
    }
  }

  function getSharedApplications(userId, email) {
    var activeOnly = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS).filter(function (a) { return !a.deletedAt; });
    if (!userId && !email) {
      return activeOnly;
    }
    var targetEmail = normalize(email);
    return activeOnly.filter(function (a) {
      if (userId && a.userId && a.userId === userId) return true;
      if (targetEmail && normalize(a.email) === targetEmail) return true;
      return false;
    });
  }

  function getStoreCustomers() {
    return readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS).filter(function (c) { return !c.deletedAt; });
  }

  function saveStoreCustomers(list) {
    writeJsonList(SHARED_CUSTOMERS_KEY, list);
  }

  function nextLoanId(loans) {
    var maxNum = 4;
    (loans || []).forEach(function (l) {
      var m = String(l.id || "").match(/^CLN-(\d+)$/);
      if (m) {
        var n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    });
    return "CLN-" + String(maxNum + 1).padStart(3, "0");
  }

  function getStoreLoans(userId, email) {
    var all = readStore(SHARED_LOANS_KEY, SEED_LOANS).filter(function (l) { return !l.deletedAt; });
    if (!userId && !email) return all;
    var targetEmail = normalize(email);
    return all.filter(function (l) {
      if (userId && l.userId && l.userId === userId) return true;
      if (targetEmail && normalize(l.email) === targetEmail) return true;
      return false;
    });
  }

  function saveStoreLoans(list) {
    writeJsonList(SHARED_LOANS_KEY, list);
  }

  function getSharedBorrowers() {
    return readJsonList(SHARED_BORROWERS_KEY);
  }

  function submitLoanApplication(payload) {
    var session = getCurrentSession();
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var borrowers = getSharedBorrowers();
    var appId = "APP-" + Math.floor(500 + Math.random() * 450);
    var amountNum = Number(payload.amount) || 50000;
    var tenureNum = Number(payload.tenureMonths) || 12;
    var applicantName = String(payload.fullName || (session && session.name) || "Borrower").trim();
    var applicantEmail = normalize(payload.email || (session && session.email) || "");
    var ownerUserId = String(payload.userId || (session && session.id) || applicantEmail);
    var applicantCity = String(payload.city || "Bengaluru").trim();
    var applicantMobile = String(payload.mobile || "+91 ******3210").trim();
    var docs = Array.isArray(payload.documents) && payload.documents.length ? payload.documents : ["PAN Card", "Identity & Address Proof"];
    var docRecords = payload.docRecords || {};
    DOC_TYPES.forEach(function (dt) {
      if (docRecords[dt.key] && !docRecords[dt.key].source) {
        docRecords[dt.key].source = "BORROWER_UPLOAD";
      }
    });
    var nowIso = new Date().toISOString();

    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var mobDig = normalizeDigits(applicantMobile);
    var cIdx = custs.findIndex(function (c) {
      return !c.deletedAt && (
        normalize(c.email) === applicantEmail ||
        (mobDig.length >= 7 && normalizeDigits(c.mobile) === mobDig) ||
        normalize(c.name) === normalize(applicantName)
      );
    });
    var custId = cIdx >= 0 ? custs[cIdx].id : ("CUS-" + Math.floor(105 + Math.random() * 800));

    var newApp = {
      id: appId,
      customerId: custId,
      channel: CHANNELS.ONLINE,
      userId: ownerUserId,
      applicant: applicantName,
      email: applicantEmail,
      mobile: applicantMobile,
      dob: payload.dob || "15 Aug 1995",
      employment: payload.employment || "Salaried",
      monthlyIncome: Number(payload.monthlyIncome) || 45000,
      city: applicantCity,
      loanType: payload.loanType || "Personal Loan",
      amount: amountNum,
      tenureMonths: tenureNum,
      purpose: payload.purpose || "Personal expenses",
      frequency: payload.frequency || "Monthly",
      lender: "Crescent Lending",
      kyc: deriveKycStatus(docRecords),
      daysInStage: 0,
      stage: "Submitted",
      documents: docs,
      docRecords: docRecords,
      timeline: ["Applied by " + applicantName + " (" + (payload.loanType || "Personal Loan") + ")"],
      timelineSteps: [{ stage: "Submitted", reachedAt: nowIso }],
      submittedAt: nowIso.slice(0, 10)
    };
    apps.unshift(newApp);
    writeJsonList(SHARED_APPS_KEY, apps);

    // Also ensure customer exists in KYC Verification with linked docRecords
    if (cIdx >= 0) {
      custs[cIdx].docRecords = docRecords;
      custs[cIdx].kyc = deriveKycStatus(docRecords);
      if (custs[cIdx].channel && custs[cIdx].channel !== CHANNELS.ONLINE && !custs[cIdx].linkedUserId) {
        custs[cIdx].pendingLinkPrompt = {
          userId: ownerUserId,
          email: applicantEmail,
          name: applicantName,
          detectedAt: nowIso
        };
      }
    } else {
      custs.unshift({
        id: custId,
        customerId: custId,
        channel: CHANNELS.ONLINE,
        status: "Active",
        name: applicantName,
        mobile: applicantMobile,
        city: applicantCity,
        loans: 0,
        kyc: deriveKycStatus(docRecords),
        joined: nowIso.slice(0, 10),
        email: applicantEmail,
        docRecords: docRecords,
        deletedAt: null
      });
    }
    writeJsonList(SHARED_CUSTOMERS_KEY, custs);

    var exists = borrowers.some(function (b) {
      return normalize(b.email) === applicantEmail || normalize(b.name) === normalize(applicantName);
    });
    if (!exists) {
      borrowers.unshift({
        id: "BOR-" + Math.floor(2000 + Math.random() * 7000),
        name: applicantName,
        mobile: applicantMobile,
        pan: "NEWAP0000X",
        city: applicantCity,
        activeLoans: 1,
        creditScoreBand: "700-749",
        kycStatus: "Pending",
        blocked: false,
        joined: "Today",
        email: applicantEmail,
        documents: docs.map(function (d, idx) {
          return { id: "DOC-" + Date.now() + "-" + idx, name: d, type: "KYC", uploadedAt: "Today", status: "Pending" };
        })
      });
      writeJsonList(SHARED_BORROWERS_KEY, borrowers);
    }

    return newApp;
  }

  async function apiLogin(email, password, remember) {
    try {
      var res = await fetch(API_BASE + "/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(email || "").trim().toLowerCase(),
          password: String(password || ""),
          remember: Boolean(remember)
        })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          status: res.status,
          error: data.error || "Invalid email or password."
        };
      }
      if (!data.user || !ROLE_ROUTES[data.user.role]) {
        return {
          ok: false,
          status: 403,
          error: "This account has no portal access. Contact the lender."
        };
      }
      if (data.csrfToken) {
        sessionStorage.setItem(CSRF_KEY, data.csrfToken);
      }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        status: data.user.status
      }));
      return {
        ok: true,
        user: data.user,
        redirectTo: getDashboardUrl(data.user.role)
      };
    } catch (err) {
      return {
        ok: false,
        networkError: true,
        error: "Unable to reach authentication server."
      };
    }
  }

  async function apiMe() {
    try {
      var res = await fetch(API_BASE + "/auth/me", {
        method: "GET",
        credentials: "include"
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok || !data.user) {
        if (res.status === 401 || res.status === 403) {
          sessionStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(CSRF_KEY);
        }
        return { ok: false, status: res.status };
      }
      if (data.csrfToken) {
        sessionStorage.setItem(CSRF_KEY, data.csrfToken);
      }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        status: data.user.status
      }));
      return { ok: true, user: data.user, csrfToken: data.csrfToken };
    } catch (err) {
      return { ok: false, networkError: true };
    }
  }

  async function apiFetchLenderDashboard() {
    try {
      var res = await fetch(API_BASE + "/lender/dashboard", {
        method: "GET",
        credentials: "include"
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        return { ok: false, status: res.status, error: data.error || "Unauthorized" };
      }
      return { ok: true, data: data };
    } catch (err) {
      return { ok: false, networkError: true };
    }
  }

  async function apiLendingRequest(path, method, body) {
    try {
      var opts = {
        method: method || "GET",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": sessionStorage.getItem(CSRF_KEY) || ""
        }
      };
      if (body && method && method !== "GET") {
        opts.body = JSON.stringify(body);
      }
      var res = await fetch(API_BASE + "/lending" + path, opts);
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        return { ok: false, status: res.status, error: data.error || "Request failed." };
      }
      return { ok: true, data: data };
    } catch (err) {
      return { ok: false, networkError: true, error: "Unable to reach lending server." };
    }
  }

  async function apiFetchAgentDashboard() {
    try {
      var res = await fetch(API_BASE + "/agent/dashboard", {
        method: "GET",
        credentials: "include"
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        return { ok: false, status: res.status, error: data.error || "Unauthorized" };
      }
      return { ok: true, data: data };
    } catch (err) {
      return { ok: false, networkError: true };
    }
  }

  async function apiLogout() {
    try {
      var csrfToken = sessionStorage.getItem(CSRF_KEY) || "";
      if (!csrfToken) {
        var meRes = await apiMe();
        if (meRes.ok && meRes.csrfToken) {
          csrfToken = meRes.csrfToken;
        }
      }
      await fetch(API_BASE + "/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken
        }
      });
    } catch (err) {
      // Proceed to clear local session state and redirect
    } finally {
      sessionStorage.removeItem(CSRF_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(PENDING_REG_KEY);
      sessionStorage.removeItem(CONTACT_KEY);
      sessionStorage.removeItem(RESET_ALLOW_KEY);
      window.location.replace(resolveLoginUrl());
    }
  }

  function updateApplicationStatus(appId, status, details) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var idx = -1;
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id === appId) { idx = i; break; }
    }
    if (idx === -1) return null;
    var nowIso = new Date().toISOString();
    var app = apps[idx];
    var steps = Array.isArray(app.timelineSteps) ? app.timelineSteps.slice() : [{ stage: "Submitted", reachedAt: app.submittedAt || nowIso }];
    function addStep(st) {
      if (!steps.some(function (x) { return x.stage === st; })) {
        steps.push({ stage: st, reachedAt: nowIso });
      }
    }

    var createdLoan = null;
    if (status === "Approved") {
      if (!app.isSeed && deriveKycStatus(app.docRecords) !== "Verified" && !(details && details.skipKycCheck)) {
        return { ok: false, error: "Verify all documents before approving." };
      }
      addStep("Under Review"); addStep("Decision"); addStep("Disbursed");
      var sAmt = Number((details && details.sanctionedAmount) || app.amount) || 50000;
      var sRate = Number((details && details.sanctionedRate) || 12) || 12;
      var sTen = Number((details && details.sanctionedTenure) || app.tenureMonths) || 12;
      var r = sRate / 12 / 100;
      var emi = Math.round((sAmt * r * Math.pow(1 + r, sTen)) / (Math.pow(1 + r, sTen) - 1));
      var fee = Number((details && details.processingFee) || 0) || 0;
      var totalRepay = emi * sTen + fee;

      app.sanctionedAmount = sAmt;
      app.sanctionedRate = sRate;
      app.sanctionedTenure = sTen;
      app.approvedTerms = {
        amount: sAmt,
        rate: sRate,
        method: (details && details.method) || "Reducing balance",
        tenureMonths: sTen,
        frequency: (details && details.frequency) || "Monthly",
        processingFee: fee,
        emi: emi,
        totalRepayment: totalRepay,
        reviewerNotes: (details && details.reviewerNotes) || "",
        decisionReason: (details && details.reason) || "Approved by Lender"
      };
      app.kyc = (details && details.docsReviewed !== false) ? "Verified" : "Pending";

      // 2. Create or update customer in KYC Verification
      var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
      var cIdx = custs.findIndex(function (c) {
        return !c.deletedAt && (normalize(c.email) === normalize(app.email) || normalize(c.name) === normalize(app.applicant));
      });
      if (cIdx >= 0) {
        custs[cIdx].kyc = app.kyc;
        custs[cIdx].loans = (Number(custs[cIdx].loans) || 0) + 1;
      } else {
        custs.unshift({
          id: "CUS-" + Math.floor(105 + Math.random() * 800),
          name: app.applicant,
          mobile: app.mobile || "+91 ******3210",
          city: app.city || "Bengaluru",
          loans: 1,
          kyc: app.kyc,
          joined: nowIso.slice(0, 10),
          email: app.email
        });
      }
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);

      // 3. Create Active Loan record (CLN-0xx)
      var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
      var loanId = nextLoanId(loans);
      var dueDt = new Date();
      dueDt.setMonth(dueDt.getMonth() + 1);
      createdLoan = {
        id: loanId,
        appId: app.id,
        customerId: app.customerId || "",
        channel: app.channel || CHANNELS.ONLINE,
        userId: app.userId || app.email,
        customer: app.applicant,
        email: app.email,
        type: app.loanType || "Personal Loan",
        principal: sAmt,
        outstanding: sAmt,
        rate: sRate,
        tenureMonths: sTen,
        emi: emi,
        paidEmis: 0,
        due: dueDt.toISOString().slice(0, 10),
        status: "Active",
        paymentsCount: 0
      };
      loans.unshift(createdLoan);
      writeJsonList(SHARED_LOANS_KEY, loans);
    } else if (status === "Rejected") {
      addStep("Under Review"); addStep("Decision");
      app.rejectionReason = (details && details.reason) || "Did not meet underwriting requirements.";
    } else {
      addStep("Under Review");
      status = "More Info Requested";
      app.requestedDocumentsNote = (details && details.reason) || "Please provide additional verification documents.";
    }

    app.stage = status;
    app.timelineSteps = steps;
    apps[idx] = app;
    writeJsonList(SHARED_APPS_KEY, apps);
    return { app: app, loan: createdLoan };
  }

  function reviewDocument(targetType, targetId, docType, action, reason, reviewerName) {
    var nowIso = new Date().toISOString();
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);

    var app = null;
    var cust = null;
    if (targetType === "app") {
      app = apps.find(function (a) { return a.id === targetId; });
      if (app) {
        cust = custs.find(function (c) { return !c.deletedAt && matchesOwner(c, app); });
      }
    } else {
      cust = custs.find(function (c) { return c.id === targetId; });
      if (cust) {
        app = apps.find(function (a) { return !a.deletedAt && matchesOwner(a, cust); });
      }
    }

    function applyToRecords(recMap) {
      if (!recMap || !recMap[docType]) return null;
      var d = recMap[docType];
      if (d.isSeed) return d;
      if (d.reviewStatus === "NOT_RECEIVED" || d.reviewStatus === "NOT_UPLOADED") {
        return { error: "Not received, add document first." };
      }
      if (action === "VIEW") {
        if (d.reviewStatus === "UPLOADED") d.reviewStatus = "VIEWED";
        d.viewedAt = d.viewedAt || nowIso;
      } else if (action === "VERIFY") {
        if (!d.viewedAt && d.reviewStatus !== "VIEWED" && d.reviewStatus !== "VERIFIED") {
          return { error: "View the document before verifying." };
        }
        if (d.source === "HARD_COPY_SCANNED" && !d.originalSeenInOffice) {
          return { error: "Confirm you have seen the original hard copy in the office before verifying." };
        }
        d.reviewStatus = "VERIFIED";
        d.verifiedAt = nowIso;
        d.verifiedBy = reviewerName || "CredNexa Lender";
        d.rejectionReason = "";
      } else if (action === "REJECT") {
        var rText = String(reason || "").trim();
        if (!rText) return { error: "Rejection reason is required." };
        d.reviewStatus = "REJECTED";
        d.rejectionReason = rText;
      }
      return d;
    }

    var resApp = app ? applyToRecords(app.docRecords) : null;
    var resCust = cust ? applyToRecords(cust.docRecords) : null;
    if ((resApp && resApp.error) || (resCust && resCust.error)) {
      return { ok: false, error: (resApp && resApp.error) || resCust.error };
    }

    if (app && app.docRecords) {
      app.kyc = deriveKycStatus(app.docRecords);
      if (app.kyc === "Verified") {
        var steps = Array.isArray(app.timelineSteps) ? app.timelineSteps.slice() : [];
        if (!steps.some(function (s) { return s.stage === "Documents Verified"; })) {
          steps.push({ stage: "Documents Verified", reachedAt: nowIso });
        }
        app.timelineSteps = steps;
      }
      writeJsonList(SHARED_APPS_KEY, apps);
    }
    if (cust && cust.docRecords) {
      cust.kyc = deriveKycStatus(cust.docRecords);
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    }
    return { ok: true, kyc: (app && app.kyc) || (cust && cust.kyc) || "Pending" };
  }

  function replaceRejectedDocument(appId, docType, newDocMeta) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var app = apps.find(function (a) { return a.id === appId; });
    if (!app) return null;
    app.docRecords = app.docRecords || {};
    app.docRecords[docType] = newDocMeta;
    app.kyc = deriveKycStatus(app.docRecords);
    if (app.stage === "Rejected" || app.stage === "More Info Requested") {
      app.stage = "Submitted";
    }
    writeJsonList(SHARED_APPS_KEY, apps);

    var cust = custs.find(function (c) { return !c.deletedAt && normalize(c.email) === normalize(app.email); });
    if (cust) {
      cust.docRecords = cust.docRecords || {};
      cust.docRecords[docType] = newDocMeta;
      cust.kyc = deriveKycStatus(cust.docRecords);
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    }
    return app;
  }

  function toggleDeactivateAccount(targetType, targetId) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var nextState = true;
    var email = "";
    var name = "";

    if (targetType === "app") {
      var app = apps.find(function (a) { return a.id === targetId && !a.deletedAt; });
      if (!app) return { ok: false, error: "Application not found." };
      nextState = !Boolean(app.deactivated);
      app.deactivated = nextState;
      email = normalize(app.email);
      name = normalize(app.applicant);
      // Sync matching customer & applications
      apps.forEach(function (a) {
        if (!a.deletedAt && ((email && normalize(a.email) === email) || (name && normalize(a.applicant) === name))) {
          a.deactivated = nextState;
        }
      });
      custs.forEach(function (c) {
        if (!c.deletedAt && ((email && normalize(c.email) === email) || (name && normalize(c.name) === name))) {
          c.deactivated = nextState;
        }
      });
    } else {
      var cust = custs.find(function (c) { return c.id === targetId && !c.deletedAt; });
      if (!cust) return { ok: false, error: "Customer not found." };
      nextState = !Boolean(cust.deactivated);
      cust.deactivated = nextState;
      email = normalize(cust.email);
      name = normalize(cust.name);
      apps.forEach(function (a) {
        if (!a.deletedAt && ((email && normalize(a.email) === email) || (name && normalize(a.applicant) === name))) {
          a.deactivated = nextState;
        }
      });
    }

    writeJsonList(SHARED_APPS_KEY, apps);
    writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    return { ok: true, deactivated: nextState };
  }

  var RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

  function matchesOwner(record, owner) {
    if (!record || !owner) return false;
    if (record.customerId && owner.customerId && record.customerId === owner.customerId) return true;
    var rEmail = normalize(record.email);
    var oEmail = normalize(owner.email);
    if (rEmail && oEmail && rEmail === oEmail) return true;
    var rName = normalize(record.applicant || record.customer || record.name);
    var oName = normalize(owner.applicant || owner.customer || owner.name);
    if (rName && oName && rName === oName) return true;
    return false;
  }

  function purgeExpiredTrash() {
    var cutoff = Date.now() - RETENTION_MS;
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);

    var keepApps = apps.filter(function (a) {
      if (a.deletedAt && Date.parse(a.deletedAt) < cutoff) {
        addPurgedId(a.id);
        return false;
      }
      return true;
    });
    var keepCusts = custs.filter(function (c) {
      if (c.deletedAt && Date.parse(c.deletedAt) < cutoff) {
        addPurgedId(c.id);
        return false;
      }
      return true;
    });
    var keepLoans = loans.filter(function (l) {
      if (l.deletedAt && Date.parse(l.deletedAt) < cutoff) {
        addPurgedId(l.id);
        return false;
      }
      return true;
    });

    if (keepApps.length !== apps.length) writeJsonList(SHARED_APPS_KEY, keepApps);
    if (keepCusts.length !== custs.length) writeJsonList(SHARED_CUSTOMERS_KEY, keepCusts);
    if (keepLoans.length !== loans.length) writeJsonList(SHARED_LOANS_KEY, keepLoans);
  }

  function isCustomerDeactivated(userId, email) {
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var targetEmail = normalize(email);
    return custs.some(function (c) {
      return !c.deletedAt && c.deactivated &&
        ((targetEmail && normalize(c.email) === targetEmail) || (userId && c.customerId === userId));
    });
  }

  function getBorrowerApplications(userId, email) {
    purgeExpiredTrash();
    var all = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var targetEmail = normalize(email);
    var linkedCustIds = {};
    custs.forEach(function (c) {
      if ((userId && c.linkedUserId === userId) || (targetEmail && normalize(c.email) === targetEmail)) {
        linkedCustIds[c.id] = true;
        if (c.customerId) linkedCustIds[c.customerId] = true;
      }
    });
    return all
      .filter(function (a) {
        if (userId && a.userId && a.userId === userId) return true;
        if (targetEmail && normalize(a.email) === targetEmail) return true;
        if (a.customerId && linkedCustIds[a.customerId]) return true;
        return false;
      })
      .map(function (a) {
        if (a.deletedAt) {
          return {
            id: a.id,
            applicant: a.applicant,
            loanType: a.loanType,
            amount: a.amount,
            tenureMonths: a.tenureMonths,
            lender: a.lender,
            stage: "Withdrawn by lender",
            withdrawnAt: String(a.deletedAt).slice(0, 10),
            submittedAt: a.submittedAt,
            timelineSteps: a.timelineSteps || [],
            docRecords: a.docRecords || null
          };
        }
        return a;
      });
  }

  function deleteCustomerCascade(customerId, screenName, deletedBy) {
    var appsSnapshot = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custsSnapshot = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var loansSnapshot = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var reqsSnapshot = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    try {
      var apps = JSON.parse(JSON.stringify(appsSnapshot));
      var custs = JSON.parse(JSON.stringify(custsSnapshot));
      var loans = JSON.parse(JSON.stringify(loansSnapshot));
      var reqs = JSON.parse(JSON.stringify(reqsSnapshot));
      var nowIso = new Date().toISOString();
      var cust = custs.find(function (c) { return c.id === customerId && !c.deletedAt; });
      if (!cust) return { ok: false, error: "Customer not found." };

      cust.preTrashStatus = cust.status || (cust.deactivated ? "Deactivated" : "Active");
      cust.status = "Trashed";
      cust.deletedAt = nowIso;
      cust.deletedBy = deletedBy || "CredNexa Lender";
      cust.deletedFromScreen = screenName || "KYC Verification";

      var trashedAppsCount = 0;
      apps.forEach(function (a) {
        if (!a.deletedAt && matchesOwner(a, cust)) {
          a.preTrashStage = a.stage;
          a.stage = "Trashed";
          a.deletedAt = nowIso;
          a.deletedBy = cust.deletedBy;
          a.deletedFromScreen = cust.deletedFromScreen;
          a.deletedWithCustomerId = cust.id;
          trashedAppsCount++;
        }
      });

      var trashedLoansCount = 0;
      var trashedLoanIds = {};
      loans.forEach(function (l) {
        if (!l.deletedAt && matchesOwner(l, cust)) {
          l.preTrashStatus = l.status;
          l.preTrashAssignedAgentId = l.assignedAgentId || "";
          l.preTrashAssignedAgentName = l.assignedAgentName || "";
          l.assignedAgentId = "";
          l.assignedAgentName = "";
          l.status = "Trashed";
          l.deletedAt = nowIso;
          l.deletedBy = cust.deletedBy;
          l.deletedFromScreen = cust.deletedFromScreen;
          l.deletedWithCustomerId = cust.id;
          trashedLoanIds[l.id] = true;
          trashedLoansCount++;
        }
      });

      reqs.forEach(function (r) {
        if (!r.deletedAt && (trashedLoanIds[r.loanId] || matchesOwner(r, cust))) {
          r.preTrashRequestStatus = r.status;
          if (r.status === "Pending") r.status = "Cancelled";
          r.deletedAt = nowIso;
          r.deletedWithCustomerId = cust.id;
        }
      });

      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
      writeJsonList(SHARED_APPS_KEY, apps);
      writeJsonList(SHARED_LOANS_KEY, loans);
      writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
      return { ok: true, name: cust.name, trashedAppsCount: trashedAppsCount, trashedLoansCount: trashedLoansCount };
    } catch (e) {
      writeJsonList(SHARED_CUSTOMERS_KEY, custsSnapshot);
      writeJsonList(SHARED_APPS_KEY, appsSnapshot);
      writeJsonList(SHARED_LOANS_KEY, loansSnapshot);
      writeJsonList(SHARED_REPAY_REQS_KEY, reqsSnapshot);
      return { ok: false, error: "Failed to move customer to Trash. Changes rolled back." };
    }
  }

  function softDeleteApplication(appId, deleteCustomerToo, screenName, deletedBy) {
    var appsSnapshot = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custsSnapshot = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var loansSnapshot = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    try {
      var apps = JSON.parse(JSON.stringify(appsSnapshot));
      var custs = JSON.parse(JSON.stringify(custsSnapshot));
      var loans = JSON.parse(JSON.stringify(loansSnapshot));
      var nowIso = new Date().toISOString();
      var target = apps.find(function (a) { return a.id === appId && !a.deletedAt; });
      if (!target) return { ok: false, error: "Application not found." };

      target.preTrashStage = target.stage;
      target.stage = "Trashed";
      target.deletedAt = nowIso;
      target.deletedBy = deletedBy || "CredNexa Lender";
      target.deletedFromScreen = screenName || "Loan Applications";

      if (target.preTrashStage === "Approved") {
        loans.forEach(function (l) {
          if (!l.deletedAt && (l.appId === appId || matchesOwner(l, target))) {
            l.preTrashStatus = l.status;
            l.status = "Trashed";
            l.deletedAt = nowIso;
            l.deletedBy = target.deletedBy;
            l.deletedFromScreen = target.deletedFromScreen;
            l.deletedWithAppId = appId;
          }
        });
      }

      if (deleteCustomerToo) {
        var linkedCust = custs.find(function (c) { return !c.deletedAt && matchesOwner(c, target); });
        if (linkedCust) {
          return deleteCustomerCascade(linkedCust.id, screenName || "Loan Applications", deletedBy);
        }
      }

      writeJsonList(SHARED_APPS_KEY, apps);
      writeJsonList(SHARED_LOANS_KEY, loans);
      return { ok: true, name: target.applicant };
    } catch (e) {
      writeJsonList(SHARED_APPS_KEY, appsSnapshot);
      writeJsonList(SHARED_CUSTOMERS_KEY, custsSnapshot);
      writeJsonList(SHARED_LOANS_KEY, loansSnapshot);
      return { ok: false, error: "Failed to delete application. Changes rolled back." };
    }
  }

  function softDeleteCustomer(customerId, screenName, deletedBy) {
    return deleteCustomerCascade(customerId, screenName || "KYC Verification", deletedBy);
  }

  function softDeleteLoan(loanId, screenName, deletedBy) {
    var loansSnapshot = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var appsSnapshot = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var reqsSnapshot = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);
    try {
      var loans = JSON.parse(JSON.stringify(loansSnapshot));
      var apps = JSON.parse(JSON.stringify(appsSnapshot));
      var reqs = JSON.parse(JSON.stringify(reqsSnapshot));
      var loan = loans.find(function (l) { return l.id === loanId && !l.deletedAt; });
      if (!loan) return { ok: false, error: "Loan not found or already in Trash." };

      var nowIso = new Date().toISOString();
      loan.preTrashStatus = loan.status;
      loan.preTrashAssignedAgentId = loan.assignedAgentId || "";
      loan.preTrashAssignedAgentName = loan.assignedAgentName || "";
      loan.assignedAgentId = "";
      loan.assignedAgentName = "";
      loan.status = "Trashed";
      loan.deletedAt = nowIso;
      loan.deletedBy = deletedBy || "CredNexa Lender";
      loan.deletedFromScreen = screenName || "Active Loans";

      var appChanged = false;
      apps.forEach(function (a) {
        if (!a.deletedAt && (a.id === loan.appId || matchesOwner(a, loan))) {
          a.preTrashStage = a.stage;
          a.stage = "Trashed";
          a.deletedAt = nowIso;
          a.deletedBy = loan.deletedBy;
          a.deletedFromScreen = loan.deletedFromScreen;
          a.deletedWithLoanId = loanId;
          appChanged = true;
        }
      });

      reqs.forEach(function (r) {
        if (!r.deletedAt && r.loanId === loanId) {
          r.preTrashRequestStatus = r.status;
          if (r.status === "Pending") r.status = "Cancelled";
          r.deletedAt = nowIso;
          r.deletedWithLoanId = loanId;
        }
      });

      writeJsonList(SHARED_LOANS_KEY, loans);
      if (appChanged) writeJsonList(SHARED_APPS_KEY, apps);
      writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
      return { ok: true, customer: loan.customer };
    } catch (e) {
      writeJsonList(SHARED_LOANS_KEY, loansSnapshot);
      writeJsonList(SHARED_APPS_KEY, appsSnapshot);
      writeJsonList(SHARED_REPAY_REQS_KEY, reqsSnapshot);
      return { ok: false, error: "Failed to move loan to Trash. Changes rolled back." };
    }
  }

  function daysLeftFrom(deletedAt) {
    if (!deletedAt) return 30;
    var elapsed = Date.now() - Date.parse(deletedAt);
    return Math.max(0, Math.ceil((RETENTION_MS - elapsed) / (24 * 60 * 60 * 1000)));
  }

  function getTrashItems() {
    purgeExpiredTrash();
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS)
      .filter(function (a) { return Boolean(a.deletedAt); })
      .map(function (a) {
        return {
          itemType: "app",
          id: a.id,
          name: a.applicant,
          subtitle: (a.loanType || "Personal Loan") + " · ₹" + Number(a.amount || 0).toLocaleString("en-IN"),
          deletedAt: a.deletedAt,
          deletedBy: a.deletedBy || "CredNexa Lender",
          deletedFromScreen: a.deletedFromScreen || "Loan Applications",
          daysLeft: daysLeftFrom(a.deletedAt)
        };
      });
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS)
      .filter(function (c) { return Boolean(c.deletedAt); })
      .map(function (c) {
        return {
          itemType: "cust",
          id: c.id,
          name: c.name,
          subtitle: (c.email || "") + " · " + (c.city || ""),
          deletedAt: c.deletedAt,
          deletedBy: c.deletedBy || "CredNexa Lender",
          deletedFromScreen: c.deletedFromScreen || "KYC Verification",
          daysLeft: daysLeftFrom(c.deletedAt)
        };
      });
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS)
      .filter(function (l) { return Boolean(l.deletedAt); })
      .map(function (l) {
        return {
          itemType: "loan",
          id: l.id,
          name: l.customer,
          subtitle: (l.type || "Loan") + " · ₹" + Number(l.principal || 0).toLocaleString("en-IN"),
          deletedAt: l.deletedAt,
          deletedBy: l.deletedBy || "CredNexa Lender",
          deletedFromScreen: l.deletedFromScreen || "Active Loans",
          daysLeft: daysLeftFrom(l.deletedAt)
        };
      });
    return custs.concat(apps, loans);
  }

  function restoreFromTrash(itemType, id) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var reqs = readStore(SHARED_REPAY_REQS_KEY, SEED_REPAY_REQUESTS);

    function restoreLoanFields(l) {
      l.status = l.preTrashStatus || "Active";
      if (l.preTrashAssignedAgentId) {
        l.assignedAgentId = l.preTrashAssignedAgentId;
        l.assignedAgentName = l.preTrashAssignedAgentName || "";
      }
      delete l.preTrashStatus;
      delete l.preTrashAssignedAgentId;
      delete l.preTrashAssignedAgentName;
      delete l.deletedAt;
      delete l.deletedBy;
      delete l.deletedFromScreen;
      delete l.deletedWithCustomerId;
      delete l.deletedWithAppId;
    }

    function restoreReqs(matchFn) {
      reqs.forEach(function (r) {
        if (r.deletedAt && matchFn(r)) {
          if (r.preTrashRequestStatus === "Pending") r.status = "Pending";
          delete r.preTrashRequestStatus;
          delete r.deletedAt;
          delete r.deletedWithLoanId;
          delete r.deletedWithCustomerId;
        }
      });
      writeJsonList(SHARED_REPAY_REQS_KEY, reqs);
    }

    if (itemType === "cust") {
      var cust = custs.find(function (c) { return c.id === id && c.deletedAt; });
      if (!cust) return { ok: false, error: "Customer not found in trash." };
      cust.status = cust.preTrashStatus || "Active";
      cust.deactivated = cust.status === "Deactivated";
      delete cust.preTrashStatus;
      delete cust.deletedAt;
      delete cust.deletedBy;
      delete cust.deletedFromScreen;

      apps.forEach(function (a) {
        if (a.deletedAt && (a.deletedWithCustomerId === id || matchesOwner(a, cust))) {
          a.stage = a.preTrashStage || "Submitted";
          delete a.preTrashStage;
          delete a.deletedAt;
          delete a.deletedBy;
          delete a.deletedFromScreen;
          delete a.deletedWithCustomerId;
        }
      });
      var restLoanIds = {};
      loans.forEach(function (l) {
        if (l.deletedAt && (l.deletedWithCustomerId === id || matchesOwner(l, cust))) {
          restoreLoanFields(l);
          restLoanIds[l.id] = true;
        }
      });
      restoreReqs(function (r) { return r.deletedWithCustomerId === id || restLoanIds[r.loanId]; });
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
      writeJsonList(SHARED_APPS_KEY, apps);
      writeJsonList(SHARED_LOANS_KEY, loans);
      return { ok: true, name: cust.name };
    }

    if (itemType === "app") {
      var app = apps.find(function (a) { return a.id === id && a.deletedAt; });
      if (!app) return { ok: false, error: "Application not found in trash." };
      app.stage = app.preTrashStage || "Submitted";
      delete app.preTrashStage;
      delete app.deletedAt;
      delete app.deletedBy;
      delete app.deletedFromScreen;
      delete app.deletedWithCustomerId;
      writeJsonList(SHARED_APPS_KEY, apps);

      custs.forEach(function (c) {
        if (c.deletedAt && matchesOwner(c, app)) {
          c.status = c.preTrashStatus || "Active";
          c.deactivated = c.status === "Deactivated";
          delete c.preTrashStatus;
          delete c.deletedAt;
          delete c.deletedBy;
          delete c.deletedFromScreen;
        }
      });
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);

      loans.forEach(function (l) {
        if (l.deletedAt && (l.deletedWithAppId === id || l.appId === id || matchesOwner(l, app))) {
          restoreLoanFields(l);
        }
      });
      writeJsonList(SHARED_LOANS_KEY, loans);
      return { ok: true, name: app.applicant };
    }

    if (itemType === "loan") {
      var loan = loans.find(function (l) { return l.id === id && l.deletedAt; });
      if (!loan) return { ok: false, error: "Loan not found in trash." };
      restoreLoanFields(loan);
      writeJsonList(SHARED_LOANS_KEY, loans);

      apps.forEach(function (a) {
        if (a.deletedAt && a.deletedWithLoanId === id) {
          a.stage = a.preTrashStage || "Approved";
          delete a.preTrashStage;
          delete a.deletedAt;
          delete a.deletedBy;
          delete a.deletedFromScreen;
          delete a.deletedWithLoanId;
        }
      });
      writeJsonList(SHARED_APPS_KEY, apps);
      restoreReqs(function (r) { return r.deletedWithLoanId === id || r.loanId === id; });
      return { ok: true, name: loan.customer };
    }
    return { ok: false, error: "Unknown item type." };
  }

  function restoreAllTrash() {
    var items = getTrashItems();
    items.forEach(function (it) {
      restoreFromTrash(it.itemType, it.id);
    });
    return { ok: true, count: items.length };
  }

  function permanentDelete(itemType, id) {
    addPurgedId(id);
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);

    if (itemType === "cust") {
      var cust = custs.find(function (c) { return c.id === id; });
      writeJsonList(SHARED_CUSTOMERS_KEY, custs.filter(function (c) { return c.id !== id; }));
      if (cust) {
        apps.forEach(function (a) {
          if (a.deletedWithCustomerId === id || matchesOwner(a, cust)) {
            addPurgedId(a.id);
            if (a.docRecords) {
              Object.keys(a.docRecords).forEach(function (k) {
                var rec = a.docRecords[k];
                if (rec && rec.blobKey) deleteFileBlob(rec.blobKey);
              });
            }
          }
        });
        writeJsonList(SHARED_APPS_KEY, apps.filter(function (a) {
          return !(a.deletedWithCustomerId === id || matchesOwner(a, cust));
        }));
        loans.forEach(function (l) {
          if (l.deletedWithCustomerId === id || matchesOwner(l, cust)) addPurgedId(l.id);
        });
        writeJsonList(SHARED_LOANS_KEY, loans.filter(function (l) {
          return !(l.deletedWithCustomerId === id || matchesOwner(l, cust));
        }));
      }
      return { ok: true };
    }

    if (itemType === "app") {
      var target = apps.find(function (a) { return a.id === id; });
      if (target && target.docRecords) {
        Object.keys(target.docRecords).forEach(function (k) {
          var rec = target.docRecords[k];
          if (rec && rec.blobKey) deleteFileBlob(rec.blobKey);
        });
      }
      writeJsonList(SHARED_APPS_KEY, apps.filter(function (a) { return a.id !== id; }));
      if (target) {
        loans.forEach(function (l) {
          if (l.deletedWithAppId === id || l.appId === id) addPurgedId(l.id);
        });
        writeJsonList(SHARED_LOANS_KEY, loans.filter(function (l) {
          return !(l.deletedWithAppId === id || l.appId === id);
        }));
      }
      return { ok: true };
    }

    if (itemType === "loan") {
      writeJsonList(SHARED_LOANS_KEY, loans.filter(function (l) { return l.id !== id; }));
      return { ok: true };
    }
    return { ok: false, error: "Unknown item type." };
  }

  function setCustomerKycStatus(customerId, kycStatus) {
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var c = custs.find(function (x) { return x.id === customerId && !x.deletedAt; });
    if (!c) return null;
    c.kyc = kycStatus;
    writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    return c;
  }

  function nextAppId(apps) {
    var maxNum = 1027;
    (apps || []).forEach(function (a) {
      var m = String(a.id || "").match(/^CN-APP-(\d+)$/);
      if (m) {
        var n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    });
    return "CN-APP-" + (maxNum + 1);
  }

  function findDuplicateCustomer(email, mobile) {
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS).filter(function (c) { return !c.deletedAt; });
    var targetEmail = normalize(email);
    var mobDig = normalizeDigits(mobile);
    return custs.find(function (c) {
      if (targetEmail && normalize(c.email) === targetEmail) return true;
      if (mobDig.length >= 7 && normalizeDigits(c.mobile) === mobDig) return true;
      return false;
    }) || null;
  }

  function createOfflineCustomerIntake(payload) {
    var channel = payload.channel === CHANNELS.OFFLINE_EMAIL ? CHANNELS.OFFLINE_EMAIL : CHANNELS.OFFLINE_OFFICE;
    var name = String(payload.name || "").trim();
    var mobile = String(payload.mobile || "").trim();
    var email = normalize(payload.email || "");
    var city = String(payload.city || "").trim();
    if (!name || !mobile || !email || !city) {
      return { ok: false, error: "Full name, mobile, email, and city are required." };
    }
    if (channel === CHANNELS.OFFLINE_EMAIL) {
      if (!String(payload.emailSender || "").trim() || !String(payload.emailReceivedDate || "").trim() || !String(payload.emailSubject || "").trim()) {
        return { ok: false, error: "Sender email, date received, and email subject are required for Offline (Email) intake." };
      }
    }

    var dup = findDuplicateCustomer(email, mobile);
    if (dup && !payload.linkToExistingCustomerId) {
      return {
        ok: false,
        duplicate: true,
        existingCustomer: dup,
        error: "Existing customer found: " + dup.name + " (" + dup.id + "). Open existing record or link this application instead of creating a duplicate."
      };
    }

    var appsSnapshot = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custsSnapshot = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    try {
      var apps = JSON.parse(JSON.stringify(appsSnapshot));
      var custs = JSON.parse(JSON.stringify(custsSnapshot));
      var nowIso = new Date().toISOString();
      var todayStr = nowIso.slice(0, 10);

      var targetCust = null;
      if (payload.linkToExistingCustomerId) {
        targetCust = custs.find(function (c) { return c.id === payload.linkToExistingCustomerId && !c.deletedAt; });
        if (!targetCust) return { ok: false, error: "Existing customer not found for linking." };
      } else {
        var custId = "CUS-" + Math.floor(105 + Math.random() * 800);
        while (custs.some(function (c) { return c.id === custId; })) {
          custId = "CUS-" + Math.floor(105 + Math.random() * 800);
        }
        targetCust = {
          id: custId,
          customerId: custId,
          channel: channel,
          status: "Active",
          name: name,
          mobile: mobile,
          city: city,
          dob: payload.dob || "15 Aug 1995",
          employment: payload.employment || "Salaried",
          monthlyIncome: Number(payload.monthlyIncome) || 45000,
          address: payload.address || "",
          intakeDate: todayStr,
          intakeNotes: String(payload.intakeNotes || "").trim(),
          emailSender: channel === CHANNELS.OFFLINE_EMAIL ? normalize(payload.emailSender) : "",
          emailReceivedDate: channel === CHANNELS.OFFLINE_EMAIL ? String(payload.emailReceivedDate) : "",
          emailSubject: channel === CHANNELS.OFFLINE_EMAIL ? String(payload.emailSubject || "").trim() : "",
          loans: 0,
          kyc: "Pending",
          joined: todayStr,
          email: email,
          docRecords: createEmptyDocSlots(),
          deletedAt: null
        };
        custs.unshift(targetCust);
      }

      var appId = nextAppId(apps);
      var appDocs = payload.linkToExistingCustomerId && targetCust.docRecords
        ? JSON.parse(JSON.stringify(targetCust.docRecords))
        : createEmptyDocSlots();

      var newApp = {
        id: appId,
        customerId: targetCust.id,
        channel: channel,
        userId: targetCust.linkedUserId || email,
        applicant: targetCust.name,
        email: targetCust.email,
        mobile: targetCust.mobile,
        dob: payload.dob || targetCust.dob || "15 Aug 1995",
        employment: payload.employment || targetCust.employment || "Salaried",
        monthlyIncome: Number(payload.monthlyIncome) || targetCust.monthlyIncome || 45000,
        city: targetCust.city,
        address: payload.address || targetCust.address || "",
        loanType: payload.loanType || "Personal Loan",
        amount: Number(payload.amount) || 50000,
        tenureMonths: Number(payload.tenureMonths) || 12,
        purpose: String(payload.purpose || "Personal expenses").trim(),
        frequency: "Monthly",
        lender: "Crescent Lending",
        kyc: deriveKycStatus(appDocs),
        daysInStage: 0,
        stage: "Submitted",
        documents: [],
        docRecords: appDocs,
        timeline: ["Added via " + getChannelMeta(channel).label + " by Lender"],
        timelineSteps: [{ stage: "Submitted", reachedAt: nowIso }],
        submittedAt: todayStr,
        deletedAt: null
      };
      apps.unshift(newApp);

      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
      writeJsonList(SHARED_APPS_KEY, apps);
      return { ok: true, customer: targetCust, application: newApp };
    } catch (e) {
      writeJsonList(SHARED_CUSTOMERS_KEY, custsSnapshot);
      writeJsonList(SHARED_APPS_KEY, appsSnapshot);
      return { ok: false, error: "Transaction failed; changes rolled back." };
    }
  }

  function uploadOfflineDocument(targetType, targetId, docType, meta) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var app = null;
    var cust = null;
    if (targetType === "app") {
      app = apps.find(function (a) { return a.id === targetId && !a.deletedAt; });
      if (app) cust = custs.find(function (c) { return !c.deletedAt && matchesOwner(c, app); });
    } else {
      cust = custs.find(function (c) { return c.id === targetId && !c.deletedAt; });
      if (cust) app = apps.find(function (a) { return !a.deletedAt && matchesOwner(a, cust); });
    }
    if (!app && !cust) return { ok: false, error: "Record not found." };

    var source = meta.source === "EMAIL_ATTACHMENT" ? "EMAIL_ATTACHMENT" : "HARD_COPY_SCANNED";
    if (source === "HARD_COPY_SCANNED" && !String(meta.receivedAt || "").trim()) {
      return { ok: false, error: "Date received in office is required." };
    }
    if (source === "EMAIL_ATTACHMENT") {
      if (!String(meta.receivedFrom || "").trim() || !String(meta.receivedAt || "").trim() || !String(meta.emailSubject || "").trim()) {
        return { ok: false, error: "Sender email, date received, and email subject are required." };
      }
    }

    var nowIso = new Date().toISOString();
    var dtMeta = DOC_TYPES.find(function (d) { return d.key === docType; }) || { key: docType, label: docType, detail: "" };

    function applyUpload(recMap) {
      if (!recMap) recMap = createEmptyDocSlots();
      var prev = recMap[docType];
      if (prev && prev.isSeed) return { error: "Seed records cannot be replaced." };
      var history = (prev && Array.isArray(prev.history)) ? prev.history.slice() : [];
      if (prev && prev.fileName && prev.reviewStatus !== "NOT_RECEIVED" && prev.reviewStatus !== "NOT_UPLOADED") {
        history.push({
          fileName: prev.fileName,
          mimeType: prev.mimeType,
          sizeBytes: prev.sizeBytes,
          blobKey: prev.blobKey,
          uploadedAt: prev.uploadedAt,
          source: prev.source,
          replacedAt: nowIso
        });
      }
      recMap[docType] = {
        type: docType,
        label: dtMeta.label,
        detail: dtMeta.detail,
        isSeed: false,
        source: source,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        blobKey: meta.blobKey,
        uploadedAt: nowIso.slice(0, 10),
        receivedAt: meta.receivedAt,
        receivedFrom: source === "EMAIL_ATTACHMENT" ? normalize(meta.receivedFrom) : "",
        emailSubject: source === "EMAIL_ATTACHMENT" ? String(meta.emailSubject || "").trim() : "",
        originalSeenInOffice: source === "HARD_COPY_SCANNED" ? Boolean(meta.originalSeenInOffice) : false,
        reviewStatus: "UPLOADED",
        viewedAt: null,
        verifiedAt: null,
        verifiedBy: "",
        rejectionReason: "",
        history: history
      };
      return recMap;
    }

    if (app) {
      var resA = applyUpload(app.docRecords);
      if (resA.error) return { ok: false, error: resA.error };
      app.docRecords = resA;
      app.kyc = deriveKycStatus(app.docRecords);
      writeJsonList(SHARED_APPS_KEY, apps);
    }
    if (cust) {
      var resC = applyUpload(cust.docRecords);
      if (resC.error) return { ok: false, error: resC.error };
      cust.docRecords = resC;
      cust.kyc = deriveKycStatus(cust.docRecords);
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    }
    return { ok: true, kyc: (app && app.kyc) || (cust && cust.kyc) || "Pending" };
  }

  function setDocumentOriginalSeen(targetType, targetId, docType, seen) {
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var app = null;
    var cust = null;
    if (targetType === "app") {
      app = apps.find(function (a) { return a.id === targetId; });
      if (app) cust = custs.find(function (c) { return !c.deletedAt && matchesOwner(c, app); });
    } else {
      cust = custs.find(function (c) { return c.id === targetId; });
      if (cust) app = apps.find(function (a) { return !a.deletedAt && matchesOwner(a, cust); });
    }
    if (app && app.docRecords && app.docRecords[docType]) {
      app.docRecords[docType].originalSeenInOffice = Boolean(seen);
      writeJsonList(SHARED_APPS_KEY, apps);
    }
    if (cust && cust.docRecords && cust.docRecords[docType]) {
      cust.docRecords[docType].originalSeenInOffice = Boolean(seen);
      writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    }
    return { ok: true };
  }

  function linkBorrowerAccount(customerId) {
    var custs = readStore(SHARED_CUSTOMERS_KEY, SEED_CUSTOMERS);
    var apps = readStore(SHARED_APPS_KEY, SEED_APPLICATIONS);
    var cust = custs.find(function (c) { return c.id === customerId && !c.deletedAt; });
    if (!cust || !cust.pendingLinkPrompt) {
      return { ok: false, error: "No pending borrower account link found." };
    }
    var promptInfo = cust.pendingLinkPrompt;
    cust.linkedUserId = promptInfo.userId;
    cust.channel = CHANNELS.ONLINE;
    delete cust.pendingLinkPrompt;
    apps.forEach(function (a) {
      if (!a.deletedAt && (a.customerId === cust.id || matchesOwner(a, cust))) {
        a.userId = promptInfo.userId;
      }
    });
    writeJsonList(SHARED_CUSTOMERS_KEY, custs);
    writeJsonList(SHARED_APPS_KEY, apps);
    return { ok: true, customer: cust };
  }

  function addStoreCustomer(payload) {
    return createOfflineCustomerIntake(Object.assign({
      channel: CHANNELS.OFFLINE_OFFICE,
      loanType: "Personal Loan",
      amount: 50000,
      tenureMonths: 12,
      purpose: "Personal expenses"
    }, payload));
  }

  function addStoreLoan(payload) {
    var loans = readStore(SHARED_LOANS_KEY, SEED_LOANS);
    var item = Object.assign({
      id: nextLoanId(loans),
      paidEmis: 0,
      paymentsCount: 0,
      status: "Active",
      deletedAt: null
    }, payload);
    loans.unshift(item);
    writeJsonList(SHARED_LOANS_KEY, loans);
    return item;
  }

  global.CredNexaAuth = {
    ROLE_ROUTES: ROLE_ROUTES,
    login: login,
    apiLogin: apiLogin,
    apiMe: apiMe,
    apiFetchLenderDashboard: apiFetchLenderDashboard,
    apiFetchAgentDashboard: apiFetchAgentDashboard,
    apiLendingRequest: apiLendingRequest,
    apiLogout: apiLogout,
    stageBorrowerRegistration: stageBorrowerRegistration,
    requestOtpLogin: requestOtpLogin,
    requestPasswordReset: requestPasswordReset,
    verifyOtp: verifyOtp,
    completePasswordReset: completePasswordReset,
    getCurrentSession: getCurrentSession,
    getDashboardUrl: getDashboardUrl,
    requireAuth: requireAuth,
    logout: logout,
    getBorrowerPortfolio: getBorrowerPortfolio,
    submitLoanApplication: submitLoanApplication,
    updateApplicationStatus: updateApplicationStatus,
    getSharedApplications: getSharedApplications,
    getBorrowerApplications: getBorrowerApplications,
    isCustomerDeactivated: isCustomerDeactivated,
    getStoreCustomers: getStoreCustomers,
    saveStoreCustomers: saveStoreCustomers,
    setCustomerKycStatus: setCustomerKycStatus,
    addStoreCustomer: addStoreCustomer,
    getStoreLoans: getStoreLoans,
    saveStoreLoans: saveStoreLoans,
    addStoreLoan: addStoreLoan,
    toggleDeactivateAccount: toggleDeactivateAccount,
    deleteCustomerCascade: deleteCustomerCascade,
    softDeleteApplication: softDeleteApplication,
    softDeleteCustomer: softDeleteCustomer,
    softDeleteLoan: softDeleteLoan,
    getTrashItems: getTrashItems,
    restoreFromTrash: restoreFromTrash,
    restoreAllTrash: restoreAllTrash,
    permanentDelete: permanentDelete,
    DOC_TYPES: DOC_TYPES,
    CHANNELS: CHANNELS,
    getChannelMeta: getChannelMeta,
    createEmptyDocSlots: createEmptyDocSlots,
    findDuplicateCustomer: findDuplicateCustomer,
    createOfflineCustomerIntake: createOfflineCustomerIntake,
    uploadOfflineDocument: uploadOfflineDocument,
    setDocumentOriginalSeen: setDocumentOriginalSeen,
    linkBorrowerAccount: linkBorrowerAccount,
    deriveKycStatus: deriveKycStatus,
    saveFileBlob: saveFileBlob,
    getFileBlob: getFileBlob,
    deleteFileBlob: deleteFileBlob,
    validateDocumentFile: validateDocumentFile,
    formatFileSize: formatFileSize,
    reviewDocument: reviewDocument,
    replaceRejectedDocument: replaceRejectedDocument,
    getSharedBorrowers: getSharedBorrowers,
    calcDaysPastDue: calcDaysPastDue,
    selectActiveLoans: selectActiveLoans,
    selectOverdueLoans: selectOverdueLoans,
    selectAgentQueue: selectAgentQueue,
    selectRepaymentRequests: selectRepaymentRequests,
    selectPendingRepaymentRequests: selectPendingRepaymentRequests,
    selectAllAgents: selectAllAgents,
    selectActiveAgents: selectActiveAgents,
    selectCashFlowNext7Days: selectCashFlowNext7Days,
    selectDailyCollections: selectDailyCollections,
    selectOverviewMetrics: selectOverviewMetrics,
    createRepaymentRequest: createRepaymentRequest,
    decideRepaymentRequest: decideRepaymentRequest,
    cancelRepaymentRequest: cancelRepaymentRequest,
    getBorrowerRepaymentRequests: getBorrowerRepaymentRequests,
    escalateOverdueLoan: escalateOverdueLoan,
    markLoanCollectionPaid: markLoanCollectionPaid,
    markLoanCollectionUnpaid: markLoanCollectionUnpaid,
    deleteCollectionAgent: deleteCollectionAgent,
    INDIAN_STATES: INDIAN_STATES,
    maskEmail: maskEmail,
    maskMobile: maskMobile,
    maskAccountNumber: maskAccountNumber,
    getBorrowerProfile: getBorrowerProfile,
    saveBorrowerProfile: saveBorrowerProfile,
    verifyBorrowerMobileOtp: verifyBorrowerMobileOtp,
    saveBorrowerBankAccount: saveBorrowerBankAccount,
    changeBorrowerPassword: changeBorrowerPassword,
    toggleBorrowerTwoStep: toggleBorrowerTwoStep,
    revokeBorrowerSession: revokeBorrowerSession,
    saveBorrowerPreferences: saveBorrowerPreferences,
    saveBorrowerConsents: saveBorrowerConsents,
    requestBorrowerAccountClosure: requestBorrowerAccountClosure,
    getBorrowerNotifications: getBorrowerNotifications,
    getManagedAgents: getManagedAgents,
    generateNextAgentId: generateNextAgentId,
    createManagedAgent: createManagedAgent,
    updateManagedAgent: updateManagedAgent,
    toggleManagedAgentStatus: toggleManagedAgentStatus,
    resetManagedAgentPassword: resetManagedAgentPassword,
    assignCustomersToAgent: assignCustomersToAgent,
    assignLenderToAgent: assignLenderToAgent,
    getAgentDashboardData: getAgentDashboardData
  };
})(window);
