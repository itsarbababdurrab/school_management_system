window.SchoolDB = (() => {
  const { issue, requireOnline } = SchoolAuth;
  const reference = (collection, id) => SchoolFirebase.db.collection(collection).doc(id);
  const server = { source: "server" };
  const reads = new Map();

  async function readCollection(collection, account) {
    let source = SchoolFirebase.db.collection(collection);
    if (account.role === "student") {
      source = source.where("studentId", "==", account.uid);
    } else if (account.role === "teacher" && collection === "removalRequests") {
      source = source.where("createdBy", "==", account.uid);
    }
    const result = await source.get(server);
    return result.docs.map(record => ({ ...record.data(), id: record.id }));
  }

  function list(collection, account) {
    // Avoid overlapping listeners for the same collection when navigating or saving.
    const key = account.uid + "/" + collection;
    const previous = reads.get(key) || Promise.resolve();
    const next = previous.then(() => readCollection(collection, account));
    const settled = next.catch(() => {});
    reads.set(key, settled);
    void settled.then(() => { if (reads.get(key) === settled) reads.delete(key); });
    return next;
  }

  const feeProjection = student => ({ name: student.name, grade: student.grade, status: student.status });
  const feeReference = uid => reference("feeStudents", uid);

  async function createOnly(collection, uid, data) {
    requireOnline();
    const document = reference(collection, uid);
    await SchoolFirebase.db.runTransaction(async transaction => {
      const existing = await transaction.get(document);
      const other = await transaction.get(reference(collection === "students" ? "users" : "students", uid));
      if (existing.exists || other.exists) throw issue("This login already belongs to a school account. Edit that account from its directory.");
      transaction.set(document, data);
      if (collection === "students") transaction.set(feeReference(uid), feeProjection(data));
    });
  }

  async function update(collection, id, data) {
    requireOnline();
    const document = reference(collection, id);
    if (collection !== "students") {
      await document.update(data);
      return;
    }
    await SchoolFirebase.db.runTransaction(async transaction => {
      const existing = await transaction.get(document);
      if (!existing.exists) throw issue("The student record no longer exists.");
      transaction.update(document, data);
      transaction.set(feeReference(id), feeProjection({ ...existing.data(), ...data }));
    });
  }

  async function deleteRecord(collection, id) {
    requireOnline();
    await reference(collection, id).delete();
  }

  async function deleteStudent(uid) {
    requireOnline();
    const batch = SchoolFirebase.db.batch();
    batch.set(reference("retiredStudents", uid), { retiredAt: SchoolFirebase.timestamp() });
    batch.delete(reference("students", uid));
    batch.delete(feeReference(uid));
    await batch.commit();
  }

  const keys = {
    attendance: data => [data.studentId, data.date],
    marks: data => [data.studentId, data.exam, data.subject],
    fees: data => [data.studentId, data.month]
  };

  async function saveRecord(collection, data) {
    requireOnline();
    const id = keys[collection](data).join("_");
    await reference(collection, id).set(data);
  }

  async function requestRemoval(uid, studentId, reason) {
    requireOnline();
    await SchoolFirebase.db.collection("removalRequests").add({
      studentId, createdBy: uid, reason, status: "pending", createdAt: SchoolFirebase.timestamp()
    });
  }

  async function decideRemoval(record, approve) {
    requireOnline();
    const request = reference("removalRequests", record.id);
    const student = reference("students", record.studentId);
    await SchoolFirebase.db.runTransaction(async transaction => {
      const requestSnapshot = await transaction.get(request);
      if (!requestSnapshot.exists || requestSnapshot.data().status !== "pending") {
        throw issue("This request has already been handled. Refresh the page.");
      }
      if (approve) {
        const studentSnapshot = await transaction.get(student);
        if (!studentSnapshot.exists) throw issue("The student was deleted. Reject the request to close it.");
        transaction.update(student, { status: "struck_off" });
        transaction.set(feeReference(record.studentId), feeProjection({ ...studentSnapshot.data(), status: "struck_off" }));
      }
      transaction.update(request, { status: approve ? "approved" : "rejected" });
    });
  }

  async function syncFeeDirectory(current) {
    requireOnline();
    const [students, directory] = await Promise.all([list("students", current), list("feeStudents", current)]);
    const existing = new Map(directory.map(item => [item.id, item]));
    let changed = 0;
    for (const record of students) {
      const copy = existing.get(record.id);
      if (copy && ["name", "grade", "status"].every(key => copy[key] === record[key])) continue;
      await SchoolFirebase.db.runTransaction(async transaction => {
        const student = await transaction.get(reference("students", record.id));
        if (student.exists) transaction.set(feeReference(record.id), feeProjection(student.data()));
      });
      changed++;
    }
    return changed;
  }

  return {
    list, createOnly, update, deleteRecord, deleteStudent, saveRecord, syncFeeDirectory,
    requestRemoval, decideRemoval
  };
})();
