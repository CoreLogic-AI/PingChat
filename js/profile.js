
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// 1. CLOUDINARY CONFIGURATION
// ========================================

const CLOUDINARY_CLOUD_NAME = "oosqb3zj";
const CLOUDINARY_UPLOAD_PRESET = "pingchat_profiles";

// ========================================
// 2. PINGCODE CONFIGURATION
// ========================================

// Characters that are easy to distinguish.
// Every PingCode contains 8 random characters.
const PINGCODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// ========================================
// 3. HTML ELEMENTS
// ========================================

const $ = (id) => document.getElementById(id);

const profileForm = $("profileForm");
const profileImage = $("profileImage");
const profilePreview = $("profilePreview");

const profileName = $("profileName");
const profileBio = $("profileBio");

const bioCount = $("bioCount");
const saveProfileBtn = $("saveProfileBtn");
const removePhotoBtn = $("removePhoto");

const statusMessage = $("statusMessage");

// Optional PingCode elements.
// We can add these to profile.html later.
const pingCodeElement = $("pingCode");
const copyPingCodeBtn = $("copyPingCode");

// ========================================
// 4. VARIABLES
// ========================================

let currentUser = null;
let selectedImage = null;
let uploadedPhotoURL = "";
let currentPingCode = "";
let isSaving = false;

const DEFAULT_AVATAR =
  "https://ui-avatars.com/api/?name=PingChat&background=e5f5ef&color=075e54&size=200";

// ========================================
// 5. STATUS MESSAGE
// ========================================

function showMessage(message, type = "error") {
  if (!statusMessage) return;

  statusMessage.textContent = message;
  statusMessage.className = `status-message ${type}`;
  statusMessage.style.display = "block";
}

function hideMessage() {
  if (!statusMessage) return;

  statusMessage.textContent = "";
  statusMessage.className = "status-message";
  statusMessage.style.display = "none";
}

// ========================================
// 6. BUTTON LOADING
// ========================================

function setLoading(loading) {
  if (!saveProfileBtn) return;

  saveProfileBtn.disabled = loading;

  saveProfileBtn.innerHTML = loading
    ? '<i class="fa-solid fa-spinner fa-spin"></i> Saving profile...'
    : '<span>Save and Continue</span><i class="fa-solid fa-arrow-right"></i>';
}

// ========================================
// 7. PINGCODE GENERATION
// ========================================

function generatePingCode() {
  const randomValues = new Uint32Array(8);
  crypto.getRandomValues(randomValues);

  let code = "";

  for (const value of randomValues) {
    code += PINGCODE_CHARACTERS[
      value % PINGCODE_CHARACTERS.length
    ];
  }

  return `PING-${code}`;
}

// ========================================
// 8. DISPLAY PINGCODE
// ========================================

function displayPingCode(code) {
  currentPingCode = code;

  if (pingCodeElement) {
    pingCodeElement.textContent = code;
  }
}

// ========================================
// 9. COPY PINGCODE
// ========================================

copyPingCodeBtn?.addEventListener("click", async () => {
  if (!currentPingCode) return;

  try {
    await navigator.clipboard.writeText(currentPingCode);

    showMessage("PingCode copied successfully!", "success");

  } catch (error) {
    console.error("PingCode copy error:", error);

    showMessage("Could not copy your PingCode.");
  }
});

// ========================================
// 10. IMAGE PREVIEW
// ========================================

profileImage?.addEventListener("change", () => {
  const file = profileImage.files?.[0];

  if (!file) return;

  hideMessage();

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    showMessage("Please select a JPG, PNG or WEBP image.");
    profileImage.value = "";
    selectedImage = null;
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showMessage("Your image must be smaller than 2 MB.");
    profileImage.value = "";
    selectedImage = null;
    return;
  }

  selectedImage = file;

  const reader = new FileReader();

  reader.onload = (event) => {
    if (profilePreview) {
      profilePreview.src = event.target.result;
    }
  };

  reader.onerror = () => {
    showMessage("Could not preview this image. Please try another.");
    selectedImage = null;
    profileImage.value = "";
  };

  reader.readAsDataURL(file);
});

// ========================================
// 11. REMOVE SELECTED PHOTO
// ========================================

removePhotoBtn?.addEventListener("click", () => {
  selectedImage = null;
  uploadedPhotoURL = "";

  if (profileImage) profileImage.value = "";

  if (profilePreview) {
    profilePreview.src = DEFAULT_AVATAR;
  }

  hideMessage();
});

// ========================================
// 12. BIO CHARACTER COUNTER
// ========================================

profileBio?.addEventListener("input", () => {
  if (bioCount) {
    bioCount.textContent =
      `${profileBio.value.length}/139`;
  }
});

// ========================================
// 13. LOAD EXISTING PROFILE
// ========================================

