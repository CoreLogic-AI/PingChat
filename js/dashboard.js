
import { auth, db } from "./firebase.js";
import { sendToPingAI } from "./ping-ai.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  onSnapshot,
  addDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ==========================================
// ELEMENTS
// ==========================================

const $ = (id) => document.getElementById(id);

const sidebar = $("sidebar");
const listContainer = $("listContainer");
const emptyList = $("emptyList");
const searchInput = $("searchInput");

const myAvatar = $("myAvatar");
const myName = $("myName");

const menuBtn = $("menuBtn");
const menuDropdown = $("menuDropdown");

const logoutBtn = $("logoutBtn");
const profileBtn = $("profileBtn");
const profileQuickBtn = $("profileQuickBtn");
const settingsBtn = $("settingsBtn");

const newChatBtn = $("newChatBtn");
const welcomeNewChatBtn = $("welcomeNewChatBtn");

const welcomeScreen = $("welcomeScreen");
const chatView = $("chatView");

const filterButtons = document.querySelectorAll(".filter-chip");

// ==========================================
// STATE
// ==========================================

let currentUser = null;
let currentUserProfile = {};

let allChats = [];
let activeFilter = "all";
let activeChatId = null;

let unsubscribeChats = null;
let unsubscribeMessages = null;

let messageSending = false;

let pingAIMessages = [];
let aiMessageSending = false;

// ==========================================
// HELPERS
// ==========================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function getInitials(name = "User") {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] || "")
    .join("")
    .toUpperCase();
}

function formatTime(timestamp) {
  if (!timestamp) return "";

  const date = timestamp.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();

  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  return date.toLocaleDateString([], {
    day: "2-digit",
    month: "short"
  });
}

function showStatus(message) {
  alert(message);
}

function showChatView() {
  if (!chatView) {
    console.error(
      'PingChat error: An element with id="chatView" was not found. Check dashboard.html.'
    );

    showStatus(
      "The chat area could not be found. Please check dashboard.html for the chatView element."
    );

    return false;
  }

  if (welcomeScreen) {
    welcomeScreen.hidden = true;
  }

  chatView.hidden = false;

  if (window.innerWidth <= 760) {
    document.querySelector(".app-container")
      ?.classList.add("chat-open");
  }

  return true;
}

// ==========================================
// PROFILE
// ==========================================

async function loadMyProfile() {
  if (!currentUser) return;

  try {
    const profileRef = doc(db, "users", currentUser.uid);
    const profileSnap = await getDoc(profileRef);

    if (profileSnap.exists()) {
      currentUserProfile = profileSnap.data();
    } else {
      currentUserProfile = {
        fullName: currentUser.displayName || "PingChat User",
        photoURL: currentUser.photoURL || ""
      };
    }

    const name =
      currentUserProfile.fullName ||
      currentUser.displayName ||
      "PingChat User";

    if (myName) {
      myName.textContent = name;
    }

    if (myAvatar) {
      if (currentUserProfile.photoURL) {
        myAvatar.src = currentUserProfile.photoURL;
        myAvatar.style.display = "block";

        const fallback = myAvatar.parentElement?.querySelector(
          ".avatar-fallback"
        );

        if (fallback) {
          fallback.style.display = "none";
        }
      } else {
        myAvatar.style.display = "none";
      }
    }

  } catch (error) {
    console.error("Profile loading error:", error);
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }

  currentUser = user;

  await loadMyProfile();

  startChatListener();
});

// ==========================================
// REAL-TIME CHAT LIST
// ==========================================

