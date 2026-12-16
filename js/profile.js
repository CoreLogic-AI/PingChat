
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// 1. CLOUDINARY CONFIGURATION
// ========================================

const CLOUDINARY_CLOUD_NAME = "oosqb3zj";
const CLOUDINARY_UPLOAD_PRESET = "pingchat_profiles";

// ========================================
// 2. HTML ELEMENTS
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

// ========================================
// 3. VARIABLES
// ========================================

let currentUser = null;
let selectedImage = null;
let uploadedPhotoURL = "";
let isSaving = false;

const DEFAULT_AVATAR =
  "https://ui-avatars.com/api/?name=PingChat&background=e5f5ef&color=075e54&size=200";

// ========================================
// 4. STATUS MESSAGE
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
// 5. BUTTON LOADING
// ========================================

function setLoading(loading) {
  if (!saveProfileBtn) return;

  saveProfileBtn.disabled = loading;

  saveProfileBtn.innerHTML = loading
    ? '<i class="fa-solid fa-spinner fa-spin"></i> Saving profile...'
    : '<span>Save and Continue</span><i class="fa-solid fa-arrow-right"></i>';
}

// ========================================
// 6. IMAGE PREVIEW
// ========================================

profileImage.addEventListener("change", () => {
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
    profilePreview.src = event.target.result;
  };

  reader.onerror = () => {
    showMessage("Could not preview this image. Please try another.");
    selectedImage = null;
    profileImage.value = "";
  };

  reader.readAsDataURL(file);
});

// ========================================
// 7. REMOVE SELECTED PHOTO
// ========================================

removePhotoBtn.addEventListener("click", () => {
  selectedImage = null;
  uploadedPhotoURL = "";

  profileImage.value = "";
  profilePreview.src = DEFAULT_AVATAR;

  hideMessage();
});

// ========================================
// 8. BIO CHARACTER COUNTER
// ========================================

profileBio.addEventListener("input", () => {
  bioCount.textContent =
    `${profileBio.value.length}/139`;
});

// ========================================
// 9. LOAD EXISTING PROFILE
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

      profilePreview.src =
        uploadedPhotoURL || DEFAULT_AVATAR;

    } else {
      profileName.value = user.displayName || "";

      profileBio.value = "";

      uploadedPhotoURL = user.photoURL || "";

      profilePreview.src =
        uploadedPhotoURL || DEFAULT_AVATAR;
    }

    bioCount.textContent =
      `${profileBio.value.length}/139`;

  } catch (error) {
    console.error("Profile loading error:", error);

    showMessage(
      "Could not load your profile. Check your internet connection and try again."
    );
  }
}

// ========================================
// 10. UPLOAD IMAGE TO CLOUDINARY
// ========================================

async function uploadProfileImage(file) {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  console.log("Starting Cloudinary upload...");
  console.log("Cloud name:", CLOUDINARY_CLOUD_NAME);
  console.log("Upload preset:", CLOUDINARY_UPLOAD_PRESET);
  console.log("Image size:", file.size);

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

    console.log("Cloudinary response:", result);

    if (!response.ok) {
      throw new Error(
        result.error?.message ||
        `Cloudinary upload failed: ${response.status}`
      );
    }

    if (!result.secure_url) {
      throw new Error(
        "Cloudinary did not return an image URL."
      );
    }

    console.log("Image uploaded successfully!");

    return result.secure_url;

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "Cloudinary upload timed out. Please try again."
      );
    }

    console.error("Cloudinary upload failed:", error);

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}

// ========================================
// 11. SAVE PROFILE
// ========================================

profileForm.addEventListener("submit", async (event) => {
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

    // Save profile in Firestore.
    showMessage("Saving your profile...", "success");

    const userRef = doc(db, "users", currentUser.uid);

    await setDoc(
      userRef,
      {
        uid: currentUser.uid,
        fullName: fullName,
        email: currentUser.email || "",
        photoURL: photoURL || "",
        bio: bio,
        isOnline: true,
        profileCompleted: true,
        lastSeen: serverTimestamp()
      },
      { merge: true }
    );

    console.log("PingChat profile saved successfully.");

    showMessage(
      "Profile saved successfully! Opening PingChat...",
      "success"
    );

    // Redirect after Firestore confirms saving.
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
// 12. AUTHENTICATION CHECK
// ========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }

  currentUser = user;

  await loadProfile(user);
});

console.log("PingChat profile setup initialized.");