async function loadProfile(user) {
  try {
    const userRef = doc(db, "users", user.uid);
    const snapshot = await getDoc(userRef);

    if (snapshot.exists()) {
      const data = snapshot.data();

      profileName.value =
        data.fullName || user.displayName || "";

      profileBio.value =
        data.bio || "";

      uploadedPhotoURL =
        data.photoURL || user.photoURL || "";

      currentPingCode = data.pingCode || "";

      displayPingCode(currentPingCode);

      profilePreview.src =
        uploadedPhotoURL || DEFAULT_AVATAR;

    } else {
      profileName.value = user.displayName || "";

      profileBio.value = "";

      uploadedPhotoURL = user.photoURL || "";

      profilePreview.src =
        uploadedPhotoURL || DEFAULT_AVATAR;
    }

    if (bioCount) {
      bioCount.textContent =
        `${profileBio.value.length}/139`;
    }

  } catch (error) {
    console.error("Profile loading error:", error);

    showMessage(
      "Could not load your profile. Check your internet connection and try again."
    );
  }
}

// ========================================
// 14. UPLOAD IMAGE TO CLOUDINARY
// ========================================

async function uploadProfileImage(file) {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 30000);

  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      {
        method: "POST",
        body: formData,
        signal: controller.signal
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error?.message ||
        `Cloudinary upload failed: ${response.status}`
      );
    }

    if (!result.secure_url) {
      throw new Error("Cloudinary did not return an image URL.");
    }

    return result.secure_url;

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "Cloudinary upload timed out. Please try again."
      );
    }

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}

// ========================================
// 15. SAVE PROFILE AND RESERVE PINGCODE
// ========================================

async function saveProfileWithPingCode(profileData) {
  const userRef = doc(db, "users", currentUser.uid);

  // Try multiple random codes if a collision occurs.
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidateCode = generatePingCode();

    const result = await runTransaction(
      db,
      async (transaction) => {

        // Read the user's existing profile.
        const userSnapshot = await transaction.get(userRef);

        const existingData = userSnapshot.exists()
          ? userSnapshot.data()
          : {};

        // Keep the existing code permanently.
        const pingCode = existingData.pingCode || candidateCode;

        const codeRef = doc(db, "pingCodes", pingCode);
        const codeSnapshot = await transaction.get(codeRef);

        // Another user already owns this code.
        if (
          codeSnapshot.exists() &&
          codeSnapshot.data().uid !== currentUser.uid
        ) {
          if (existingData.pingCode) {
            throw new Error(
              "Your existing PingCode is already registered to another account. Please contact support."
            );
          }

          return null;
        }

        // Reserve the PingCode for this account.
        if (!codeSnapshot.exists()) {
          transaction.set(codeRef, {
            uid: currentUser.uid,
            createdAt: serverTimestamp()
          });
        }

        // Save profile and PingCode together.
        transaction.set(
          userRef,
          {
            ...profileData,
            uid: currentUser.uid,
            pingCode: pingCode,
            pingCodeCreatedAt:
              existingData.pingCodeCreatedAt || serverTimestamp()
          },
          { merge: true }
        );

        return pingCode;
      }
    );

    if (result) {
      return result;
    }
  }

  throw new Error(
    "Could not generate a unique PingCode. Please try again."
  );
}

// ========================================
// 16. SAVE PROFILE FORM
// ========================================

profileForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSaving) return;

  if (!currentUser) {
    showMessage("Please log in before creating your profile.");
    return;
  }

  const fullName = profileName.value.trim();
  const bio = profileBio.value.trim();

  if (!fullName) {
    showMessage("Please enter your profile name.");
    profileName.focus();
    return;
  }

  if (fullName.length > 40) {
    showMessage("Your name cannot exceed 40 characters.");
    return;
  }

  if (bio.length > 139) {
    showMessage("Your bio cannot exceed 139 characters.");
    return;
  }

  isSaving = true;
  hideMessage();
  setLoading(true);

  try {
    let photoURL = uploadedPhotoURL;

    // Upload new image if selected.
    if (selectedImage) {
      showMessage(
        "Uploading your profile picture...",
        "success"
      );

      photoURL = await uploadProfileImage(selectedImage);
    }

    showMessage(
      "Creating your PingCode and saving your profile...",
      "success"
    );

    const profileData = {
      fullName,
      email: currentUser.email || "",
      photoURL: photoURL || "",
      bio,
      isOnline: true,
      profileCompleted: true,
      lastSeen: serverTimestamp()
    };

    // Save profile and reserve unique PingCode.
    const pingCode = await saveProfileWithPingCode(profileData);

    displayPingCode(pingCode);

    console.log("Profile saved successfully.");
    console.log("Your PingCode:", pingCode);

    showMessage(
      `Profile saved! Your PingCode is ${pingCode}. Opening PingChat...`,
      "success"
    );

    window.location.replace("dashboard.html");

  } catch (error) {
    console.error("Profile saving error:", error);

    showMessage(
      error.message ||
      "Could not save your profile. Please try again."
    );

  } finally {
    isSaving = false;

    if (!window.location.pathname.endsWith("dashboard.html")) {
      setLoading(false);
    }
  }
});

// ========================================
// 17. AUTHENTICATION CHECK
// ========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }

  currentUser = user;

  await loadProfile(user);
});

console.log("PingChat profile and PingCode system initialized.");
