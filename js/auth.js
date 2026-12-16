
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
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// 1. HTML ELEMENTS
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
// 2. VARIABLES
// ========================================

let isSignup = false;
let isProcessing = false;
let isRedirecting = false;

// Google account selection
googleProvider.setCustomParameters({
  prompt: "select_account"
});

// ========================================
// 3. STATUS MESSAGE
// ========================================

function showStatus(message, type = "error") {
  if (!statusMessage) {
    alert(message);
    return;
  }

  statusMessage.textContent = message;
  statusMessage.className = `status-message ${type}`;
  statusMessage.style.display = "block";
}

function hideStatus() {
  if (!statusMessage) return;

  statusMessage.textContent = "";
  statusMessage.style.display = "none";
}

// ========================================
// 4. BUTTON LOADING
// ========================================

function setLoading(loading, message = "Please wait...") {
  if (authButton) {
    authButton.disabled = loading;

    if (loading) {
      authButton.dataset.originalText = authButton.textContent;
      authButton.textContent = message;
    } else {
      authButton.textContent =
        authButton.dataset.originalText || "Log In";
    }
  }

  if (googleButton) {
    googleButton.disabled = loading;
  }

  if (switchButton) {
    switchButton.disabled = loading;
  }
}

// ========================================
// 5. SAVE USER PROFILE
// ========================================

async function saveUserProfile(user, fullName = "") {
  if (!user) return;

  const userRef = doc(db, "users", user.uid);

  const profile = {
    uid: user.uid,
    fullName:
      fullName ||
      user.displayName ||
      "PingChat User",

    email: user.email || "",
    photoURL: user.photoURL || "",
    isOnline: true,
    lastSeen: serverTimestamp()
  };

  await setDoc(
    userRef,
    {
      ...profile,
      createdAt: serverTimestamp()
    },
    { merge: true }
  );
}

// ========================================
// 6. BACKGROUND PROFILE SAVE
// ========================================

function saveProfileWithoutBlocking(user, fullName = "") {
  saveUserProfile(user, fullName)
    .then(() => {
      console.log("PingChat profile saved successfully.");
    })
    .catch((error) => {
      console.error(
        "Profile save failed. Authentication is still successful:",
        error
      );
    });
}

// ========================================
// 7. REDIRECT
// ========================================

function goToDashboard() {
  if (isRedirecting) return;

  isRedirecting = true;

  console.log("Authentication successful. Opening dashboard...");

  window.location.replace("dashboard.html");
}

// ========================================
// 8. LOGIN / SIGNUP SWITCH
// ========================================

if (switchButton) {
  switchButton.addEventListener("click", () => {
    if (isProcessing || isRedirecting) return;

    isSignup = !isSignup;
    hideStatus();

    if (isSignup) {
      if (formTitle) {
        formTitle.textContent = "Create your account";
      }

      if (formSubtitle) {
        formSubtitle.textContent =
          "Join PingChat and stay connected.";
      }

      if (nameGroup) {
        nameGroup.style.display = "block";
      }

      if (nameInput) {
        nameInput.required = true;
      }

      if (authButton) {
        authButton.textContent = "Create Account";
      }

      if (switchText) {
        switchText.textContent = "Already have an account?";
      }

      switchButton.textContent = "Log in";

    } else {
      if (formTitle) {
        formTitle.textContent = "Welcome back!";
      }

      if (formSubtitle) {
        formSubtitle.textContent =
          "Enter your details to continue to PingChat.";
      }

      if (nameGroup) {
        nameGroup.style.display = "none";
      }

      if (nameInput) {
        nameInput.required = false;
      }

      if (authButton) {
        authButton.textContent = "Log In";
      }

      if (switchText) {
        switchText.textContent = "Don't have an account?";
      }

      switchButton.textContent = "Sign up";
    }
  });
}

// ========================================
// 9. EMAIL LOGIN AND SIGNUP
// ========================================

if (authForm) {
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isProcessing || isRedirecting) return;

    const email = emailInput?.value.trim();
    const password = passwordInput?.value;
    const fullName = nameInput?.value.trim();

    if (!email || !password) {
      showStatus("Please enter your email and password.");
      return;
    }

    if (isSignup && !fullName) {
      showStatus("Please enter your name.");
      return;
    }

    if (isSignup && password.length < 6) {
      showStatus("Password must be at least 6 characters.");
      return;
    }

    isProcessing = true;
    hideStatus();

    setLoading(
      true,
      isSignup ? "Creating account..." : "Logging in..."
    );

    try {
      let user;

      if (isSignup) {
        const result = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

        user = result.user;

        await updateProfile(user, {
          displayName: fullName
        });

      } else {
        const result = await signInWithEmailAndPassword(
          auth,
          email,
          password
        );

        user = result.user;
      }

      // Do not wait for Firestore to redirect.
      saveProfileWithoutBlocking(user, fullName);

      goToDashboard();

    } catch (error) {
      console.error("Email authentication error:", error);

      const messages = {
        "auth/email-already-in-use": "This email is already registered.",
        "auth/invalid-email": "Please enter a valid email address.",
        "auth/invalid-credential": "Incorrect email or password.",
        "auth/user-not-found": "No account was found with this email.",
        "auth/wrong-password": "Incorrect password.",
        "auth/weak-password": "Please use a stronger password.",
        "auth/network-request-failed": "Network error. Check your internet connection."
      };

      showStatus(
        messages[error.code] || error.message
      );

    } finally {
      isProcessing = false;

      if (!isRedirecting) {
        setLoading(false);
      }
    }
  });
}

// ========================================
// 10. GOOGLE SIGN-IN
// ========================================

if (googleButton) {
  googleButton.addEventListener("click", async (event) => {
    event.preventDefault();

    if (isProcessing || isRedirecting) return;

    isProcessing = true;
    hideStatus();

    setLoading(true);

    if (googleButton) {
      googleButton.textContent = "Connecting to Google...";
    }

    try {
      const result = await signInWithPopup(
        auth,
        googleProvider
      );

      const user = result.user;

      if (!user) {
        throw new Error("Google did not return an authenticated user.");
      }

      console.log("Google authentication successful:", user.uid);

      // Profile saving must never block the login redirect.
      saveProfileWithoutBlocking(user);

      goToDashboard();

    } catch (error) {
      console.error("Google sign-in error:", error);

      const messages = {
        "auth/popup-closed-by-user": "Google sign-in was cancelled.",
        "auth/popup-blocked": "Your browser blocked the Google popup.",
        "auth/unauthorized-domain": "This website domain is not authorized in Firebase.",
        "auth/network-request-failed": "Network error. Check your internet connection."
      };

      showStatus(
        messages[error.code] || error.message
      );

    } finally {
      isProcessing = false;

      if (!isRedirecting) {
        setLoading(false);

        if (googleButton) {
          googleButton.textContent = "Continue with Google";
        }
      }
    }
  });
}

// ========================================
// 11. RESTORE AUTHENTICATED SESSION
// ========================================

onAuthStateChanged(auth, (user) => {
  if (user) {
    console.log("Existing Firebase session detected:", user.uid);

    // Attempt profile creation, but never wait for Firestore.
    saveProfileWithoutBlocking(user);

    goToDashboard();
  }
});

console.log("PingChat authentication initialized.");
