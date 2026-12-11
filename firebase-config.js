// Public Firebase Web App config. Paste the values from Firebase Console > Project settings > Your apps.
// These identifiers are expected to be visible in a client app; Firestore Security Rules protect user data.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  appId: "",
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" && value.trim().length > 0,
);
