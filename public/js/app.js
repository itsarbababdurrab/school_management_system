(() => {
  "use strict";

  const root = document.querySelector("#app");
  const connection = document.querySelector("#connection");
  const { labels, issue, message } = SchoolAuth;
  const titles = {
    overview: "Overview", students: "Students", users: "Employees",
    attendance: "Attendance", marks: "Marks", fees: "Fees", removalRequests: "Removal requests"
  };
  const permitted = {
    super_admin: ["overview", "students", "users", "attendance", "marks", "fees", "removalRequests"],
    teacher: ["overview", "students", "attendance", "marks", "removalRequests"],
    finance: ["overview", "fees"],
    student: ["overview", "attendance", "marks", "fees"]
  };
  const statuses = { active: "Active", suspended: "Suspended", struck_off: "Struck off" };
  const roles = { teacher: "Teaching", finance: "Finance" };
  const codePattern = "[a-z0-9\\-]{1,30}";
  let sessionVersion = 0;
  let viewVersion = 0;
  let account = null;
  let nav = null;
  let view = null;
  let signOutButton = null;
  let activeWrites = 0;
  let initialTimer;
  let fieldCounter = 0;

  function el(tag, text = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  function button(text, fn, style = "secondary") {
    const node = el("button", text, style);
    node.type = "button";
    if (fn) node.addEventListener("click", fn);
    return node;
  }

  function statusLine() {
    const line = el("p", "", "status");
    line.setAttribute("role", "status");
    return line;
  }

  function say(line, text = "", type = "") {
    line.textContent = text;
    line.className = "status" + (type ? " " + type : "");
  }

  function syncLogout() {
    if (signOutButton) signOutButton.disabled = activeWrites > 0;
  }

  async function perform(control, line, work, mutates = false) {
    if (control.disabled) return;
    control.disabled = true;
    if (mutates) { activeWrites++; syncLogout(); }
    say(line, "Please wait…");
    const timer = setTimeout(() => {
      say(line, "Still waiting for confirmation. Check your connection before retrying.", "warning");
    }, 12000);
    try {
      const result = await work();
      say(line, result || "", result ? "success" : "");
    } catch (error) {
      console.error("School application:", error.code || error.name, error.name === "SchoolError" ? "" : error.message);
      say(line, message(error), "error");
    } finally {
      clearTimeout(timer);
      control.disabled = false;
      if (mutates) { activeWrites--; syncLogout(); }
    }
  }

  function action(label, line, work, style = "secondary", mutates = true) {
    const control = button(label, null, style);
    control.addEventListener("click", () => void perform(control, line, work, mutates));
    return control;
  }

  function section(title, subtitle = "") {
    const panel = el("section", "", "panel");
    const heading = el("div", "", "panel-heading");
    heading.append(el("h2", title));
    if (subtitle) heading.append(el("p", subtitle, "muted"));
    panel.append(heading);
    return panel;
  }

  function makeForm(fields, submitText, line, callback, mutates = true) {
    const form = el("form", "", "editor-form");
    const inputs = {};
    for (const { name, title, options, defaultValue, ...attributes } of fields) {
      const field = el("div", "", "field");
      const label = el("label", title);
      const input = el(options ? "select" : "input");
      input.id = "school-field-" + (++fieldCounter);
      label.htmlFor = input.id;
      input.name = name;
      input.required = true;
      if (options) {
        for (const [value, caption] of Object.entries(options)) input.add(new Option(caption, value));
      }
      Object.assign(input, attributes);
      if (defaultValue !== undefined) {
        if (options) {
          for (const option of input.options) option.defaultSelected = option.value === defaultValue;
          input.value = defaultValue;
        } else input.defaultValue = defaultValue;
      }
      inputs[name] = input;
      field.append(label, input);
      form.append(field);
    }
    const controls = el("div", "", "form-controls");
    const submit = button(submitText, null, "primary");
    submit.type = "submit";
    controls.append(submit);
    form.append(controls);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      void perform(submit, line, async () => {
        const values = {};
        for (const [name, input] of Object.entries(inputs)) {
          if (input.disabled) continue;
          values[name] = input.type === "number" ? input.valueAsNumber
            : input.type === "password" ? input.value : input.value.trim();
          if (values[name] === "" || Number.isNaN(values[name])) throw issue("Complete every field.");
        }
        return callback(values);
      }, mutates);
    });
    return { form, inputs, submit, controls };
  }

  function statusLabel(value) {
    return statuses[value] || ({ pending: "Pending", approved: "Approved", rejected: "Rejected",
      present: "Present", absent: "Absent", late: "Late" })[value] || value || "—";
  }

  function today() {
    const date = new Date();
    const part = value => String(value).padStart(2, "0");
    return [date.getFullYear(), part(date.getMonth() + 1), part(date.getDate())].join("-");
  }

  function money(value) {
    return "PKR " + Number(value).toLocaleString("en-PK");
  }

  function csvValue(value) {
    let text = String(value ?? "");
    // Spreadsheet programs can otherwise interpret user-entered text as a formula.
    if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function renderTable(tableHost, records, columns, rowActions) {
    tableHost.replaceChildren();
    if (!records.length) {
      const empty = el("div", "", "empty");
      empty.append(el("strong", "No matching records"), el("p", "Records will appear here when they are added.", "muted"));
      tableHost.append(empty);
      return;
    }
    const wrapper = el("div", "", "table-scroll");
    const table = el("table");
    const row = table.createTHead().insertRow();
    for (const caption of [...columns.map(column => column.title), ...(rowActions ? ["Actions"] : [])]) {
      const th = el("th", caption);
      th.scope = "col";
      row.append(th);
    }
    const body = table.createTBody();
    for (const record of records) {
      const row = body.insertRow();
      for (const column of columns) {
        const cell = row.insertCell();
        const value = column.value(record);
        if (column.badge) cell.append(el("span", value, "pill " + (column.badge(record) || "")));
        else cell.textContent = value ?? "—";
        if (column.mono) cell.className = "uid";
      }
      if (rowActions) {
        const cell = row.insertCell();
        cell.className = "row-actions";
        const actions = el("div");
        actions.append(...rowActions(record));
        cell.append(actions);
      }
    }
    wrapper.append(table);
    tableHost.append(wrapper);
  }

  const col = (title, key, extras = {}) =>
    ({ title, value: typeof key === "function" ? key : record => record[key], ...extras });

  function listing(panel, collection, columns, accountAtOpen, rowActions, getSummary) {
    const tools = el("div", "", "table-tools");
    const search = el("input");
    search.type = "search";
    search.placeholder = "Search records";
    search.setAttribute("aria-label", "Search records");
    const sort = el("select");
    sort.setAttribute("aria-label", "Sort records");
    for (const [index, column] of columns.entries()) {
      sort.add(new Option(column.title + " ↑", index + ":asc"));
      sort.add(new Option(column.title + " ↓", index + ":desc"));
    }
    const count = el("p", "", "muted count");
    const host = el("div");
    const summary = el("div", "", "summary-strip");
    const reload = button("Refresh", () => void load());
    const exportButton = button("Export CSV", () => {
      const rows = [columns.map(c => c.title), ...filtered.map(record => columns.map(c => c.value(record)))];
      const csv = rows.map(row => row.map(csvValue).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = el("a");
      link.href = url;
      link.download = "school-" + collection + "-" + today() + ".csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    exportButton.disabled = true;
    const toolbar = el("div", "", "table-toolbar");
    toolbar.append(search, sort, reload, exportButton);
    tools.append(toolbar, count);
    panel.append(tools, summary, host);
    let records = [];
    let filtered = [];
    let revision = 0;
    let ready = false;

    function render() {
      if (!ready) return;
      const term = search.value.trim().toLowerCase();
      const [key, direction] = sort.value.split(":");
      const column = columns[Number(key)] || columns[0];
      filtered = records.filter(record =>
        columns.some(c => String(c.value(record) ?? "").toLowerCase().includes(term))
      ).sort((a, b) => {
        const left = column.value(a); const right = column.value(b);
        const comparison = typeof left === "number" && typeof right === "number" ? left - right
          : String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true });
        return direction === "desc" ? -comparison : comparison;
      });
      count.textContent = filtered.length + " of " + records.length + " records";
      exportButton.disabled = !filtered.length;
      summary.textContent = getSummary ? getSummary(filtered) : "";
      renderTable(host, filtered, columns, rowActions);
    }

    search.addEventListener("input", render);
    sort.addEventListener("change", render);

    async function load() {
      const current = ++revision;
      ready = false;
      exportButton.disabled = true;
      reload.disabled = true;
      summary.textContent = "";
      count.textContent = "";
      host.replaceChildren(el("p", "Loading records…", "loading"));
      try {
        const result = await SchoolDB.list(collection, accountAtOpen);
        if (current !== revision) return;
        records = result;
        ready = true;
        render();
      } catch (error) {
        if (current !== revision) return;
        const line = el("p", message(error), "status error");
        host.replaceChildren(line, button("Retry", () => void load()));
      } finally {
        if (current === revision) reload.disabled = false;
      }
    }

    return load;
  }

  function registry(page, current) {
    const students = page === "students";
    const admin = current.role === "super_admin";
    const area = section(students ? "Student directory" : "Employee directory",
      students ? "Manage enrollment and student access." : "Manage teaching and finance department access.");
    const line = statusLine();
    let editing = null;
    let editor = null;

    function showLoginFields(visible) {
      for (const key of ["mode", "email", "password"]) {
        editor.inputs[key].disabled = !visible;
        editor.inputs[key].closest(".field").hidden = !visible;
      }
    }

    function reset() {
      if (!editor) return;
      editing = null;
      editor.form.reset();
      showLoginFields(true);
      editor.inputs.password.minLength = 8;
      editor.inputs.mode.dispatchEvent(new Event("change"));
      editor.submit.textContent = students ? "Add student" : "Add employee";
      editor.cancel.hidden = true;
    }

    if (admin) {
      editor = makeForm([
        { name: "name", title: "Full name", maxLength: 80 },
        students ? { name: "grade", title: "Grade / class", maxLength: 30 }
          : { name: "role", title: "Department", options: roles },
        { name: "email", title: "Login email", type: "email", autocomplete: "off", maxLength: 254 },
        { name: "password", title: "Initial password", type: "password", minLength: 8, autocomplete: "new-password" },
        { name: "mode", title: "Login account", options: { create: "Create new login", link: "Link existing login" } }
      ], students ? "Add student" : "Add employee", line, async ({ mode, email, password, ...data }) => {
        if (editing) await SchoolDB.update(page, editing.id, data);
        else {
          if (mode === "create" && password.length < 8) throw issue("Choose an initial password of at least eight characters.");
          await SchoolAuth.provision(email, password, mode, (uid, verifiedEmail) =>
            SchoolDB.createOnly(page, uid, students
              ? { ...data, email: verifiedEmail, status: "active" }
              : { ...data, email: verifiedEmail }));
        }
        const wasEditing = !!editing;
        reset();
        await load();
        return wasEditing ? "Record updated." : "Account and school access created.";
      });
      editor.inputs.mode.addEventListener("change", () => {
        const linking = editor.inputs.mode.value === "link";
        editor.inputs.password.minLength = linking ? 6 : 8;
        editor.inputs.password.autocomplete = linking ? "current-password" : "new-password";
        editor.inputs.password.closest(".field").querySelector("label").textContent =
          linking ? "Current password" : "Initial password";
      });
      editor.cancel = button("Cancel edit", () => {
        reset();
        say(line, "");
      });
      editor.cancel.hidden = true;
      editor.controls.append(editor.cancel);
      area.append(el("p", "Enter the person's name, school login email and password. Their account and school access are created together.", "hint"), editor.form);
      if (students) {
        const sync = action("Sync existing students for finance", line, async () => {
          const changed = await SchoolDB.syncFeeDirectory(current);
          await load();
          return changed ? changed + " existing student(s) synchronized." : "The finance directory is up to date.";
        });
        area.append(el("div", "", "form-controls"));
        area.lastChild.append(sync);
      }
    }
    area.append(line);

    const loginColumn = col("Login email", r => r.email || "Existing login");
    const columns = students
      ? [col("Name", "name"), col("Grade", "grade"), col("Status", r => statusLabel(r.status), { badge: r => r.status }), ...(admin ? [loginColumn] : [])]
      : [col("Name", "name"), col("Department", r => labels[r.role] || r.role), loginColumn];

    function edit(record) {
      editing = record;
      showLoginFields(false);
      editor.inputs.password.value = "";
      editor.inputs.name.value = record.name;
      editor.inputs[students ? "grade" : "role"].value = record[students ? "grade" : "role"];
      editor.submit.textContent = "Save changes";
      editor.cancel.hidden = false;
      editor.inputs.name.focus();
      editor.form.scrollIntoView({ block: "nearest" });
      say(line, "Editing " + record.name + ".");
    }

    function transition(record, next, label, dangerous = false) {
      return action(label, line, async () => {
        if (dangerous && !window.confirm("Strike off " + record.name + "? Their school access will be revoked.")) return;
        await SchoolDB.update(page, record.id, { status: next });
        await load();
        return "Enrollment is now " + statusLabel(next).toLowerCase() + ".";
      }, dangerous ? "danger-outline compact" : "secondary compact");
    }

    function actions(record) {
      if (!students && record.role === "super_admin") return [el("span", "Protected", "muted")];
      const buttons = [];
      if (admin) {
        buttons.push(button("Edit", () => edit(record), "secondary compact"));
        if (record.email) {
          buttons.push(action("Reset password", line, async () => {
            if (!window.confirm("Send a password reset email to " + record.email + "?")) return;
            await SchoolAuth.reset(record.email);
            return "Password reset email requested.";
          }, "secondary compact", false));
        }
        if (!students || record.status === "struck_off") {
          buttons.push(action("Delete", line, async () => {
            if (!window.confirm("Remove school access and the school record for " + record.name + "?")) return;
            if (students) await SchoolDB.deleteStudent(record.id);
            else await SchoolDB.deleteRecord(page, record.id);
            if (editing?.id === record.id) reset();
            await load();
            return "School record deleted. School access revoked.";
          }, "danger-outline compact"));
        }
      }
      if (students) {
        if (record.status === "active") buttons.push(transition(record, "suspended", "Suspend"));
        if (admin && record.status !== "active") buttons.push(transition(record, "active", "Restore"));
        if (admin && record.status !== "struck_off") buttons.push(transition(record, "struck_off", "Strike off", true));
        if (!admin && record.status !== "struck_off") {
          buttons.push(button("Request removal", () => openPage("removalRequests", record.id), "secondary compact"));
        }
      }
      return buttons;
    }

    const load = listing(area, page, columns, current, actions,
      students ? rows => rows.filter(r => r.status === "active").length + " active · " +
        rows.filter(r => r.status === "suspended").length + " suspended" : null);
    view.append(area);
    void load();
  }

  function studentDirectory(rows) {
    const directory = new Map(rows.map(row => [row.id, row]));
    const labelCounts = new Map();
    const base = row => row.name + " · " + row.grade;
    for (const row of rows) labelCounts.set(base(row), (labelCounts.get(base(row)) || 0) + 1);
    const label = id => {
      const row = directory.get(id);
      if (!row) return "Former or unavailable student (" + id.slice(-6) + ")";
      const name = base(row);
      return labelCounts.get(name) > 1 ? name + " (" + id.slice(-6) + ")" : name;
    };
    function field(allowed) {
      const options = { "": "Select a student" };
      for (const row of [...rows].filter(allowed).sort((a,b) => label(a.id).localeCompare(label(b.id)))) {
        options[row.id] = label(row.id);
      }
      return { name: "studentId", title: "Student", options, defaultValue: "" };
    }
    return { directory, label, field };
  }

  async function getStudentDirectory(current) {
    const source = current.role === "finance" ? "feeStudents" : "students";
    return studentDirectory(await SchoolDB.list(source, current));
  }

  const specs = {
    attendance: {
      description: "Record one attendance status per student per day.",
      fields: [
        { name: "date", title: "Date", type: "date", min: "0001-01-01", max: "9999-12-31" },
        { name: "state", title: "Attendance", options: { present: "Present", absent: "Absent", late: "Late" } }
      ],
      columns: [col("Date", "date"), col("Attendance", r => statusLabel(r.state), { badge: r => r.state })],
      validate: ({ date }) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
          || new Date(date).toISOString().slice(0, 10) !== date) throw issue("Enter a valid date.");
      },
      summary: rows => rows.filter(r => r.state === "present").length + " present · " +
        rows.filter(r => r.state === "absent").length + " absent · " + rows.filter(r => r.state === "late").length + " late"
    },
    marks: {
      description: "Record scores by exam and subject using lowercase codes.",
      fields: [
        { name: "exam", title: "Exam code (e.g. term-1)", pattern: codePattern, maxLength: 30 },
        { name: "subject", title: "Subject code (e.g. math)", pattern: codePattern, maxLength: 30 },
        { name: "score", title: "Obtained marks", type: "number", min: 0, max: 1000, step: 1 },
        { name: "total", title: "Total marks", type: "number", min: 1, max: 1000, step: 1 }
      ],
      columns: [col("Exam", "exam"), col("Subject", "subject"), col("Obtained", "score"), col("Total", "total"),
        col("Percentage", r => ((r.score / r.total) * 100).toFixed(1) + "%")],
      validate: ({ score, total }) => {
        if (!Number.isInteger(score) || !Number.isInteger(total) || score < 0 || total < 1 || score > total || total > 1000) {
          throw issue("Enter valid whole-number marks. The obtained marks cannot exceed the total.");
        }
      },
      summary: rows => rows.length ? "Combined score: " + rows.reduce((s, r) => s + r.score, 0) +
        " / " + rows.reduce((s, r) => s + r.total, 0) : ""
    },
    fees: {
      description: "Record monthly fee amounts and payments in Pakistani rupees.",
      fields: [
        { name: "month", title: "Fee month (YYYY-MM)", pattern: "[0-9]{4}-(0[1-9]|1[0-2])", placeholder: "2026-12", maxLength: 7 },
        { name: "amount", title: "Amount (PKR)", type: "number", min: 1, max: 10000000, step: 1 },
        { name: "paid", title: "Paid (PKR)", type: "number", min: 0, max: 10000000, step: 1 }
      ],
      columns: [col("Month", "month"), col("Amount (PKR)", "amount"), col("Paid (PKR)", "paid"),
        col("Balance (PKR)", r => r.amount - r.paid)],
      validate: ({ month, amount, paid }) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith("0000")) throw issue("Enter a valid month (YYYY-MM).");
        if (!Number.isInteger(amount) || !Number.isInteger(paid) || amount < 1 || amount > 10000000 || paid < 0 || paid > amount) {
          throw issue("Enter valid whole-rupee amounts. The payment cannot exceed the fee.");
        }
      },
      summary: rows => money(rows.reduce((sum, r) => sum + r.paid, 0)) + " collected · " +
        money(rows.reduce((sum, r) => sum + r.amount - r.paid, 0)) + " outstanding"
    }
  };

  async function academic(page, current) {
    const spec = specs[page];
    const student = current.role === "student";
    const area = section(titles[page], student ? "Your personal records." : spec.description);
    const line = statusLine();
    view.append(area);
    let editor;
    let directory;
    if (!student) {
      const loading = el("p", "Loading student list…", "loading");
      area.append(loading);
      try { directory = await getStudentDirectory(current); }
      catch (error) { loading.replaceWith(el("p", message(error), "status error"), button("Retry", () => openPage(page))); return; }
      loading.remove();
      const allowed = row => current.role === "super_admin" || row.status === "active";
      const fields = [directory.field(allowed), ...spec.fields];
      editor = makeForm(fields, "Save record", line, async data => {
        spec.validate(data);
        await SchoolDB.saveRecord(page, data);
        editor.form.reset();
        await load();
        return "Record saved.";
      });
      if (!editor.inputs.studentId.options.length || editor.inputs.studentId.options.length === 1) {
        area.append(el("p", current.role === "finance"
          ? "No eligible students. Ask the super admin to add students or sync existing students for finance."
          : "No eligible students. Add or restore a student before recording data.", "hint"));
        editor.submit.disabled = true;
      }
      area.append(el("p", "Select a student by name. Saving the same date, exam + subject, or month updates that record.", "hint"), editor.form);
    }
    area.append(line);
    const columns = student ? spec.columns : [col("Student", r => directory.label(r.studentId)), ...spec.columns];
    const actions = student ? null : record => {
      const buttons = [];
      const existing = directory.directory.get(record.studentId);
      if (existing && (current.role === "super_admin" || existing.status === "active")) {
        buttons.push(button("Edit", () => {
          for (const [key, input] of Object.entries(editor.inputs)) input.value = record[key];
          editor.inputs.studentId.focus();
          editor.form.scrollIntoView({ block: "nearest" });
          say(line, "Record loaded for editing.");
        }, "secondary compact"));
      }
      if (current.role === "super_admin") buttons.push(action("Delete", line, async () => {
        if (!window.confirm("Delete this record?")) return;
        await SchoolDB.deleteRecord(page, record.id);
        await load();
        return "Record deleted.";
      }, "danger-outline compact"));
      return buttons.length ? buttons : [el("span", "Read only", "muted")];
    };
    const load = listing(area, page, columns, current, actions, spec.summary);
    void load();
  }

  async function removal(current, initialStudent) {
    const admin = current.role === "super_admin";
    const area = section("Removal requests", admin ? "Review and decide teaching department requests." : "Submit a request to the super admin.");
    const line = statusLine();
    view.append(area);
    const loading = el("p", "Loading school directory…", "loading");
    area.append(loading);
    let directory, staff;
    try {
      const results = await Promise.all([
        getStudentDirectory(current), admin ? SchoolDB.list("users", current) : Promise.resolve([current])
      ]);
      directory = results[0];
      staff = new Map(results[1].map(row => [row.id || row.uid, row.name]));
    } catch (error) {
      loading.replaceWith(el("p", message(error), "status error"), button("Retry", () => openPage("removalRequests", initialStudent)));
      return;
    }
    loading.remove();
    if (!admin) {
      const editor = makeForm([
        directory.field(row => row.status !== "struck_off"), { name: "reason", title: "Reason", maxLength: 300 }
      ], "Submit request", line, async ({ studentId, reason }) => {
        await SchoolDB.requestRemoval(current.uid, studentId, reason);
        editor.form.reset();
        await load();
        return "Removal request submitted.";
      });
      if (initialStudent) editor.inputs.studentId.value = initialStudent;
      if (editor.inputs.studentId.options.length === 1) editor.submit.disabled = true;
      area.append(editor.form);
    }
    area.append(line);
    const columns = [
      col("Student", r => directory.label(r.studentId)), col("Teacher", r => staff.get(r.createdBy) || "Former employee"),
      col("Reason", "reason"), col("Status", r => statusLabel(r.status), { badge: r => r.status }),
      col("Requested", r => r.createdAt?.toDate?.().toLocaleDateString() || "—")
    ];
    const actions = !admin ? null : record => {
      if (record.status !== "pending") return [el("span", "Reviewed", "muted")];
      return [
        action("Approve & strike off", line, async () => {
          if (!window.confirm("Approve this removal request and revoke the student's school access?")) return;
          await SchoolDB.decideRemoval(record, true);
          await load();
          return "Request approved. Student struck off.";
        }, "danger-outline compact"),
        action("Reject", line, async () => {
          await SchoolDB.decideRemoval(record, false);
          await load();
          return "Request rejected.";
        }, "secondary compact")
      ];
    };
    const load = listing(area, "removalRequests", columns, current, actions,
      rows => rows.filter(r => r.status === "pending").length + " pending requests");
    void load();
  }

  const metrics = {
    students: rows => [rows.filter(r => r.status === "active").length, "Active students", rows.length + " total in roster"],
    users: rows => [rows.length, "Staff accounts", "Authorized school users"],
    attendance: rows => [rows.filter(r => r.date === today() && r.state === "present").length, "Present today", rows.filter(r => r.date === today()).length + " recorded today"],
    marks: rows => [rows.length, "Marks recorded", "Exam and subject records"],
    fees: rows => [money(rows.reduce((sum, r) => sum + r.amount - r.paid, 0)), "Fee balance", money(rows.reduce((sum, r) => sum + r.paid, 0)) + " paid"],
    removalRequests: rows => [rows.filter(r => r.status === "pending").length, "Pending requests", rows.length + " total requests"]
  };

  function overview(current, revision) {
    const welcome = el("section", "", "welcome");
    welcome.append(el("p", new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())),
      el("h2", "Welcome, " + (current.name || "user")),
      el("p", current.role === "student" ? "Grade " + current.grade + " · " + statusLabel(current.status) : labels[current.role] + " workspace"));
    view.append(welcome);
    const grid = el("div", "", "metric-grid");
    view.append(grid);
    for (const collection of permitted[current.role].filter(key => key !== "overview")) {
      const card = el("section", "", "metric");
      const name = el("p", titles[collection], "metric-label");
      const value = el("strong", "—", "metric-value");
      const note = el("p", "Loading…", "muted");
      card.append(name, value, note, button("View " + titles[collection].toLowerCase(), () => openPage(collection), "link-button"));
      grid.append(card);
      void SchoolDB.list(collection, current).then(rows => {
        if (viewVersion !== revision) return;
        const [number, description, sub] = metrics[collection](rows);
        value.textContent = number;
        name.textContent = description;
        note.textContent = sub;
      }).catch(error => {
        if (viewVersion !== revision) return;
        note.textContent = message(error);
        note.classList.add("error-text");
      });
    }
    if (current.role === "student" && current.status === "suspended") {
      view.prepend(el("p", "Your enrollment is suspended. You can still view your own school records.", "hint"));
    }
  }

  function openPage(page, initialStudent) {
    if (!account || !permitted[account.role].includes(page)) return;
    const revision = ++viewVersion;
    for (const control of nav.querySelectorAll("button")) {
      if (control.dataset.page === page) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    }
    view.replaceChildren();
    const pageHeading = el("div", "", "page-heading");
    pageHeading.append(el("h1", titles[page]));
    if (page === "overview") pageHeading.append(button("Refresh", () => openPage("overview")));
    view.append(pageHeading);
    if (page === "overview") overview(account, revision);
    else if (page === "students" || page === "users") registry(page, account);
    else if (page === "removalRequests") void removal(account, initialStudent);
    else void academic(page, account);
  }

  function renderDashboard(profile) {
    account = profile;
    const shell = el("div", "", "shell");
    const sidebar = el("aside", "", "sidebar");
    const brand = el("div", "", "brand");
    const logo = el("img");
    logo.src = "./assets/favicon.svg";
    logo.alt = "";
    logo.width = logo.height = 40;
    const brandText = el("div");
    brandText.append(el("strong", "School"), el("span", "Management"));
    brand.append(logo, brandText);
    nav = el("nav", "", "nav");
    nav.setAttribute("aria-label", "School navigation");
    for (const page of permitted[profile.role]) {
      const control = button(titles[page], () => openPage(page), "nav-button");
      control.dataset.page = page;
      nav.append(control);
    }
    sidebar.append(brand, nav);
    const main = el("div", "", "workspace");
    const header = el("header", "", "topbar");
    const accountBox = el("div", "", "account");
    accountBox.append(el("strong", profile.name || "School user"), el("span", labels[profile.role]));
    const line = statusLine();
    signOutButton = action("Log out", line, () => SchoolAuth.signOut(), "secondary", false);
    header.append(accountBox, signOutButton);
    view = el("div", "", "view");
    main.append(header, line, view);
    shell.append(sidebar, main);
    root.replaceChildren(shell);
    root.setAttribute("aria-busy", "false");
    syncLogout();
    openPage("overview");
  }

  function loginLayout() {
    const page = el("div", "", "login-layout");
    const brand = el("aside", "", "login-brand");
    const image = el("img");
    image.src = "./assets/favicon.svg";
    image.alt = "";
    image.width = image.height = 72;
    brand.append(image, el("h1", "School Management"), el("p", "Attendance, academic records and school fees in one place."));
    const card = el("section", "", "login-card");
    page.append(brand, card);
    root.replaceChildren(page);
    root.setAttribute("aria-busy", "false");
    return card;
  }

  function renderLogin() {
    const card = loginLayout();
    card.append(el("h2", "Sign in"), el("p", "Use the account provided by your school.", "muted"));
    const line = statusLine();
    const editor = makeForm([
      { name: "email", title: "School email", type: "email", autocomplete: "username" },
      { name: "password", title: "Password", type: "password", autocomplete: "current-password" }
    ], "Sign in", line, async ({ email, password }) => { await SchoolAuth.signIn(email, password); }, false);
    editor.form.classList.add("login-form");
    const reset = button("Forgot password?", () => {
      void perform(reset, line, async () => {
        const email = editor.inputs.email.value.trim();
        if (!email || !editor.inputs.email.checkValidity()) throw issue("Enter your school email first.");
        await SchoolAuth.reset(email);
        return "If this email has an account, check your inbox for a reset link.";
      });
    }, "link-button");
    card.append(editor.form, reset, line);
  }

  function renderProblem(title, details, user, retry) {
    const card = loginLayout();
    card.append(el("h2", title), el("p", details, "status error"));
    const actions = el("div", "", "form-controls");
    if (retry) actions.append(button("Retry", retry, "primary"));
    if (user) {
      const line = statusLine();
      const control = action("Log out", line, () => SchoolAuth.signOut(), "secondary", false);
      actions.append(control);
      card.append(el("p", user.email || "", "muted"), actions, line);
    } else card.append(actions);
  }

  async function onSession(user) {
    const revision = ++sessionVersion;
    ++viewVersion;
    account = null;
    nav = null;
    view = null;
    signOutButton = null;
    clearTimeout(initialTimer);
    if (!user) { renderLogin(); return; }
    const card = loginLayout();
    card.append(el("h2", "Loading school account"), el("p", "Checking your assigned permissions…", "loading"));
    const timer = setTimeout(() => {
      if (sessionVersion !== revision) return;
      card.append(el("p", "Still waiting for Firestore. Check your internet connection.", "status warning"));
      card.append(button("Log out", () => void SchoolAuth.signOut().catch(() => location.reload())));
    }, 12000);
    try {
      const profile = await SchoolAuth.profile(user);
      if (sessionVersion !== revision) return;
      if (!profile) {
        renderProblem("School access missing", "Ask the school administrator to add your Authentication UID to the correct school collection.", user, () => void onSession(user));
      } else if (profile.revoked) {
        renderProblem("Enrollment unavailable", "This enrollment has been struck off. Contact the school office.", user, () => void onSession(user));
      } else renderDashboard(profile);
    } catch (error) {
      if (sessionVersion === revision) renderProblem("Cannot load school account", message(error), user, () => void onSession(user));
    } finally {
      clearTimeout(timer);
    }
  }

  function updateConnection() { connection.hidden = navigator.onLine; }
  window.addEventListener("online", updateConnection);
  window.addEventListener("offline", updateConnection);
  updateConnection();

  async function start() {
    if (SchoolFirebase.error) {
      renderProblem("Connect to Firebase", SchoolFirebase.error, null, () => location.reload());
      return;
    }
    initialTimer = setTimeout(() => {
      renderProblem("Firebase is taking longer than expected", "Check your internet connection or try opening the deployed website.", null, () => location.reload());
    }, 15000);
    try {
      await SchoolAuth.prepare();
      SchoolAuth.listen(user => void onSession(user), error => {
        clearTimeout(initialTimer);
        renderProblem("Authentication unavailable", message(error), null, () => location.reload());
      });
    } catch (error) {
      clearTimeout(initialTimer);
      renderProblem("Authentication unavailable", message(error), null, () => location.reload());
    }
  }

  void start();
})();
