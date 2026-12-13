/* Paste the six values from Firebase Console > Project settings > Your apps. */
const firebaseConfig = {
    apiKey: "AIzaSyBoBZJX0rxH5dD6Z84Yvi2gKNuPXJ_glPQ",
    authDomain: "schoolproject-39f5f.firebaseapp.com",
    projectId: "schoolproject-39f5f",
    storageBucket: "schoolproject-39f5f.firebasestorage.app",
    messagingSenderId: "423691021682",
    appId: "1:423691021682:web:3225cc4931bff8c7bac1eb",
    measurementId: "G-SSMQJDKFQN"
  };

window.SchoolFirebase = (() => {
  const configured = Object.values(firebaseConfig).every(value =>
    typeof value === "string" && value.trim() && !value.startsWith("YOUR_")
  );
  if (!configured) {
    return { error: "Firebase setup is required. Open public/js/firebase.js and paste the six values from your Firebase web app." };
  }
  if (!/^[a-z0-9-]+$/.test(firebaseConfig.projectId)) {
    return { error: "The Firebase project ID is invalid. Copy the projectId without adding extra quotation marks." };
  }
  if (!window.firebase || !firebase.auth || !firebase.firestore) {
    return { error: "The Firebase SDK could not load. Check your internet connection or browser restrictions and reload this page." };
  }
  try {
    const app = firebase.initializeApp(firebaseConfig);
    const auth = app.auth();
    const db = app.firestore();
    // Local-file mode can encounter WebChannel buffering in some browsers.
    if (location.protocol === "file:") {
      db.settings({ experimentalForceLongPolling: true });
    }
    return { app, auth, db, timestamp: () => firebase.firestore.FieldValue.serverTimestamp() };
  } catch (error) {
    console.error("Firebase initialization:", error.code || error.message);
    return { error: "Firebase could not initialize. Check the six web configuration values and try again." };
  }
})();
