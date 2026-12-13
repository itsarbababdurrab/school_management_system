# System design — UI account management edition

The app is a static school management website designed to run from public/index.html or Vercel without npm or a local server.

```mermaid
flowchart TD
  A[Super-admin dashboard] --> B[Secondary Firebase Auth instance]
  A --> C[Primary Firebase Auth session]
  B --> D[New login UID]
  D --> E[School profile]
  C --> F[Firestore security rules]
  E --> F
  F --> G[Firestore records]
```

All initial project settings are centralized in public/js/firebase.js. auth.js handles authentication, session persistence, password reset and account provisioning. database.js handles Firestore transactions and CRUD. app.js renders role dashboards and name-based student selection. The browser loads the three official Firebase CDN libraries.

Account creation uses a separate in-memory Auth instance so it does not overwrite the operator's session. After Firebase creates a login, the primary admin session creates the school profile using its generated UID. Authentication and Firestore are separate services; if a profile cannot be saved, Link existing login lets the admin complete provisioning using that account's credentials. The separate session is signed out and closed.

| Role | Operations |
|---|---|
| Super admin | Create teacher/finance/student logins, manage their school profiles, reset passwords, select students, manage attendance/marks/fees, approve or reject removals, suspend/restore/strike off/delete roster |
| Teaching | View students, enter attendance and marks for active students, suspend and request removal |
| Finance | Read limited finance directory (student name, grade, status) and manage fees for active students |
| Student | View own profile, attendance, marks and fees |

Student creation, name/class/status edits, suspension, strike-off and permanent retirement update or remove the finance directory projection in the same Firestore transaction or batch. The projection eliminates manual UID entry while finance staff do not gain access to general student profiles or academic collections.

A private GitHub repo can hold the entire source with documentation/rules at root and the application in public/. Vercel serves public/; rules must be published separately to Firebase. See README.md for installation and upgrade.
