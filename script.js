const form = document.getElementById("registerForm");
const submitBtn = form.querySelector(".btn-primary");
const departmentSelect = form.elements.department;

const successModal = document.getElementById("successModal");
const dupModal = document.getElementById("dupModal");
const successName = document.getElementById("successName");
const successDept = document.getElementById("successDept");
const successPhone = document.getElementById("successPhone");
const successId = document.getElementById("successId");
const dupMessage = document.getElementById("dupMessage");
const closeSuccessBtn = document.getElementById("closeSuccess");
const closeDupBtn = document.getElementById("closeDup");
const confettiCanvas = document.getElementById("confettiCanvas");

/* ---------- Load departments ---------- */
async function loadDepartments() {
  try {
    const res = await fetch("/api/departments");
    const data = await res.json();
    if (data.ok && Array.isArray(data.departments)) {
      data.departments.forEach((dept) => {
        const opt = document.createElement("option");
        opt.value = dept;
        opt.textContent = dept;
        departmentSelect.appendChild(opt);
      });
    }
  } catch (err) {
    console.error("ไม่สามารถโหลดรายชื่อแผนกได้", err);
  }
}
loadDepartments();

/* ---------- Phone formatting ---------- */
const phoneInput = form.elements.phone;
phoneInput.addEventListener("input", () => {
  const digits = phoneInput.value.replace(/\D/g, "").slice(0, 10);
  let formatted = digits;
  if (digits.length > 6)      formatted = `${digits.slice(0,3)} ${digits.slice(3,6)} ${digits.slice(6)}`;
  else if (digits.length > 3) formatted = `${digits.slice(0,3)} ${digits.slice(3)}`;
  phoneInput.value = formatted;
});

/* ---------- Validation ---------- */
const validators = {
  phone: (v) => {
    const raw = v.replace(/\D/g, "");
    if (!raw) return "กรุณากรอกเบอร์โทรศัพท์";
    if (!/^0[6-9]\d{8}$/.test(raw))
      return "เบอร์ไทยต้องมี 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09";
    return "";
  },
  fullName: (v) => {
    if (!v.trim()) return "กรุณากรอกชื่อ-นามสกุล";
    if (v.trim().length < 2) return "ชื่อสั้นเกินไป";
    return "";
  },
  department: (v) => {
    if (!v) return "กรุณาเลือกแผนก";
    return "";
  },
};

function setError(name, message) {
  const errorEl = form.querySelector(`[data-error-for="${name}"]`);
  const input = form.elements[name];
  if (errorEl) errorEl.textContent = message;
  if (input) input.classList.toggle("invalid", Boolean(message));
}

function clearAllErrors() {
  Object.keys(validators).forEach((name) => setError(name, ""));
}

function validateField(name) {
  const fn = validators[name];
  if (!fn) return "";
  const value = form.elements[name].value;
  const message = fn(value);
  setError(name, message);
  return message;
}

Object.keys(validators).forEach((name) => {
  const input = form.elements[name];
  if (!input) return;
  const event = input.tagName === "SELECT" ? "change" : "blur";
  input.addEventListener(event, () => validateField(name));
  input.addEventListener("input", () => {
    const errorEl = form.querySelector(`[data-error-for="${name}"]`);
    if (errorEl && errorEl.textContent) validateField(name);
  });
});

/* ---------- Submit ---------- */
function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.querySelector("span").textContent = loading
    ? "กำลังบันทึก..."
    : "เช็คอินเข้างาน";
}

