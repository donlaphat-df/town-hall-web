import express from "express";
import Database from "better-sqlite3";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "data.db");

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS attendees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_attendees_phone ON attendees(phone);
  CREATE INDEX IF NOT EXISTS idx_attendees_dept ON attendees(department);
`);

const insertAttendee = db.prepare(`
  INSERT INTO attendees (full_name, phone, department)
  VALUES (@fullName, @phone, @department)
`);

const findByPhone = db.prepare(`
  SELECT id, full_name AS fullName, department, created_at AS createdAt
  FROM attendees WHERE phone = ?
`);

const listAttendees = db.prepare(`
  SELECT id, full_name AS fullName, phone, department, created_at AS createdAt
  FROM attendees ORDER BY id DESC
`);

const countAll = db.prepare(`SELECT COUNT(*) AS total FROM attendees`);
const countByDept = db.prepare(`
  SELECT department, COUNT(*) AS count
  FROM attendees GROUP BY department ORDER BY count DESC
`);
const countToday = db.prepare(`
  SELECT COUNT(*) AS count FROM attendees
  WHERE date(created_at, 'localtime') = date('now', 'localtime')
`);

const DEPARTMENTS = [
  "ฝ่ายบริหาร",
  "ฝ่ายขาย",
  "ฝ่ายการตลาด",
  "ฝ่ายบุคคล",
  "ฝ่ายบัญชีและการเงิน",
  "ฝ่ายเทคโนโลยีสารสนเทศ",
  "ฝ่ายปฏิบัติการ",
  "ฝ่ายวิศวกรรม",
  "ฝ่ายผลิตภัณฑ์",
  "ฝ่ายลูกค้าสัมพันธ์",
  "ฝ่ายจัดซื้อ",
  "อื่นๆ",
];

const app = express();
app.use(express.json({ limit: "16kb" }));
app.use(express.static(__dirname, { extensions: ["html"] }));

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("66") && digits.length === 11) return "0" + digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) return digits;
  if (digits.length === 9) return "0" + digits;
  return digits;
}

function validate(body) {
  const errors = {};
  const { fullName, phone, department } = body || {};

  if (!fullName || typeof fullName !== "string" || fullName.trim().length < 2)
    errors.fullName = "กรุณากรอกชื่อ-นามสกุล";

  const normalized = normalizePhone(phone);
  if (!phone || !/^0[6-9]\d{8}$/.test(normalized))
    errors.phone = "เบอร์โทรไม่ถูกต้อง (ขึ้นต้นด้วย 06, 08 หรือ 09 และมี 10 หลัก)";

  if (!department || !DEPARTMENTS.includes(department))
    errors.department = "กรุณาเลือกแผนก";

  return { errors, normalized };
}

app.get("/api/departments", (_req, res) => {
  res.json({ ok: true, departments: DEPARTMENTS });
});

app.post("/api/register", (req, res) => {
  const { errors, normalized } = validate(req.body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ ok: false, errors });
  }

  const fullName = req.body.fullName.trim();
  const department = req.body.department;

  const existing = findByPhone.get(normalized);
  if (existing) {
    return res.status(409).json({
      ok: false,
      errors: {
        phone: `เบอร์นี้ลงทะเบียนแล้วในชื่อ "${existing.fullName}" (${existing.department})`,
      },
      duplicate: true,
    });
  }

  try {
    const result = insertAttendee.run({ fullName, phone: normalized, department });
    return res.status(201).json({
      ok: true,
      attendee: { id: result.lastInsertRowid, fullName, phone: normalized, department },
    });
  } catch (err) {
    if (err && err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res
        .status(409)
        .json({ ok: false, errors: { phone: "เบอร์นี้ลงทะเบียนแล้ว" }, duplicate: true });
    }
    console.error("register error:", err);
    return res
      .status(500)
      .json({ ok: false, errors: { _: "เซิร์ฟเวอร์ขัดข้อง โปรดลองใหม่" } });
  }
});

app.get("/api/stats", (_req, res) => {
  const total = countAll.get().total;
  const today = countToday.get().count;
  const byDepartment = countByDept.all();
  res.json({ ok: true, total, today, byDepartment });
});

app.get("/api/attendees", (_req, res) => {
  res.json({ ok: true, attendees: listAttendees.all() });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`🌿 Town Hall Registration running at http://localhost:${PORT}`);
  console.log(`   Admin dashboard: http://localhost:${PORT}/admin`);
});
