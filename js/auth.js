
import { auth, googleProvider, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// 1. HTML ELEMENTS
// ========================================

const authForm = document.getElementById("authForm");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const nameInput = document.getElementById("name");

const nameGroup = document.getElementById("nameGroup");

const authButton = document.getElementById("authButton");
const googleButton = document.getElementById("googleButton");

const switchButton = document.getElementById("switchButton");
const switchText = document.getElementById("switchText");

const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");

const statusMessage = document.getElementById("statusMessage");

// ========================================
// 2. VARIABLES
// ========================================

let isSignup = false;
let isProcessing = false;
let isRedirecting = false;

// Avoid creating the same profile multiple times
const profilePromises = new Map();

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

function setLoading(loading, text = "Please wait...") {
  if (!authButton) return;

  authButton.disabled = loading;

  if (loading) {
    authButton.dataset.originalText = authButton.textContent;
    authButton.textContent = text;
  } else {
    authButton.textContent =
      authButton.dataset.originalText || "Continue";
  }

  if (googleButton) {
    googleButton.disabled = loading;
  }

  if (switchButton) {
    switchButton.disabled = loading;
  }
}

// ========================================
// 5. CREATE / UPDATE FIRESTORE PROFILE
// ========================================

async function createUserProfile(user, extraData = {}) {
  if (!user) {
    throw new Error("No authenticated user found.");
  }

  const uid = user.uid;

  if (profilePromises.has(uid)) {
    return profilePromises.get(uid);
  }

  const profilePromise = (async () => {
    const userRef = doc(db, "users", uid);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
      await setDoc(userRef, {
        uid: uid,
        fullName:
          extraData.fullName ||
          user.displayName ||
          "PingChat User",

        username: "",
        email: user.email || "",
        photoURL: user.photoURL || "",
        bio: "",
        status: "Hey there! I am using PingChat.",
        isOnline: true,
        createdAt: serverTimestamp(),
        lastSeen: serverTimestamp()
      });
    } else {
      await setDoc(
        userRef,
        {
          fullName:
            user.displayName ||
            extraData.fullName ||
            userSnapshot.data().fullName ||
            "PingChat User",

          email: user.email || "",
          photoURL: user.photoURL || "",
          isOnline: true,
          lastSeen: serverTimestamp()
        },
        { merge: true }
      );
    }
  })();

  profilePromises.set(uid, profilePromise);

  try {
    await profilePromise;
  } catch (error) {
    profilePromises.delete(uid);
    throw error;
  }
}

// ========================================
// 6. REDIRECT TO DASHBOARD
// ========================================

function goToDashboard() {
  if (isRedirecting) return;

  isRedirecting = true;

  window.location.replace("dashboard.html");
}

// ========================================
// 7. SWITCH LOGIN / SIGNUP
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
        formTitle.textContent = "Welcome back";
      }

      if (formSubtitle) {
        formSubtitle.textContent =
          "Log in to continue to PingChat.";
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
// 8. EMAIL LOGIN / SIGNUP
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
      showStatus("Password must contain at least 6 characters.");
      return;
    }

    isProcessing = true;
    hideStatus();
    setLoading(true, isSignup ? "Creating account..." : "Logging in...");

    try {
      let userCredential;

      if (isSignup) {
        userCredential = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

        const user = userCredential.user;

        await updateProfile(user, {
          displayName: fullName
        });

        await createUserProfile(user, { fullName });

      } else {
        userCredential = await signInWithEmailAndPassword(
          auth,
          email,
          password
        );

        await createUserProfile(userCredential.user);
      }

      goToDashboard();

    } catch (error) {
      console.error("Email authentication error:", error);

      let message = "Something went wrong. Please try again.";

      if (error.code === "auth/email-already-in-use") {
        message = "This email is already registered.";
      } else if (error.code === "auth/invalid-email") {
        message = "Please enter a valid email address.";
      } else if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found"
      ) {
        message = "Incorrect email or password.";
      } else if (error.code === "auth/weak-password") {
        message = "Please use a stronger password.";
      } else if (error.code === "auth/network-request-failed") {
        message = "Network error. Please check your internet connection.";
      } else {
        message = error.message;
      }

      showStatus(message);

    } finally {
      isProcessing = false;

      if (!isRedirecting) {
        setLoading(false);
      }
    }
  });
}

// ========================================
// 9. GOOGLE SIGN-IN
// ========================================

if (googleButton) {
  googleButton.addEventListener("click", async () => {
    if (isProcessing || isRedirecting) return;

    isProcessing = true;
    hideStatus();

    if (authButton) {
      authButton.disabled = true;
    }

    googleButton.disabled = true;
    googleButton.textContent = "Connecting to Google...";

    try {
      const result = await signInWithPopup(auth, googleProvider);

      const user = result.user;

      if (!user) {
        throw new Error("Google sign-in did not return a user.");
      }

      // Ensure the Firestore profile exists before redirecting.
      await createUserProfile(user);

      // Redirect immediately after successful authentication.
      goToDashboard();

    } catch (error) {
      console.error("Google sign-in error:", error);

      let message = "Google sign-in failed. Please try again.";

      if (error.code === "auth/popup-closed-by-user") {
        message = "Google sign-in was cancelled.";
      } else if (error.code === "auth/popup-blocked") {
        message = "Your browser blocked the Google sign-in popup.";
      } else if (error.code === "auth/account-exists-with-different-credential") {
        message = "An account already exists with another sign-in method.";
      } else {
        message = error.message;
      }

      showStatus(message);

    } finally {
      isProcessing = false;

      if (!isRedirecting) {
        googleButton.disabled = false;
        googleButton.textContent = "Continue with Google";

        if (authButton) {
          authButton.disabled = false;
        }
      }
    }
  });
}

// ========================================
// 10. AUTOMATIC AUTHENTICATION CHECK
// ========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    return;
  }

  // If a login/signup operation is already handling this user,
  // let that operation finish creating the profile and redirect.
  if (isProcessing || isRedirecting) {
    return;
  }

  try {
    isProcessing = true;

    await createUserProfile(user);

    goToDashboard();

  } catch (error) {
    console.error("Authentication session error:", error);

    showStatus(
      "Your account is signed in, but your profile could not be loaded. Please try again."
    );

    isProcessing = false;
  }
});

console.log("PingChat authentication initialized.");