async function submitToBackend(payload) {
  const res = await fetch("/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearAllErrors();

  const errors = Object.keys(validators).map(validateField).filter(Boolean);
  if (errors.length > 0) {
    const firstInvalid = form.querySelector(".invalid");
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  const payload = {
    fullName: form.elements.fullName.value.trim(),
    phone: form.elements.phone.value,
    department: form.elements.department.value,
  };

  setLoading(true);
  try {
    const { status, data } = await submitToBackend(payload);

    if (status >= 200 && status < 300 && data.ok) {
      const a = data.attendee;
      successName.textContent = a.fullName;
      successDept.textContent = a.department;
      successPhone.textContent = a.phone;
      successId.textContent = "#" + String(a.id).padStart(4, "0");
      openSuccessModal();
      form.reset();
      return;
    }

    if (data && data.duplicate) {
      const msg = (data.errors && data.errors.phone) || "เบอร์นี้ลงทะเบียนแล้ว";
      dupMessage.textContent = msg;
      openDupModal();
      return;
    }

    if (data && data.errors) {
      Object.entries(data.errors).forEach(([name, msg]) => {
        if (name === "_") alert(msg);
        else setError(name, msg);
      });
      const firstInvalid = form.querySelector(".invalid");
      if (firstInvalid) firstInvalid.focus();
    } else {
      alert("เกิดข้อผิดพลาด โปรดลองใหม่");
    }
  } catch (err) {
    console.error(err);
    alert("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — รัน `npm start` แล้วลองใหม่");
  } finally {
    setLoading(false);
  }
});

/* ---------- Modals ---------- */
function openSuccessModal() {
  successModal.hidden = false;
  successModal.setAttribute("aria-hidden", "false");
  startConfetti();
}
function closeSuccessModal() {
  successModal.hidden = true;
  successModal.setAttribute("aria-hidden", "true");
  stopConfetti();
}
function openDupModal() {
  dupModal.hidden = false;
  dupModal.setAttribute("aria-hidden", "false");
}
function closeDupModal() {
  dupModal.hidden = true;
  dupModal.setAttribute("aria-hidden", "true");
}

closeSuccessBtn.addEventListener("click", closeSuccessModal);
closeDupBtn.addEventListener("click", closeDupModal);
successModal.addEventListener("click", (e) => {
  if (e.target.classList.contains("modal__backdrop")) closeSuccessModal();
});
dupModal.addEventListener("click", (e) => {
  if (e.target.classList.contains("modal__backdrop")) closeDupModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!successModal.hidden) closeSuccessModal();
    if (!dupModal.hidden)     closeDupModal();
  }
});

/* ---------- Cute confetti effect ---------- */
const ctx = confettiCanvas.getContext("2d");
let confettiRunning = false;
let particles = [];
let confettiRAF = null;
let confettiStart = 0;

const PARTICLE_EMOJIS = ["🌿", "🍃", "🌾", "🌻", "🌼", "🍂", "✨", "🤎"];
const PARTICLE_COLORS = ["#b86b4a", "#8a9a7b", "#d4a574", "#8c7a4f", "#c19a6b", "#9a4f33"];

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  confettiCanvas.width = window.innerWidth * dpr;
  confettiCanvas.height = window.innerHeight * dpr;
  confettiCanvas.style.width = window.innerWidth + "px";
  confettiCanvas.style.height = window.innerHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", () => { if (confettiRunning) resizeCanvas(); });

function spawnBurst(count) {
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  for (let i = 0; i < count; i++) {
    const isEmoji = Math.random() < 0.55;
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * 7;
    particles.push({
      x: cx + (Math.random() - 0.5) * 40,
      y: cy + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      gravity: 0.18 + Math.random() * 0.08,
      drag: 0.992,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      life: 0,
      maxLife: 120 + Math.random() * 80,
      isEmoji,
      emoji: PARTICLE_EMOJIS[Math.floor(Math.random() * PARTICLE_EMOJIS.length)],
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      size: isEmoji ? 22 + Math.random() * 14 : 7 + Math.random() * 6,
    });
  }
}

function spawnTopFall() {
  for (let i = 0; i < 3; i++) {
    particles.push({
      x: Math.random() * window.innerWidth,
      y: -30,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 1.5 + Math.random() * 2,
      gravity: 0.04,
      drag: 1,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.08,
      life: 0,
      maxLife: 220,
      isEmoji: true,
      emoji: PARTICLE_EMOJIS[Math.floor(Math.random() * PARTICLE_EMOJIS.length)],
      size: 24 + Math.random() * 14,
      sway: Math.random() * Math.PI * 2,
    });
  }
}

function tick(ts) {
  if (!confettiRunning) return;
  if (!confettiStart) confettiStart = ts;
  const elapsed = ts - confettiStart;

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (elapsed < 2400) spawnTopFall();

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life++;
    p.vy += p.gravity;
    p.vx *= p.drag;
    if (p.sway !== undefined) {
      p.sway += 0.04;
      p.x += Math.sin(p.sway) * 0.7;
    }
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vrot;

    const fade = Math.max(0, 1 - p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.isEmoji) {
      ctx.font = `${p.size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.emoji, 0, 0);
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.45);
    }
    ctx.restore();

    if (p.life >= p.maxLife || p.y > window.innerHeight + 60) {
      particles.splice(i, 1);
    }
  }

  if (elapsed > 4500 && particles.length === 0) {
    stopConfetti();
    return;
  }
  confettiRAF = requestAnimationFrame(tick);
}

function startConfetti() {
  if (confettiRunning) return;
  confettiRunning = true;
  resizeCanvas();
  particles = [];
  confettiStart = 0;
  spawnBurst(70);
  setTimeout(() => spawnBurst(40), 250);
  setTimeout(() => spawnBurst(30), 600);
  confettiRAF = requestAnimationFrame(tick);
}

function stopConfetti() {
  confettiRunning = false;
  if (confettiRAF) cancelAnimationFrame(confettiRAF);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = [];
}
