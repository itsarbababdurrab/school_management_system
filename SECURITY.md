# Security — UI account management edition

- Firestore Security Rules deny unspecified paths and enforce roles, student ownership, document shape, values and state transitions. UI visibility is not the access-control boundary.
- Creating an email/password login does not grant school access. Admin provisioning writes the corresponding school profile through the primary super-admin session. Ordinary Firebase Auth accounts may exist without a school role; they cannot access protected data.
- A separately initialized Firebase Auth instance uses in-memory persistence for account creation and linking. It signs out and is deleted at completion. There is no service account key, private key or administrator password in the source. Entered initial/current passwords are only used for the authentication request and never written to Firestore.
- Only the Firebase project owner can assign additional super-admin roles. The application manages school profiles and access. Deletions in the UI remove school access; Firebase's client SDK cannot permanently disable/delete other people's Auth accounts without their credentials or trusted administrative service. Password reset requests use Firebase Auth's email-reset flow.
- The email field is optional for legacy data. School profile editing cannot change it. New profiles store the email returned by Auth. Teachers can view student profiles, but the finance projection contains only name/grade/status, no email or academic data. The projection is validated against the roster and updated atomically; only super admin/finance can read it, students/finance cannot forge it.
- Use reset emails or securely distribute initial passwords. Don't expose passwords or credentials in GitHub. Firebase web config is public by design; restrict its API usage appropriately. No passwords or live student data are included.
- The UI uses textContent for untrusted values, validated forms, formula-safe CSV and confirmation dialogs for destructive actions. Vercel uses HTTP security headers. If browser settings block local-file SDK connectivity, use the deployed HTTPS website.
- Suspended students retain own read-only records; strike-off/deletion revokes school data access. Deletion removes the student/finance directory entry but keeps historical academic and fee records until the super admin separately deletes them. Retired UID markers prohibit re-enrollment of deleted records. School employee profiles can be recreated only by a super admin with an existing login.
- The default small-school design allows teachers access to all students' academic records, not per-class isolation. Department scope remains unchanged. Larger deployments should use restricted queries and trusted backend administration as needed.

## Test matrix

| Action | Expected |
|---|---|
| Admin creates employee/student account through UI | Allowed; primary admin stays signed in |
| Existing login without profile links with valid credentials | Allowed; no duplicate profile |
| Ordinary login attempts to grant itself super_admin | Denied |
| Admin edits name/class | Allowed; finance copy updates atomically |
| Admin changes stored Auth email via profile update | Denied |
| Teacher records attendance/marks for active student | Allowed |
| Teacher reads fees or finance directory | Denied |
| Teacher attempts to strike off or delete student | Denied |
| Teacher suspends student with matching projection | Allowed |
| Finance reads minimal finance directory | Allowed |
| Finance reads users/student profiles/marks | Denied |
| Finance modifies student projection | Denied |
| Student reads own records | Allowed |
| Student reads another student's record / changes own role | Denied |
| Bad amount, marks, or forged finance projection | Denied |
| Admin approves removal request and deletes struck-off enrollment | Allowed, finance projection removed |
| Deleted/struck-off student reads fees | Denied |

Backend permissions are enforced by firestore.rules. Review them before publishing. A Firebase project owner can run these checks in Firestore Rules Playground.
