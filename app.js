const els = {
  rootSelect: document.querySelector("#rootSelect"),
  targetInput: document.querySelector("#targetInput"),
  dyadBtn: document.querySelector("#dyadBtn"),
  triadBtn: document.querySelector("#triadBtn"),
  slotGrid: document.querySelector("#slotGrid"),
  generateBtn: document.querySelector("#generateBtn"),
  completeBtn: document.querySelector("#completeBtn"),
  auditionChordBtn: document.querySelector("#auditionChordBtn"),
  auditionTargetBtn: document.querySelector("#auditionTargetBtn"),
  copyBtn: document.querySelector("#copyBtn"),
  clearBtn: document.querySelector("#clearBtn"),
  resultText: document.querySelector("#resultText"),
  templateList: document.querySelector("#templateList"),
  pitchCanvas: document.querySelector("#pitchCanvas"),
};

let mode = "triad";
let audioContext = null;

function slotCount() {
  return mode === "dyad" ? 2 : 3;
}

function readTarget() {
  const value = Number(els.targetInput.value);
  return Number.isFinite(value) ? Math.round(value) : 0;
}

function readSlots() {
  return Array.from(els.slotGrid.querySelectorAll("input")).map((input) => input.value.trim());
}

function parseSlotValue(value) {
  if (value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

function readFilledNotes() {
  return readSlots().map(parseSlotValue).filter((value) => value !== null);
}

function readCompleteNotes() {
  const notes = readSlots().map(parseSlotValue);
  return notes.every((value) => value !== null) ? notes : null;
}

function writeSlots(notes) {
  Array.from(els.slotGrid.querySelectorAll("input")).forEach((input, index) => {
    input.value = notes[index] ?? "";
  });
}

function renderSlots() {
  els.slotGrid.innerHTML = "";
  els.slotGrid.style.gridTemplateColumns = `repeat(${slotCount()}, minmax(88px, 1fr))`;
  for (let index = 0; index < slotCount(); index += 1) {
    const label = document.createElement("label");
    label.className = "slot-field";
    label.textContent = `音 ${index + 1}`;
    const input = document.createElement("input");
    input.type = "number";
    input.step = "1";
    input.inputMode = "numeric";
    input.addEventListener("input", updateFromFilledSlots);
    label.append(input);
    els.slotGrid.append(label);
  }
}

function renderTemplates() {
  els.templateList.innerHTML = "";
  ChordCore.templatesFor(mode).forEach((template) => {
    const item = document.createElement("div");
    item.className = "template-chip";
    const label = document.createElement("strong");
    label.textContent = template.label;
    const detail = document.createElement("span");
    detail.textContent = template.offsets.join("  ");
    item.append(label, detail);
    els.templateList.append(item);
  });
}

function setMode(nextMode) {
  mode = nextMode;
  els.dyadBtn.classList.toggle("active", mode === "dyad");
  els.triadBtn.classList.toggle("active", mode === "triad");
  renderSlots();
  renderTemplates();
  setResult("");
  drawPitchMap([]);
}

function setResult(text, isError = false) {
  els.resultText.textContent = text;
  els.resultText.classList.toggle("is-error", isError);
}

function generateChord() {
  const target = readTarget();
  const result = ChordCore.randomChord(target, mode);
  writeSlots(result.notes);
  showResult(result);
}

function completeChord() {
  const target = readTarget();
  const result = ChordCore.completeChord(target, mode, readSlots());
  writeSlots(result.notes);
  showResult(result);
}

function updateFromFilledSlots() {
  const target = readTarget();
  const slots = readSlots();
  const filledCount = slots.filter(Boolean).length;
  if (filledCount === slotCount()) {
    const result = ChordCore.analyzeChord(target, mode, slots);
    if (result) showResult({ ...result, notes: slots.map(Number), match: "nearest" });
    return;
  }
  drawPitchMap(readFilledNotes());
}

function showResult(result) {
  const target = readTarget();
  setResult(ChordCore.describe(result, target));
  drawPitchMap(result.notes);
}

function noteToFrequency(note) {
  const match = note.match(/^([A-G])(#|b)?(-?\d+)$/);
  if (!match) return 261.625565;
  const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  const midi = (Number(match[3]) + 1) * 12 + semitones[match[1]] + accidental;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

async function ensureAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!audioContext) audioContext = new AudioContextClass();
  if (audioContext.state === "suspended") await audioContext.resume();
}

function playStep(step, startTime, duration, level) {
  const frequency = noteToFrequency(els.rootSelect.value) * Math.pow(2, step / ChordCore.EDO);
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(frequency, startTime);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(level, startTime + 0.012);
  gain.gain.setValueAtTime(level, startTime + duration * 0.74);
  gain.gain.linearRampToValueAtTime(0, startTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.02);
}

async function auditionSteps(steps) {
  await ensureAudio();
  const start = audioContext.currentTime + 0.04;
  const level = Math.min(0.2, 0.32 / Math.sqrt(steps.length));
  steps.forEach((step) => playStep(step, start, 1.25, level));
}

function auditionChord() {
  const notes = readCompleteNotes();
  if (!notes) {
    setResult("???????????", true);
    return;
  }
  auditionSteps(notes);
  drawPitchMap(notes);
}

function auditionTarget() {
  const target = readTarget();
  auditionSteps([target]);
  drawPitchMap([target]);
}

async function copyChord() {
  const notes = readCompleteNotes();
  if (!notes) {
    setResult("???????????", true);
    return;
  }
  const text = ChordCore.chordText(notes);
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  } else {
    fallbackCopy(text);
  }
  setResult(`???: ${text}`);
}

function fallbackCopy(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function clearSlots() {
  writeSlots([]);
  setResult("");
  drawPitchMap([]);
}

function drawPitchMap(notes) {
  const canvas = els.pitchCanvas;
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * scale));
  canvas.height = Math.max(1, Math.round(rect.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  const target = readTarget();
  const min = Math.min(target - 8, ...notes) - 4;
  const max = Math.max(target + 60, ...notes) + 4;
  const xFor = (step) => 24 + ((step - min) / Math.max(1, max - min)) * (width - 48);
  ctx.strokeStyle = "#d6d9df";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(24, height - 42);
  ctx.lineTo(width - 24, height - 42);
  ctx.stroke();
  for (let step = Math.ceil(min / 10) * 10; step <= max; step += 10) {
    const x = xFor(step);
    ctx.strokeStyle = "#eceff3";
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x, height - 34);
    ctx.stroke();
    ctx.fillStyle = "#66707d";
    ctx.font = "12px Segoe UI, Arial";
    ctx.fillText(String(step), x - 8, height - 16);
  }
  drawMarker(ctx, xFor(target), 42, "#2459a6", `目标 ${target}`);
  notes.forEach((note, index) => {
    drawMarker(ctx, xFor(note), 92 + (index % 2) * 28, index % 2 ? "#a56b10" : "#3f7545", String(note));
  });
}

function drawMarker(ctx, x, y, color, label) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20242a";
  ctx.font = "13px Segoe UI, Arial";
  ctx.fillText(label, x + 10, y + 4);
}

function bindEvents() {
  els.dyadBtn.addEventListener("click", () => setMode("dyad"));
  els.triadBtn.addEventListener("click", () => setMode("triad"));
  els.generateBtn.addEventListener("click", generateChord);
  els.completeBtn.addEventListener("click", completeChord);
  els.auditionChordBtn.addEventListener("click", auditionChord);
  els.auditionTargetBtn.addEventListener("click", auditionTarget);
  els.copyBtn.addEventListener("click", copyChord);
  els.clearBtn.addEventListener("click", clearSlots);
  els.targetInput.addEventListener("input", () => drawPitchMap(readFilledNotes()));
  window.addEventListener("resize", () => drawPitchMap(readFilledNotes()));
}

bindEvents();
setMode("triad");
generateChord();
