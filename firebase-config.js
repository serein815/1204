// Public Firebase Web App config. Paste the values from Firebase Console > Project settings > Your apps.
// These identifiers are expected to be visible in a client app; Firestore Security Rules protect user data.
export const firebaseConfig = {
  apiKey: "AIzaSyBwvmIyQ2WaSpop3xiUxOOpo6dR8IjTF3c",
  authDomain: "project-2495653742789047028.firebaseapp.com",
  projectId: "project-2495653742789047028",
  appId: "1:316366222876:web:6e0e46f1be21af407311d9",
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" && value.trim().length > 0,
);