function startChatListener() {
  if (!currentUser) return;

  if (unsubscribeChats) {
    unsubscribeChats();
  }

  const chatsQuery = query(
    collection(db, "chats"),
    where("participants", "array-contains", currentUser.uid)
  );

  unsubscribeChats = onSnapshot(
    chatsQuery,
    async (snapshot) => {
      allChats = [];

      for (const chatDocument of snapshot.docs) {
        const data = chatDocument.data();

        const otherUserId = data.participants?.find(
          uid => uid !== currentUser.uid
        );

        let otherUser = {};

        if (data.type !== "group" && otherUserId) {
          try {
            const userSnap = await getDoc(
              doc(db, "users", otherUserId)
            );

            if (userSnap.exists()) {
              otherUser = userSnap.data();
            }
          } catch (error) {
            console.error("Could not load chat user:", error);
          }
        }

        allChats.push({
          id: chatDocument.id,
          ...data,
          otherUser,
          otherUserId
        });
      }

      allChats.sort((a, b) => {
        const timeA = a.updatedAt?.toMillis?.() || 0;
        const timeB = b.updatedAt?.toMillis?.() || 0;

        return timeB - timeA;
      });

      renderChatList();
    },
    (error) => {
      console.error("Chat listener error:", error);
      showStatus("Could not load chats. Check your Firestore rules.");
    }
  );
}

// ==========================================
// RENDER CHAT LIST
// ==========================================

function renderChatList() {
  if (!listContainer) {
    console.error('Element with id="listContainer" was not found.');
    return;
  }

  listContainer.innerHTML = "";

  // ======================================
  // PING AI CHAT ITEM
  // ======================================

  const aiChat = document.createElement("div");

  aiChat.className = "chat-item ai-chat-item";
  aiChat.id = "pingAIChat";
  aiChat.setAttribute("role", "button");
  aiChat.setAttribute("tabindex", "0");

  aiChat.innerHTML = `
    <div class="chat-avatar ai-avatar">
      <i class="fa-solid fa-wand-magic-sparkles"></i>
      <span class="online-indicator"></span>
    </div>

    <div class="chat-details">
      <div class="chat-top-row">
        <h3>Ping AI</h3>
        <span class="chat-time">AI Assistant</span>
      </div>

      <div class="chat-bottom-row">
        <p>Your intelligent assistant</p>
        <span class="ai-badge">AI</span>
      </div>
    </div>
  `;

  if (activeChatId === "ping-ai") {
    aiChat.classList.add("active");
  }

  // The click is handled by one delegated listener below.
  listContainer.appendChild(aiChat);

  // ======================================
  // NORMAL CHAT FILTERING
  // ======================================

  const searchTerm =
    searchInput?.value.trim().toLowerCase() || "";

  const filteredChats = allChats.filter(chat => {
    const name = chat.type === "group"
      ? chat.groupName || "Group"
      : chat.otherUser?.fullName ||
        chat.otherUser?.email ||
        "Unknown user";

    const matchesSearch = name.toLowerCase().includes(searchTerm);

    if (!matchesSearch) return false;

    if (activeFilter === "unread") {
      return (chat.unreadCount?.[currentUser.uid] || 0) > 0;
    }

    if (activeFilter === "favorites") {
      return chat.favorite === true ||
        chat.favorites?.includes(currentUser.uid);
    }

    if (activeFilter === "groups") {
      return chat.type === "group";
    }

    return true;
  });

  if (emptyList) {
    emptyList.style.display = filteredChats.length === 0
      ? "flex"
      : "none";
  }

  filteredChats.forEach(chat => {
    const isGroup = chat.type === "group";

    const name = isGroup
      ? chat.groupName || "Group"
      : chat.otherUser?.fullName ||
        chat.otherUser?.email ||
        "Unknown user";

    const photo = isGroup
      ? chat.groupPhoto || ""
      : chat.otherUser?.photoURL || "";

    const lastMessage =
      chat.lastMessage?.text || "Start a conversation";

    const time = formatTime(chat.updatedAt);

    const unread = chat.unreadCount?.[currentUser.uid] || 0;

    const item = document.createElement("div");

    item.className = "chat-item";
    item.dataset.chatId = chat.id;

    if (activeChatId === chat.id) {
      item.classList.add("active");
    }

    const avatarContent = photo
      ? `<img src="${escapeHTML(photo)}" alt="">`
      : `<span>${escapeHTML(getInitials(name))}</span>`;

    item.innerHTML = `
      <div class="chat-avatar">
        ${avatarContent}
      </div>

      <div class="chat-details">
        <div class="chat-top-row">
          <h3>${escapeHTML(name)}</h3>
          <span class="chat-time">${escapeHTML(time)}</span>
        </div>

        <div class="chat-bottom-row">
          <p>${escapeHTML(lastMessage)}</p>

          ${unread > 0
            ? `<span class="unread-count">${unread}</span>`
            : ""}
        </div>
      </div>
    `;

    item.addEventListener("click", () => {
      openChat(chat);
    });

    listContainer.appendChild(item);
  });

  const chatCount = $("chatCount");

  if (chatCount) {
    chatCount.textContent = filteredChats.length
      ? `${filteredChats.length} chats`
      : "";
  }
}

