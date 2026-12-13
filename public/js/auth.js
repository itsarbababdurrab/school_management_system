window.SchoolAuth = (() => {
  const roleNames = { super_admin: "Super admin", teacher: "Teacher", finance: "Finance admin", student: "Student" };
  const labels = Object.freeze(roleNames);

  async function prepare() {
    const { auth } = SchoolFirebase;
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    } catch {
      // Some browsers restrict session storage when opening a local HTML file.
      await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
    }
  }

  async function profile(user) {
    const { db } = SchoolFirebase;
    const staffDoc = await db.collection("users").doc(user.uid).get({ source: "server" });
    if (staffDoc.exists) {
      const data = staffDoc.data();
      if (["super_admin", "teacher", "finance"].includes(data.role)) {
        return { uid: user.uid, email: user.email, name: data.name, role: data.role };
      }
      return null;
    }
    const studentDoc = await db.collection("students").doc(user.uid).get({ source: "server" });
    if (!studentDoc.exists) return null;
    const data = studentDoc.data();
    if (!["active", "suspended"].includes(data.status)) {
      return { revoked: true, name: data.name };
    }
    return { uid: user.uid, email: user.email, role: "student", name: data.name, grade: data.grade, status: data.status };
  }

  const errors = {
    "auth/email-already-in-use": "This email already has a login. Choose Link existing login and use its current password.",
    "auth/weak-password": "Choose a stronger password that meets Firebase Authentication requirements.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-disabled": "Your sign-in account is disabled. Contact the school.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "Cannot reach Firebase. Check your internet connection and try again.",
    "auth/operation-not-allowed": "Enable Email/Password in Firebase Authentication.",
    "auth/invalid-api-key": "Check the API key in public/js/firebase.js.",
    "auth/unauthorized-domain": "This browser origin is not authorized. Check Firebase Authentication settings or use the deployed website.",
    "auth/argument-error": "Check the email and password and try again.",
    "permission-denied": "Permission denied. Check your assigned role and the published Firestore rules.",
    unavailable: "Firestore is unavailable. Check the connection or try the deployed website.",
    "failed-precondition": "Firestore could not complete the request. Check the database and required indexes.",
    "not-found": "The record no longer exists. Refresh and try again."
  };

  function message(error) {
    return errors[error.code] || (error.name === "SchoolError" ? error.message : "Something went wrong. Try again or contact the school administrator.");
  }

  function issue(text) {
    const error = new Error(text);
    error.name = "SchoolError";
    return error;
  }

  function requireOnline() {
    if (!navigator.onLine) throw issue("You are offline. Reconnect before continuing.");
  }

  async function provision(email, password, mode, saveProfile) {
    requireOnline();
    // The separate Auth instance does not replace the signed-in administrator.
    const secondary = firebase.initializeApp(SchoolFirebase.app.options, "school-account-" + Date.now() + "-" + Math.random().toString(36).slice(2));
    const auth = secondary.auth();
    let credential;
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
      credential = mode === "link"
        ? await auth.signInWithEmailAndPassword(email, password)
        : await auth.createUserWithEmailAndPassword(email, password);
      try {
        await saveProfile(credential.user.uid, credential.user.email);
      } catch (error) {
        // Auth and Firestore are separate services. Keep the login recoverable if the
        // school profile could not be confirmed instead of deleting an uncertain write.
        if (mode === "create") {
          throw issue("The login was created, but school access could not be saved. " +
            message(error) + " Retry with Link existing login and the same email and password.");
        }
        throw error;
      }
    } finally {
      try { await auth.signOut(); } catch (error) { console.warn("Secondary sign-out:", error.code || "unavailable"); }
      try { await secondary.delete(); } catch (error) { console.warn("Secondary app cleanup:", error.code || "unavailable"); }
    }
  }

  return {
    labels, prepare, profile, message, issue, requireOnline, provision,
    listen: (callback, onError) => SchoolFirebase.auth.onAuthStateChanged(callback, onError),
    signIn: (email, password) => {
      requireOnline();
      return SchoolFirebase.auth.signInWithEmailAndPassword(email, password);
    },
    signOut: () => SchoolFirebase.auth.signOut(),
    reset: email => {
      requireOnline();
      return SchoolFirebase.auth.sendPasswordResetEmail(email);
    }
  };
})();
