
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import {
  getStorage
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

import {
  getAnalytics,
  isSupported
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";

// =====================================
// FIREBASE CONFIGURATION
// =====================================

const firebaseConfig = {
  apiKey: "AIzaSyCIeAKUQpxuD1C1fFhlzSUuXWxgRSAdNi0",
  authDomain: "pingchat-web.firebaseapp.com",
  projectId: "pingchat-web",
  storageBucket: "pingchat-web.firebasestorage.app",
  messagingSenderId: "686514825197",
  appId: "1:686514825197:web:dde32be83393cad9db69e4",
  measurementId: "G-7PVZ64M6R5"
};

// =====================================
// INITIALIZE FIREBASE
// =====================================

const app = initializeApp(firebaseConfig);

// Authentication
export const auth = getAuth(app);

// Google Authentication
export const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

// Firestore Database
export const db = getFirestore(app);

// Firebase Storage
export const storage = getStorage(app);

// Analytics (browser-supported environments only)
export let analytics = null;

isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch((error) => {
    console.warn("Firebase Analytics unavailable:", error);
  });

export default app;

console.log("PingChat Firebase initialized successfully.");