// ==========================================
// PING AI CLICK - EVENT DELEGATION
// ==========================================

if (listContainer) {
  listContainer.addEventListener("click", (event) => {
    const aiItem = event.target.closest("#pingAIChat");

    if (aiItem && listContainer.contains(aiItem)) {
      event.preventDefault();
      event.stopPropagation();

      console.log("Ping AI clicked!");

      openAIChat();
    }
  });

  listContainer.addEventListener("keydown", (event) => {
    const aiItem = event.target.closest("#pingAIChat");

    if (
      aiItem &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      openAIChat();
    }
  });
}

// ==========================================
// OPEN PRIVATE CHAT
// ==========================================

async function openChat(chat) {
  if (!chat || !chat.id) return;

  if (!showChatView()) return;

  activeChatId = chat.id;

  renderChatList();

  const isGroup = chat.type === "group";

  const name = isGroup
    ? chat.groupName || "Group"
    : chat.otherUser?.fullName ||
      chat.otherUser?.email ||
      "Unknown user";

  const photo = isGroup
    ? chat.groupPhoto || ""
    : chat.otherUser?.photoURL || "";

  const avatar = photo
    ? `<img src="${escapeHTML(photo)}" alt="">`
    : `<span>${escapeHTML(getInitials(name))}</span>`;

  chatView.innerHTML = `
    <header class="conversation-header">

      <button class="conversation-back" id="backToChats" type="button">
        <i class="fa-solid fa-arrow-left"></i>
      </button>

      <div class="conversation-avatar">
        ${avatar}
      </div>

      <div class="conversation-user">
        <h3>${escapeHTML(name)}</h3>
        <span>${isGroup ? "Group conversation" : "PingChat"}</span>
      </div>

    </header>

    <div class="messages-area" id="messagesArea">
      <div class="message-loading">Loading messages...</div>
    </div>

    <form class="message-composer" id="messageForm">

      <input
        type="text"
        id="messageInput"
        placeholder="Type a message"
        autocomplete="off"
        maxlength="4000"
      >

      <button type="submit" title="Send message">
        <i class="fa-solid fa-paper-plane"></i>
      </button>

    </form>
  `;

  $("backToChats")?.addEventListener("click", closeChat);

  $("messageForm")?.addEventListener("submit", sendMessage);

  listenToMessages(chat.id);

  try {
    await updateDoc(doc(db, "chats", chat.id), {
      [`unreadCount.${currentUser.uid}`]: 0
    });
  } catch (error) {
    console.error("Could not reset unread count:", error);
  }
}

// ==========================================
// CLOSE CHAT
// ==========================================

function closeChat() {
  activeChatId = null;

  if (unsubscribeMessages) {
    unsubscribeMessages();
    unsubscribeMessages = null;
  }

  if (chatView) {
    chatView.hidden = true;
  }

  if (welcomeScreen) {
    welcomeScreen.hidden = false;
  }

  document.querySelector(".app-container")
    ?.classList.remove("chat-open");

  renderChatList();
}

// ==========================================
// REAL-TIME MESSAGES
// ==========================================

