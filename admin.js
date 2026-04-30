const kpiTotal = document.getElementById("kpiTotal");
const kpiToday = document.getElementById("kpiToday");
const kpiDepts = document.getElementById("kpiDepts");
const deptList = document.getElementById("deptList");
const tableBody = document.getElementById("tableBody");
const refreshBtn = document.getElementById("refreshBtn");
const exportBtn = document.getElementById("exportBtn");
const searchInput = document.getElementById("searchInput");

let allAttendees = [];
let currentStats = null;

function fmtDateTime(iso) {
  if (!iso) return "—";
  const s = iso.includes("T") ? iso : iso.replace(" ", "T") + "Z";
  const d = new Date(s);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("th-TH", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function fmtPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length !== 10) return p;
  return `${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function animateCount(el, target) {
  const start = parseInt(el.textContent, 10) || 0;
  if (start === target) { el.textContent = target; return; }
  const duration = 700;
  const startTime = performance.now();
  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function renderStats(stats) {
  currentStats = stats;
  animateCount(kpiTotal, stats.total || 0);
  animateCount(kpiToday, stats.today || 0);
  animateCount(kpiDepts, (stats.byDepartment || []).length);

  if (!stats.byDepartment || stats.byDepartment.length === 0) {
    deptList.innerHTML = `<div class="empty">— ยังไม่มีข้อมูล —</div>`;
    return;
  }
  const max = Math.max(...stats.byDepartment.map((d) => d.count));
  deptList.innerHTML = stats.byDepartment
    .map((d) => {
      const pct = Math.round((d.count / max) * 100);
      return `
        <div class="dept-row">
          <div class="dept-row__top">
            <span class="dept-row__name">${escapeHtml(d.department)}</span>
            <span class="dept-row__count">${d.count}</span>
          </div>
          <div class="dept-bar"><div class="dept-bar__fill" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join("");
}

function renderTable(attendees) {
  if (!attendees || attendees.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="5" class="empty-row">ยังไม่มีผู้ลงทะเบียน</td></tr>`;
    return;
  }
  tableBody.innerHTML = attendees
    .map(
      (a) => `
      <tr>
        <td class="id-cell">#${String(a.id).padStart(4, "0")}</td>
        <td class="name-cell">${escapeHtml(a.fullName)}</td>
        <td class="phone-cell">${escapeHtml(fmtPhone(a.phone))}</td>
        <td class="dept-cell"><span class="pill">${escapeHtml(a.department)}</span></td>
        <td class="time-cell">${escapeHtml(fmtDateTime(a.createdAt))}</td>
      </tr>`
    )
    .join("");
}

function applySearchFilter() {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    renderTable(allAttendees);
    return;
  }
  const filtered = allAttendees.filter((a) =>
    [a.fullName, a.phone, a.department]
      .some((v) => String(v || "").toLowerCase().includes(q))
  );
  renderTable(filtered);
}

async function refresh() {
  refreshBtn.disabled = true;
  try {
    const [statsRes, listRes] = await Promise.all([
      fetch("/api/stats").then((r) => r.json()),
      fetch("/api/attendees").then((r) => r.json()),
    ]);
    if (statsRes && statsRes.ok) renderStats(statsRes);
    if (listRes && listRes.ok) {
      allAttendees = listRes.attendees || [];
      applySearchFilter();
    }
  } catch (err) {
    console.error("ไม่สามารถโหลดข้อมูลได้", err);
    tableBody.innerHTML = `<tr><td colspan="5" class="empty-row">⚠️ โหลดข้อมูลไม่สำเร็จ — ลองรีเฟรชอีกครั้ง</td></tr>`;
  } finally {
    refreshBtn.disabled = false;
  }
}

function exportCSV() {
  if (!allAttendees.length) {
    alert("ยังไม่มีข้อมูลสำหรับดาวน์โหลด");
    return;
  }
  const header = ["ID", "ชื่อ-นามสกุล", "เบอร์โทรศัพท์", "แผนก", "ลงทะเบียนเมื่อ"];
  const rows = allAttendees.map((a) => [
    a.id,
    a.fullName,
    a.phone,
    a.department,
    fmtDateTime(a.createdAt),
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  // Add UTF-8 BOM so Excel renders Thai correctly
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  a.href = url;
  a.download = `town-hall-attendees-${ts}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

refreshBtn.addEventListener("click", refresh);
exportBtn.addEventListener("click", exportCSV);
searchInput.addEventListener("input", applySearchFilter);

refresh();
setInterval(refresh, 15000);
