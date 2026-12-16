
import { auth } from "./firebase.js";

// ==========================================
// PING AI CONFIGURATION
// ==========================================

const SUPABASE_URL =
  "https://epzttkuqqxdnziytboht.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_8R-rPvEDL72WydLpzC235Q_UyQ_IR8i";

const PING_AI_ENDPOINT =
  `${SUPABASE_URL}/functions/v1/ping-ai`;

// ==========================================
// CONVERSATION HISTORY
// ==========================================

let conversationHistory = [];

export function clearPingAIHistory() {
  conversationHistory = [];
}

// ==========================================
// SEND MESSAGE TO PING AI
// ==========================================

export async function sendToPingAI(message) {
  if (typeof message !== "string" || !message.trim()) {
    throw new Error("Please enter a message.");
  }

  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please sign in to use Ping AI.");
  }

  try {
    // Get Firebase authentication token.
    const idToken = await user.getIdToken();

    const response = await fetch(PING_AI_ENDPOINT, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": `Bearer ${idToken}`
      },

      body: JSON.stringify({
        message: message.trim(),
        history: conversationHistory
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Ping AI request failed."
      );
    }

    if (!result.success || !result.reply) {
      throw new Error("Ping AI returned an invalid response.");
    }

    // Save conversation history.
    conversationHistory.push({
      role: "user",
      content: message.trim()
    });

    conversationHistory.push({
      role: "assistant",
      content: result.reply
    });

    // Keep only the latest 20 messages.
    conversationHistory =
      conversationHistory.slice(-20);

    return result.reply;

  } catch (error) {
    console.error("Ping AI error:", error);
    throw error;
  }
}