function listenToMessages(chatId) {
  if (unsubscribeMessages) {
    unsubscribeMessages();
    unsubscribeMessages = null;
  }

  const messagesRef = collection(
    db,
    "chats",
    chatId,
    "messages"
  );

  const messagesQuery = query(messagesRef);

  unsubscribeMessages = onSnapshot(
    messagesQuery,
    (snapshot) => {
      // Ignore old listener results if the user changed chats.
      if (activeChatId !== chatId) return;

      const messages = snapshot.docs.map(messageDoc => ({
        id: messageDoc.id,
        ...messageDoc.data()
      }));

      messages.sort((a, b) => {
        const timeA = a.createdAt?.toMillis?.() || 0;
        const timeB = b.createdAt?.toMillis?.() || 0;

        return timeA - timeB;
      });

      renderMessages(messages);
    },
    (error) => {
      console.error("Message listener error:", error);

      if (activeChatId !== chatId) return;

      const area = $("messagesArea");

      if (area) {
        area.innerHTML = `
          <p class="message-error">
            Could not load messages. Check your Firestore rules.
          </p>
        `;
      }
    }
  );
}

// ==========================================
// RENDER NORMAL MESSAGES
// ==========================================

function renderMessages(messages) {
  const area = $("messagesArea");

  if (!area) return;

  if (messages.length === 0) {
    area.innerHTML = `
      <div class="no-messages">
        <i class="fa-regular fa-comments"></i>
        <h3>No messages yet</h3>
        <p>Send a message to start the conversation.</p>
      </div>
    `;

    return;
  }

  area.innerHTML = messages.map(message => {
    const isMine = message.senderId === currentUser.uid;

    return `
      <div class="message-row ${
        isMine ? "message-mine" : "message-theirs"
      }">

        <div class="message-bubble">

          <p>${escapeHTML(message.text || "")}</p>

          <span class="message-time">
            ${escapeHTML(formatTime(message.createdAt))}
            ${isMine
              ? '<i class="fa-solid fa-check-double"></i>'
              : ""}
          </span>

        </div>
      </div>
    `;
  }).join("");

  area.scrollTop = area.scrollHeight;
}

// ==========================================
// SEND NORMAL MESSAGE
// ==========================================

async function sendMessage(event) {
  event.preventDefault();

  if (messageSending || !activeChatId) return;

  const chatId = activeChatId;
  const input = $("messageInput");
  const text = input?.value.trim();

  if (!text) return;

  messageSending = true;

  if (input) {
    input.disabled = true;
  }

  try {
    const chatRef = doc(db, "chats", chatId);

    const chatSnap = await getDoc(chatRef);

    if (!chatSnap.exists()) {
      throw new Error("This conversation no longer exists.");
    }

    const chatData = chatSnap.data();

    await addDoc(
      collection(db, "chats", chatId, "messages"),
      {
        text,
        senderId: currentUser.uid,
        senderName:
          currentUserProfile.fullName ||
          currentUser.displayName ||
          "PingChat User",
        createdAt: serverTimestamp(),
        type: "text"
      }
    );

    const unreadCount = {
      ...(chatData.unreadCount || {})
    };

    chatData.participants.forEach(uid => {
      if (uid !== currentUser.uid) {
        unreadCount[uid] = (unreadCount[uid] || 0) + 1;
      }
    });

    await updateDoc(chatRef, {
      lastMessage: {
        text,
        senderId: currentUser.uid
      },
      updatedAt: serverTimestamp(),
      unreadCount
    });

    if (activeChatId === chatId) {
      const currentInput = $("messageInput");

      if (currentInput) {
        currentInput.value = "";
      }
    }

  } catch (error) {
    console.error("Send message error:", error);
    showStatus("Message could not be sent: " + error.message);
  } finally {
    messageSending = false;

    const currentInput = $("messageInput");

    if (currentInput && activeChatId === chatId) {
      currentInput.disabled = false;
      currentInput.focus();
    }
  }
}

// ==========================================
// CREATE NEW PRIVATE CHAT
// ==========================================

