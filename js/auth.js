
import { auth, googleProvider, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// ELEMENTS
// ========================================

const $ = (id) => document.getElementById(id);

const authForm = $("authForm");
const emailInput = $("email");
const passwordInput = $("password");
const nameInput = $("name");

const nameGroup = $("nameGroup");
const authButton = $("authButton");
const googleButton = $("googleButton");

const switchButton = $("switchButton");
const switchText = $("switchText");

const formTitle = $("formTitle");
const formSubtitle = $("formSubtitle");
const statusMessage = $("statusMessage");

// ========================================
// STATE
// ========================================

let isSignup = false;
let loading = false;
let authActionInProgress = false;

// ========================================
// MESSAGE
// ========================================

function showMessage(message, type = "error") {
  statusMessage.textContent = message;

  statusMessage.style.color =
    type === "success" ? "#4ade80" : "#fb7185";
}

// ========================================
// LOADING
// ========================================

function setLoading(value) {
  loading = value;

  authButton.disabled = value;
  googleButton.disabled = value;
  switchButton.style.pointerEvents = value ? "none" : "auto";

  authButton.textContent = value
    ? "Please wait..."
    : isSignup
      ? "Create Account"
      : "Sign In";
}

// ========================================
// ERROR HANDLING
// ========================================

function getErrorMessage(error) {
  const errors = {
    "auth/email-already-in-use":
      "This email is already registered.",

    "auth/invalid-email":
      "Please enter a valid email address.",

    "auth/weak-password":
      "Password must be at least 6 characters.",

    "auth/invalid-credential":
      "Incorrect email or password.",

    "auth/user-disabled":
      "This account has been disabled.",

    "auth/popup-closed-by-user":
      "Google sign-in was cancelled.",

    "auth/popup-blocked":
      "Please allow popups for Google sign-in.",

    "auth/unauthorized-domain":
      "This website domain is not authorized in Firebase."
  };

  return errors[error.code] || error.message || "Something went wrong.";
}

// ========================================
// SWITCH LOGIN AND SIGNUP
// ========================================

function updateAuthMode() {
  isSignup = !isSignup;

  formTitle.textContent = isSignup
    ? "Create your account"
    : "Welcome back";

  formSubtitle.textContent = isSignup
    ? "Join PingChat and start connecting."
    : "Sign in to continue your conversations.";

  nameGroup.hidden = !isSignup;
  nameInput.required = isSignup;

  passwordInput.autocomplete = isSignup
    ? "new-password"
    : "current-password";

  switchText.textContent = isSignup
    ? "Already have an account?"
    : "Don't have an account?";

  switchButton.textContent = isSignup
    ? "Sign in"
    : "Create account";

  authButton.textContent = isSignup
    ? "Create Account"
    : "Sign In";

  showMessage("");
}

switchButton.addEventListener("click", (event) => {
  event.preventDefault();

  if (!loading) {
    updateAuthMode();
  }
});

// ========================================
// CREATE FIRESTORE USER PROFILE
// ========================================

async function createUserProfile(user, fullName = "") {
  const userRef = doc(db, "users", user.uid);

  const snapshot = await getDoc(userRef);

  if (snapshot.exists()) {
    return;
  }

  await setDoc(userRef, {
    uid: user.uid,
    fullName: fullName || user.displayName || "New User",
    username: "",
    email: user.email || "",
    photoURL: user.photoURL || "",
    bio: "",
    status: "Hey there! I'm using PingChat.",
    isOnline: false,
    createdAt: serverTimestamp(),
    lastSeen: serverTimestamp()
  });
}

// ========================================
// EMAIL SIGNUP AND LOGIN
// ========================================

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (loading) return;

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const fullName = nameInput.value.trim();

  if (isSignup && !fullName) {
    showMessage("Please enter your full name.");
    return;
  }

  setLoading(true);
  authActionInProgress = true;
  showMessage("");

  try {
    if (isSignup) {

      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await updateProfile(result.user, {
        displayName: fullName
      });

      await createUserProfile(result.user, fullName);

    } else {

      const result = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );

      await createUserProfile(result.user);

    }

    showMessage("Authentication successful!", "success");

    window.location.replace("dashboard.html");

  } catch (error) {

    console.error("PingChat authentication error:", error);

    showMessage(getErrorMessage(error));

    authActionInProgress = false;
    setLoading(false);
  }
});

// ========================================
// GOOGLE SIGN IN
// ========================================

googleButton.addEventListener("click", async () => {
  if (loading) return;

  setLoading(true);
  authActionInProgress = true;
  showMessage("");

  try {
    const result = await signInWithPopup(
      auth,
      googleProvider
    );

    await createUserProfile(result.user);

    showMessage("Google login successful!", "success");

    window.location.replace("dashboard.html");

  } catch (error) {

    console.error("PingChat Google authentication error:", error);

    showMessage(getErrorMessage(error));

    authActionInProgress = false;
    setLoading(false);
  }
});

// ========================================
// CHECK EXISTING AUTHENTICATION
// ========================================

onAuthStateChanged(auth, (user) => {
  if (user && !authActionInProgress) {
    window.location.replace("dashboard.html");
  }
});

console.log("PingChat authentication initialized.");
