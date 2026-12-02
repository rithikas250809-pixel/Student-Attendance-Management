"use strict";

const STUDENTS_KEY = "classtrack.students.v1";
const ATTENDANCE_KEY = "classtrack.attendance.v1";

const studentList = document.getElementById("student-list");
const attendanceDate = document.getElementById("attendance-date");
const studentForm = document.getElementById("student-form");
const formMessage = document.getElementById("form-message");
const emptyState = document.getElementById("empty-state");
const reportPanel = document.getElementById("report-panel");

let students = loadFromStorage(STUDENTS_KEY, []);
let attendance = loadFromStorage(ATTENDANCE_KEY, {});

function loadFromStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch (error) {
    console.error(`Unable to load ${key} from LocalStorage.`, error);
    return fallback;
  }
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Unable to save ${key} to LocalStorage.`, error);
    formMessage.textContent = "Could not save your changes. Check this browser's storage settings.";
    return false;
  }
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
  if (!dateString) return "No date selected";
  return new Date(`${dateString}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function createStatusCell(status, studentId) {
  if (!studentId && (status === "Present" || status === "Absent")) {
    const className = status.toLowerCase();
    return `<span class="status-pill ${className}"><span class="status-dot ${className === "present" ? "green-dot" : "orange-dot"}"></span>${status}</span>`;
  }

  if (!studentId) return '<span class="status-pill unmarked">Not marked</span>';

  return `<div class="attendance-actions" role="group" aria-label="Attendance status">
    <button class="status-button${status === "Present" ? " selected present" : ""}" type="button" data-student-id="${escapeHtml(studentId)}" data-status="Present" aria-pressed="${status === "Present"}">Present</button>
    <button class="status-button${status === "Absent" ? " selected absent" : ""}" type="button" data-student-id="${escapeHtml(studentId)}" data-status="Absent" aria-pressed="${status === "Absent"}">Absent</button>
  </div>`;
}

function getDailyAttendanceSummary(selectedDate) {
  const dailyRecords = attendance[selectedDate] || {};
  const markedStatuses = students
    .map((student) => dailyRecords[student.id])
    .filter((status) => status === "Present" || status === "Absent");
  const presentCount = markedStatuses.filter((status) => status === "Present").length;
  const absentCount = markedStatuses.filter((status) => status === "Absent").length;

  return {
    presentCount,
    absentCount,
    unmarkedCount: students.length - markedStatuses.length,
    rate: students.length ? Math.round((presentCount / students.length) * 100) : 0
  };
}

function createStudentRow(student, selectedDate, reportMode) {
  const status = attendance[selectedDate] && attendance[selectedDate][student.id];
  const initials = student.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();

  return `<tr>
    <td><div class="student-cell"><span class="avatar" aria-hidden="true">${escapeHtml(initials || "?")}</span><span class="student-name">${escapeHtml(student.name)}</span></div></td>
    <td class="roll-number">${escapeHtml(student.roll)}</td>
    <td>${reportMode ? createStatusCell(status) : createStatusCell(status, student.id)}</td>
  </tr>`;
}

function render() {
  const selectedDate = attendanceDate.value;
  const summary = getDailyAttendanceSummary(selectedDate);

  document.getElementById("student-count").textContent = String(students.length);
  document.getElementById("present-count").textContent = String(summary.presentCount);
  document.getElementById("absent-count").textContent = String(summary.absentCount);
  document.getElementById("daily-rate").textContent = String(summary.rate);
  document.getElementById("register-count").textContent = `${students.length} ${students.length === 1 ? "student" : "students"}`;
  studentList.innerHTML = students.map((student) => createStudentRow(student, selectedDate, false)).join("");
  emptyState.hidden = students.length > 0;

  if (!reportPanel.hidden) renderReport();
}

function markAttendance(studentId, status) {
  const nextAttendance = { ...attendance };
  nextAttendance[attendanceDate.value] = { ...(attendance[attendanceDate.value] || {}), [studentId]: status };
  if (!saveToStorage(ATTENDANCE_KEY, nextAttendance)) return;
  attendance = nextAttendance;
  formMessage.textContent = "";
  render();
}

function renderReport() {
  const selectedDate = attendanceDate.value;
  const summary = getDailyAttendanceSummary(selectedDate);

  document.getElementById("report-date").textContent = formatDate(selectedDate);
  document.getElementById("report-summary").textContent =
    `${summary.presentCount} present, ${summary.absentCount} absent, and ${summary.unmarkedCount} not marked out of ${students.length} students. Class attendance: ${summary.rate}%.`;
  document.getElementById("report-list").innerHTML = students.map((student) => createStudentRow(student, selectedDate, true)).join("");
}

studentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formMessage.textContent = "";

  const nameInput = document.getElementById("student-name");
  const rollInput = document.getElementById("student-roll");
  const name = nameInput.value.trim();
  const roll = rollInput.value.trim();

  if (!name || !roll) {
    formMessage.textContent = "Enter both a student name and roll number.";
    return;
  }

  if (students.some((student) => student.roll.toLocaleLowerCase() === roll.toLocaleLowerCase())) {
    formMessage.textContent = "That roll number is already in your class.";
    rollInput.focus();
    return;
  }

  const student = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
    name,
    roll
  };
  const nextStudents = [...students, student];
  if (!saveToStorage(STUDENTS_KEY, nextStudents)) return;

  students = nextStudents;
  studentForm.reset();
  nameInput.focus();
  render();
});

studentList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-student-id][data-status]");
  if (button) markAttendance(button.dataset.studentId, button.dataset.status);
});

attendanceDate.addEventListener("change", () => {
  formMessage.textContent = "";
  render();
});

document.getElementById("generate-report").addEventListener("click", () => {
  reportPanel.hidden = false;
  renderReport();
  reportPanel.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById("print-report").addEventListener("click", () => window.print());

function focusStudentForm() {
  document.getElementById("student-name").focus();
}

document.getElementById("add-student-shortcut").addEventListener("click", focusStudentForm);
document.getElementById("empty-add-button").addEventListener("click", focusStudentForm);

attendanceDate.value = getLocalDateString(new Date());
document.getElementById("today-label").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric"
});
render();