async function startNewChat() {
  if (!currentUser) return;

  const email = prompt(
    "Enter the email address of the person you want to chat with:"
  );

  if (!email) return;

  const cleanEmail = email.trim().toLowerCase();

  if (!cleanEmail || !cleanEmail.includes("@")) {
    showStatus("Please enter a valid email address.");
    return;
  }

  if (cleanEmail === currentUser.email?.toLowerCase()) {
    showStatus("You cannot start a chat with yourself.");
    return;
  }

  try {
    const usersQuery = query(
      collection(db, "users"),
      where("email", "==", cleanEmail)
    );

    const userResults = await getDocs(usersQuery);

    if (userResults.empty) {
      showStatus("No PingChat user found with that email address.");
      return;
    }

    const otherUserDoc = userResults.docs[0];
    const otherUser = otherUserDoc.data();
    const otherUserId = otherUserDoc.id;

    const participants = [
      currentUser.uid,
      otherUserId
    ].sort();

    const chatId = participants.join("_");

    const chatRef = doc(db, "chats", chatId);
    const existingChat = await getDoc(chatRef);

    if (!existingChat.exists()) {
      await setDoc(chatRef, {
        participants,
        type: "private",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessage: {
          text: "Start a conversation",
          senderId: ""
        },
        unreadCount: {
          [currentUser.uid]: 0,
          [otherUserId]: 0
        },
        favorites: []
      });
    }

    const chatSnap = await getDoc(chatRef);

    const chat = {
      id: chatId,
      ...chatSnap.data(),
      otherUser,
      otherUserId
    };

    await openChat(chat);

  } catch (error) {
    console.error("New chat error:", error);
    showStatus("Could not create chat: " + error.message);
  }
}

// ==========================================
// PING AI - RENDER MESSAGES
// ==========================================

function renderAIMessages() {
  const area = $("messagesArea");

  if (!area) return;

  if (pingAIMessages.length === 0) {
    area.innerHTML = `
      <div class="ai-welcome">

        <div class="ai-welcome-icon">
          <i class="fa-solid fa-wand-magic-sparkles"></i>
        </div>

        <h2>Hi! I'm Ping AI</h2>

        <p>
          Your personal AI assistant inside PingChat.
          Ask me questions, get help, or brainstorm ideas.
        </p>

        <span>I'm here to help you!</span>

      </div>
    `;

    return;
  }

  area.innerHTML = pingAIMessages.map(message => `
    <div class="message-row ${
      message.role === "user"
        ? "message-mine"
        : "message-theirs"
    }">

      <div class="message-bubble ${
        message.role === "assistant"
          ? "ai-message-bubble"
          : ""
      }">

        <p>${escapeHTML(message.content).replace(/\n/g, "<br>")}</p>

        <span class="message-time">
          ${escapeHTML(message.time || "")}
        </span>

      </div>

    </div>
  `).join("");

  if (aiMessageSending) {
    area.insertAdjacentHTML("beforeend", `
      <div class="message-row message-theirs">
        <div class="message-bubble ai-message-bubble">
          <p>
            <i class="fa-solid fa-circle-notch fa-spin"></i>
            Ping AI is thinking...
          </p>
        </div>
      </div>
    `);
  }

  area.scrollTop = area.scrollHeight;
}

// ==========================================
// SEND AI MESSAGE
// ==========================================

async function sendAIMessage(event) {
  event.preventDefault();

  if (aiMessageSending) return;

  if (activeChatId !== "ping-ai") return;

  const input = $("messageInput");
  const text = input?.value.trim();

  if (!text) return;

  aiMessageSending = true;

  pingAIMessages.push({
    role: "user",
    content: text,
    time: formatTime(new Date())
  });

  input.value = "";
  input.disabled = true;

  renderAIMessages();

  try {
    const reply = await sendToPingAI(text);

    pingAIMessages.push({
      role: "assistant",
      content: reply,
      time: formatTime(new Date())
    });

  } catch (error) {
    console.error("Ping AI error:", error);

    pingAIMessages.push({
      role: "assistant",
      content:
        "Sorry, I couldn't connect right now. " +
        (error.message || "Please try again."),
      time: formatTime(new Date())
    });

  } finally {
    aiMessageSending = false;

    if (activeChatId === "ping-ai") {
      renderAIMessages();

      const newInput = $("messageInput");

      if (newInput) {
        newInput.disabled = false;
        newInput.focus();
      }
    }
  }
}

