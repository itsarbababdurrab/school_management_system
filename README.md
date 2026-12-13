# School Management — UI account management edition

Plain HTML, CSS and JavaScript. All routine school account and record management is available from the dashboard. No npm, local server, or build commands.

## Upgrade an existing installation

This is an upgrade to the static school app. Existing Firestore document IDs and records are preserved.

1. Extract this ZIP. Copy your existing six Firebase web configuration values into **public/js/firebase.js**, replacing the example values. The file has the same configuration layout as before.
2. In Firebase Console → Firestore Database → Rules, replace the published rules with the complete updated **firestore.rules** and click Publish. Use the same project and default database. This is required for new student records and the finance student selector.
3. Open **public/index.html**, sign in as your existing super admin, open Students and click **Sync existing students for finance** once if your database already has students. Existing employee and student school records continue to work.
4. From now on, use the dashboard to create accounts, select students and enter records. If you already deploy on Vercel, replace the old project files with these files, retain your own web config and commit to main.

## Initial Firebase setup (new project only)

1. Open https://console.firebase.google.com/ and create a project.
2. Open Project settings → General → Your apps, register a web app and select the script-tag option. Copy the six Firebase web config fields: apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId. Use the same project for all six.
3. In Authentication → Sign-in method enable Email/Password.
4. Create Firestore Standard edition in the (default) database, choose an appropriate location and Production mode.
5. Copy the entire firestore.rules file into Firestore Database → Rules and Publish. No custom indexes are required.
6. Create your **first super admin** once: Authentication → Users → Add user, then copy the UID. In Firestore Data, create collection `users`, document ID the copied UID, with fields `name` (String, your display name) and `role` (String, exactly `super_admin`). Optional `email` (String) may match the admin's Auth email. Do not choose Auto-ID.
7. Paste the six web config values into public/js/firebase.js, save, open public/index.html and sign in. If your browser restricts local-file Firebase network access, use the HTTPS Vercel deployment.

## Routine management entirely through the UI

### Add an employee

1. Sign in as super admin, open Employees.
2. Enter their full name, department (Teaching or Finance), login email and an initial password of at least eight characters. Use Create new login.
3. Click Add employee. Firebase creates an email/password account in an isolated Auth instance and the application creates the school employee record using the generated UID. Your own administrator session remains signed in.
4. Give the employee their initial credentials privately; they can sign in immediately. Use the Reset password action to send a password-reset email for a record with a saved email, or the login page's Forgot password? feature. Passwords are never stored in Firestore.

### Add a student

1. Open Students, enter the full name, grade, login email and initial password.
2. Select Create new login and click Add student. Authentication and enrollment are created, and the small finance directory entry is synchronized atomically with enrollment.
3. A student signs in with their own email/password to view their attendance, marks and fees. Suspended students can still view their own records. Struck-off students lose school access.

If someone already has a Firebase email/password login **without** a school profile, select Link existing login and enter their current email/password. This also recovers a login if the Auth account was created but the profile could not be saved. Existing profile records cannot be overwritten or moved between student and employee roles by this form. If a save result is uncertain, refresh the directory first, then use the link option if the person is not present.

School profile edits change name, grade or department while keeping the same login. Firebase Auth email changes and permanent Auth-account disable/delete require the project owner or a trusted administrative backend. In-app deletion revokes school permissions through Firestore. Historical marks, attendance and fee records remain for authorized staff until separately deleted.

### Attendance, marks and fees

- Select a student by **name and class** from the Student drop-down. The UID stays inside the application.
- Teaching staff manage attendance/marks for active students, can suspend a student or submit a removal request through the UI.
- Finance staff see the finance directory containing student name, class and status, and manage fees only. The directory is updated with enrollment changes.
- Saving the same date, exam/subject, or month updates the matching record. Use Edit, search, sort, and Export CSV as needed.
- Super admin reviews removal requests in the dashboard; approval strikes the student off atomically. After striking off a student, Delete permanently removes the roster record and finance-directory copy; the underlying Auth account remains but has no school access.

## Firebase data and security

Read DATABASE.md, SYSTEM_DESIGN.md, and SECURITY.md. Web configuration is intended for client use; never add private keys, service credentials or user passwords to source files.

## Publish through GitHub and Vercel (no terminal)

1. Create a repository on https://github.com/new, preferably private for classroom work. Upload the contents of this folder so public/, vercel.json, firestore.rules and .gitignore are at the repository root. Review the files you manually upload; .gitignore does not filter browser selections.
2. Import the repo in https://vercel.com/new. Framework preset Other; root repository folder; install/build command empty; output directory public. vercel.json already configures these.
3. Deploy and open the HTTPS URL. No environment variables are needed. Future commits to main trigger deployment. Changes to Firestore rules and indexes must be published separately in Firebase Console.
4. If a Firebase authentication action requires an authorized domain, add the Vercel hostname under Authentication settings. Retest authentication and roles on the deployed site.

## Quick test with fictional accounts

Create an employee (Teaching department), a finance admin, and two students using only the app forms. Confirm the super admin stays signed in after each. Log in as Teacher and enter attendance/marks using student selectors. Log in as Finance and enter a fee using the limited directory. Log in as a student and check their own records. Log back in as admin and check removal and reset actions. Use Firebase Rules Playground to verify unauthorized access is denied (see SECURITY.md).
