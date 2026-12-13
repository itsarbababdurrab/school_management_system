# Database design — UI account management edition

Every login's Firebase Authentication UID is generated automatically by Firebase when an admin adds a new account. The interface stores UID references internally. New school profiles also store their login email, but never passwords.

| Collection | Document ID | Fields |
|---|---|---|
| users | Auth UID | name string, role string (super_admin / teacher / finance), optional email string |
| students | Auth UID | name string, grade string, status string (active / suspended / struck_off), optional email string |
| feeStudents | Auth UID | name string, grade string, status string (same as students). No email; limited finance directory. |
| attendance | UID_date | studentId string, date YYYY-MM-DD string, state present / absent / late |
| marks | UID_exam_subject | studentId string, exam string, subject string, score integer, total integer |
| fees | UID_month | studentId string, month YYYY-MM string, amount integer PKR, paid integer PKR |
| removalRequests | Firestore auto ID | studentId string, createdBy teacher UID string, reason string, status pending / approved / rejected, createdAt server timestamp |
| retiredStudents | Auth UID | retiredAt server timestamp |

Staff and students use mutually exclusive identity documents. Super admin is created once in Firebase Console; school profile creation via the app is limited to teacher, finance and student. Data uses the same previous UID-based IDs. Existing profiles without email remain valid; newly created profiles save the verified Auth email and it is immutable via school profile edits.

Example fictional profiles:

```
users/demoTeacher01
  name: "Nadia Ali"
  role: "teacher"
  email: "teacher@example.com"

students/demoStudent01
  name: "Sara Noor"
  grade: "7A"
  status: "active"
  email: "sara@example.com"

feeStudents/demoStudent01
  name: "Sara Noor"
  grade: "7A"
  status: "active"

attendance/demoStudent01_2026-12-01
  studentId: "demoStudent01"
  date: "2026-12-01"
  state: "present"

marks/demoStudent01_term-1_math
  studentId: "demoStudent01"
  exam: "term-1"
  subject: "math"
  score: 42
  total: 50

fees/demoStudent01_2026-12
  studentId: "demoStudent01"
  month: "2026-12"
  amount: 4500
  paid: 2000
```

The feeStudents projection is added/updated atomically whenever a student's enrollment is created or updated. Finance can read only those three directory fields, plus the fees collection. Rules compare the projection to the actual student after the same operation. Super admin can synchronize copies of legacy students from Students. Permanent student roster deletion also removes the projection and creates retiredStudents tombstone, blocking UID reuse. Historical attendance, marks and fee records remain; unavailable former names use a short internal identifier for display.

Dates and months are validated, marks and fee amounts are integers (fee amounts in PKR), marks and paid amount cannot exceed their totals. Exam/subject codes use lowercase letters, digits and hyphens. All write permissions and field types are enforced in firestore.rules.

No custom indexes are needed. Students query records using studentId equal to their UID; teachers query their own removal requests by createdBy. Staff read only their permitted departmental collections. Authorized loaded table data is filtered and sorted client-side.