// ==========================================
// OPEN PING AI
// ==========================================

function openAIChat() {
  console.log("Opening Ping AI...");
  console.log("Chat container:", chatView);
  console.log("Welcome screen:", welcomeScreen);

  if (!showChatView()) return;

  activeChatId = "ping-ai";

  renderChatList();

  if (unsubscribeMessages) {
    unsubscribeMessages();
    unsubscribeMessages = null;
  }

  chatView.innerHTML = `
    <header class="conversation-header ai-header">

      <button
        class="conversation-back"
        id="backToChats"
        type="button"
        title="Back to chats"
      >
        <i class="fa-solid fa-arrow-left"></i>
      </button>

      <div class="conversation-avatar ai-avatar">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
      </div>

      <div class="conversation-user">
        <h3>Ping AI</h3>
        <span>Your intelligent assistant</span>
      </div>

    </header>

    <div class="messages-area ai-messages" id="messagesArea"></div>

    <form class="message-composer" id="messageForm">

      <input
        type="text"
        id="messageInput"
        placeholder="Message Ping AI..."
        autocomplete="off"
        maxlength="4000"
      >

      <button type="submit" title="Send message">
        <i class="fa-solid fa-paper-plane"></i>
      </button>

    </form>
  `;

  const backButton = $("backToChats");
  const messageForm = $("messageForm");

  if (backButton) {
    backButton.addEventListener("click", closeChat);
  }

  if (messageForm) {
    messageForm.addEventListener("submit", sendAIMessage);
  }

  renderAIMessages();

  $("messageInput")?.focus();

  console.log("Ping AI opened successfully.");
}

// ==========================================
// SEARCH
// ==========================================

if (searchInput) {
  searchInput.addEventListener("input", renderChatList);
}

// ==========================================
// FILTERS
// ==========================================

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    filterButtons.forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    activeFilter = button.dataset.filter || "all";

    renderChatList();
  });
});

// ==========================================
// MENU
// ==========================================

if (menuBtn && menuDropdown) {
  menuBtn.addEventListener("click", (event) => {
    event.stopPropagation();

    menuDropdown.classList.toggle("show");
  });

  document.addEventListener("click", (event) => {
    if (
      !menuDropdown.contains(event.target) &&
      !menuBtn.contains(event.target)
    ) {
      menuDropdown.classList.remove("show");
    }
  });
}

// ==========================================
// NEW CHAT BUTTONS
// ==========================================

newChatBtn?.addEventListener("click", startNewChat);

welcomeNewChatBtn?.addEventListener("click", startNewChat);

// ==========================================
// PROFILE
// ==========================================

function openProfile() {
  window.location.href = "profile.html";
}

profileBtn?.addEventListener("click", openProfile);

profileQuickBtn?.addEventListener("click", openProfile);

// ==========================================
// SETTINGS
// ==========================================

settingsBtn?.addEventListener("click", () => {
  showStatus("Settings will be added soon.");
});

// ==========================================
// LOGOUT
// ==========================================

logoutBtn?.addEventListener("click", async () => {
  const confirmed = confirm("Are you sure you want to log out?");

  if (!confirmed) return;

  try {
    if (unsubscribeChats) {
      unsubscribeChats();
      unsubscribeChats = null;
    }

    if (unsubscribeMessages) {
      unsubscribeMessages();
      unsubscribeMessages = null;
    }

    await signOut(auth);

    window.location.replace("index.html");

  } catch (error) {
    console.error("Logout error:", error);
    showStatus("Could not log out. Please try again.");
  }
});
