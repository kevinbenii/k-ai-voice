// K-AI voice site
// Live neural background, HUD orb, clap-to-wake demo, spoken sample answers,
// session log and a keyboard command palette.
// Security notes: no innerHTML anywhere (the page enforces Trusted Types),
// no third-party code, and the only network request is the Open-Meteo weather API.

// Refuse to render inside someone else's frame (clickjacking defense;
// GitHub Pages can't send a frame-ancestors header).
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
  try { window.top.location = window.self.location.href; } catch { /* cross-origin */ }
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

// ---------- motion preference ----------
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
let reduceMotion = motionQuery.matches || localStorage.getItem("kai-motion") === "off";
function applyMotion() {
  document.documentElement.classList.toggle("reduce-motion", reduceMotion);
}
applyMotion();
motionQuery.addEventListener("change", (e) => { reduceMotion = e.matches; applyMotion(); });

// ---------- navigation ----------
const navToggle = $(".nav-toggle");
const navList = $("#nav-list");
navToggle?.addEventListener("click", () => {
  const open = navList.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});
$$("#nav-list a").forEach((a) => a.addEventListener("click", () => {
  navList.classList.remove("open");
  navToggle?.setAttribute("aria-expanded", "false");
}));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && navList?.classList.contains("open")) {
    navList.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.focus();
  }
});

// ---------- neural background ----------
(function neural() {
  const c = $("#neural");
  if (!c) return;
  const g = c.getContext("2d");
  let w, h, dpr, nodes = [], running = true;
  const mouse = { x: -9999, y: -9999 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = c.width = innerWidth * dpr;
    h = c.height = innerHeight * dpr;
    const count = Math.round(Math.min(90, (innerWidth * innerHeight) / 16000));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.25 * dpr, vy: (Math.random() - 0.5) * 0.25 * dpr,
      gold: Math.random() < 0.18,
    }));
    if (reduceMotion) frame(true);
  }

  function frame(once) {
    g.clearRect(0, 0, w, h);
    const link = 140 * dpr;
    for (const n of nodes) {
      if (!reduceMotion) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
        const dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.hypot(dx, dy);
        if (d < 180 * dpr && d > 1) { n.x += (dx / d) * 0.25 * dpr; n.y += (dy / d) * 0.25 * dpr; }
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < link) {
          g.strokeStyle = `rgba(${a.gold || b.gold ? "212,175,55" : "163,17,30"},${(1 - d / link) * 0.35})`;
          g.lineWidth = dpr * 0.8;
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        }
      }
    }
    for (const n of nodes) {
      g.fillStyle = n.gold ? "rgba(212,175,55,0.9)" : "rgba(255,90,102,0.75)";
      g.beginPath(); g.arc(n.x, n.y, (n.gold ? 1.8 : 1.3) * dpr, 0, Math.PI * 2); g.fill();
    }
    if (!once && running && !reduceMotion) requestAnimationFrame(() => frame());
  }

  addEventListener("resize", resize);
  addEventListener("pointermove", (e) => { mouse.x = e.clientX * dpr; mouse.y = e.clientY * dpr; }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    running = !document.hidden;
    if (running && !reduceMotion) requestAnimationFrame(() => frame());
  });
  resize();
  if (!reduceMotion) requestAnimationFrame(() => frame());
  window.kaiRedrawNeural = () => { if (reduceMotion) frame(true); else requestAnimationFrame(() => frame()); };
})();

// ---------- telemetry clock ----------
const clockEl = $("#t-clock");
function tick() {
  if (clockEl) clockEl.textContent = new Date().toLocaleTimeString("en-US", { hour12: false });
}
tick();
setInterval(tick, 1000);

// ---------- weather (Columbia, SC) ----------
const SKY = {
  0: "clear skies", 1: "mostly clear skies", 2: "partly cloudy skies", 3: "overcast skies",
  45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "drizzle", 61: "light rain",
  63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers",
  81: "rain showers", 82: "heavy rain showers", 95: "thunderstorms", 96: "thunderstorms", 99: "thunderstorms",
};
let weather = null;
const weatherReady = fetch(
  "https://api.open-meteo.com/v1/forecast?latitude=34.0007&longitude=-81.0348" +
  "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min" +
  "&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=1",
  { credentials: "omit", referrerPolicy: "no-referrer" })
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((j) => {
    const temp = Number(j?.current?.temperature_2m);
    if (!Number.isFinite(temp)) throw new Error("bad data");
    weather = {
      temp: Math.round(temp),
      sky: SKY[j.current.weather_code] || "mixed skies",
      high: Math.round(Number(j.daily.temperature_2m_max[0])),
      low: Math.round(Number(j.daily.temperature_2m_min[0])),
    };
    $("#t-weather").textContent = `${weather.temp}°F`;
  })
  .catch(() => { $("#t-weather").textContent = "offline"; });

const weatherLine = () => weather
  ? `It's ${weather.temp} degrees with ${weather.sky} in Columbia, with a high of ${weather.high} and a low of ${weather.low}.`
  : "I couldn't reach the weather service just now.";

// ---------- orb ----------
const orb = $("#orb");
const octx = orb?.getContext("2d");
const caption = $("#caption");
const stateLabel = $("#state-label");
let state = "asleep";
let stateStart = performance.now();
let micLevel = 0;

function setState(next, text) {
  state = next;
  stateStart = performance.now();
  if (stateLabel) stateLabel.textContent = `State: ${next}`;
  if (text && caption) caption.textContent = text;
  if (reduceMotion) drawOrb(performance.now(), true);
}

function ring(r, stroke, width, a0 = 0, a1 = Math.PI * 2) {
  octx.beginPath(); octx.arc(240, 240, r, a0, a1);
  octx.strokeStyle = stroke; octx.lineWidth = width; octx.stroke();
}
function disc(r, fill, stroke, width) {
  octx.beginPath(); octx.arc(240, 240, r, 0, Math.PI * 2);
  octx.fillStyle = fill; octx.fill();
  if (stroke) { octx.strokeStyle = stroke; octx.lineWidth = width; octx.stroke(); }
}

function drawOrb(now, once) {
  if (!octx) return;
  const t = (now - stateStart) / 1000;
  const spin = reduceMotion ? 0 : now / 1000;
  const base = 104 + micLevel * 30;
  octx.clearRect(0, 0, 480, 480);
  octx.save();

  // HUD scale ring with ticks
  octx.lineCap = "butt";
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2 + spin * 0.08;
    const long = i % 6 === 0;
    const r1 = 196, r2 = long ? 182 : 189;
    octx.strokeStyle = long ? "rgba(212,175,55,0.7)" : "rgba(255,255,255,0.16)";
    octx.lineWidth = long ? 2 : 1;
    octx.beginPath();
    octx.moveTo(240 + Math.cos(a) * r1, 240 + Math.sin(a) * r1);
    octx.lineTo(240 + Math.cos(a) * r2, 240 + Math.sin(a) * r2);
    octx.stroke();
  }
  // counter-rotating arcs
  ring(168, "rgba(163,17,30,0.55)", 2, -spin * 0.4, -spin * 0.4 + 1.2);
  ring(168, "rgba(163,17,30,0.55)", 2, -spin * 0.4 + Math.PI, -spin * 0.4 + Math.PI + 1.2);
  ring(154, "rgba(212,175,55,0.25)", 1);

  if (state === "asleep") {
    const k = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now / 700);
    octx.shadowColor = "rgba(163,17,30,0.6)"; octx.shadowBlur = 30 + 25 * k;
    disc(base - 8 + 6 * k, "#2a0005", "#73000a", 3);
  } else if (state === "listening") {
    for (let i = 0; i < 3; i++) {
      const ph = reduceMotion ? i / 3 : (t * 0.9 + i / 3) % 1;
      ring(base + 10 + ph * 60, `rgba(255,90,102,${1 - ph})`, 5 * (1 - ph) + 1);
    }
    octx.shadowColor = "#ff5a66"; octx.shadowBlur = 45;
    disc(base, "#73000a", "#f5f2f2", 3);
  } else if (state === "thinking") {
    octx.shadowColor = "rgba(212,175,55,0.55)"; octx.shadowBlur = 30;
    disc(base, "#140a0c", "#73000a", 4);
    octx.shadowBlur = 0; octx.lineCap = "round";
    const a = reduceMotion ? 0 : t * 2 * Math.PI;
    ring(base + 18, "#d4af37", 7, a, a + 1.6);
    ring(base + 18, "#f5f2f2", 3, a + Math.PI, a + Math.PI + 1.6);
  } else {
    const k = reduceMotion ? 0.5 : Math.abs(Math.sin(t * 7)) * 0.6 + Math.abs(Math.sin(t * 11.3)) * 0.4;
    ring(base + 12 + 22 * k, "rgba(245,242,242,0.85)", 3);
    ring(base + 32 + 30 * k, "rgba(212,175,55,0.4)", 2);
    octx.shadowColor = "#ff5a66"; octx.shadowBlur = 55;
    disc(base, "#73000a", "#f5f2f2", 3);
  }

  octx.shadowBlur = 0;
  octx.fillStyle = "#f5f2f2";
  octx.font = "700 40px 'Space Grotesk', 'Segoe UI', sans-serif";
  octx.textAlign = "center"; octx.textBaseline = "middle";
  octx.fillText("K·AI", 240, 242);
  octx.restore();
  if (!once && !reduceMotion) requestAnimationFrame((n) => drawOrb(n));
}
if (document.fonts) document.fonts.ready.then(() => drawOrb(performance.now(), reduceMotion));
requestAnimationFrame((n) => drawOrb(n, reduceMotion));

// ---------- voice ----------
let voice = null;
function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang?.startsWith("en-US"));
  voice =
    voices.find((v) => /Andrew|Brian|Guy|Christopher|Davis/i.test(v.name) && /Natural|Online/i.test(v.name)) ||
    voices.find((v) => /Google US English/i.test(v.name)) ||
    voices.find((v) => /David|Mark|Guy/i.test(v.name)) ||
    voices[0] || null;
}
if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.addEventListener("voiceschanged", pickVoice);
}

function speak(text) {
  return new Promise((resolve) => {
    setState("speaking", text);
    if (!("speechSynthesis" in window)) return setTimeout(resolve, 2500);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.rate = 0.97; u.pitch = 0.95;
    u.onend = resolve; u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

let audioCtx = null;
function chime() {
  try {
    audioCtx ||= new AudioContext();
    [[660, 0], [990, 0.16]].forEach(([f, at]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + at;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + 0.32);
    });
  } catch { /* no audio */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ASLEEP_TEXT = "Asleep. Press Wake, or clap twice with the mic on.";
let busy = false;
let job = 0;

function stopVoice() {
  job++;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  busy = false;
  $$(".card.active").forEach((c) => c.classList.remove("active"));
  setState("asleep", ASLEEP_TEXT);
}

async function wake(how) {
  if (busy) return;
  busy = true;
  const id = ++job;
  chime();
  setState("thinking", how === "clap" ? "Double clap detected. Waking up…" : "Waking up…");
  await Promise.race([weatherReady, sleep(1500)]);
  await sleep(500);
  if (id !== job) return;
  const h = new Date().getHours();
  const part = h >= 5 && h < 12 ? "Good morning" : h < 17 && h >= 12 ? "Good afternoon" : "Good evening";
  await speak(`${part}. K-AI is online. ${weatherLine()} What can I do for you?`);
  if (id !== job) return;
  setState("listening", "Listening. In the real app, this is where you'd talk. Try a capability card below.");
  await sleep(5000);
  if (id !== job) return;
  setState("asleep", ASLEEP_TEXT);
  busy = false;
}

// ---------- sample answers ----------
const ANSWERS = {
  interview: () => "Happy to. First question: tell me about a time you had to learn something new quickly to finish a project. Take your time, I'm listening.",
  project: () => "Opening your StormReady project in VS Code.",
  tool: () => "Start with Study for a test from the K·AI directory, since it's built for exactly that. Pair it with Practice if you want quiz questions.",
  note: () => "Got it. I saved that to your ideas journal.",
  weather: () => {
    if (!weather) return "I couldn't reach the weather service just now.";
    const jacket = weather.low < 55 ? "Yes, bring a jacket." : "You should be fine without one.";
    return `${jacket} It's ${weather.temp} degrees now and drops to ${weather.low} tonight.`;
  },
  music: () => "Pulling up lo-fi music on YouTube. Enjoy.",
};

async function answer(key, card) {
  const id = ++job;
  busy = true;
  $$(".card.active").forEach((c) => c.classList.remove("active"));
  card?.classList.add("active");
  const said = card ? $(".say", card).textContent : "";
  setState("thinking", said);
  $("#console").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  await sleep(900);
  if (id !== job) return;
  await speak(ANSWERS[key]());
  if (id !== job) return;
  card?.classList.remove("active");
  setState("asleep", ASLEEP_TEXT);
  busy = false;
}

$$("[data-say]").forEach((btn) =>
  btn.addEventListener("click", () => answer(btn.dataset.say, btn.closest(".card"))));
$("#wake-btn")?.addEventListener("click", () => { if (busy) stopVoice(); wake("button"); });
$("#stop-btn")?.addEventListener("click", stopVoice);
orb?.addEventListener("click", () => wake("click"));

// ---------- clap detection (runs only in this browser tab) ----------
// Same rules as the app: two sharp claps 0.12–1 s apart that ring 10–90 ms,
// with nothing else sharp just before or after.
const micBtn = $("#mic-btn");
const meterFill = $("#meter-fill");
let mic = null;

async function startMic() {
  if (mic) return stopMic();
  if (!navigator.mediaDevices?.getUserMedia) {
    caption.textContent = "This browser can't use the microphone here. Press Wake instead.";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const ac = new AudioContext();
    const src = ac.createMediaStreamSource(stream);
    const det = makeDetector(ac.sampleRate);
    const onFrame = (x) => {
      const ev = det(x);
      if (ev === "double" && !busy) wake("clap");
      else if (ev === "clap" && !busy) caption.textContent = "Clap heard. One more…";
    };
    let node;
    try {
      await ac.audioWorklet.addModule("assets/js/clap-worklet.js");
      node = new AudioWorkletNode(ac, "frame-tap");
      node.port.onmessage = (e) => onFrame(e.data);
      src.connect(node);
    } catch {
      node = ac.createScriptProcessor(512, 1, 1);
      node.onaudioprocess = (e) => onFrame(e.inputBuffer.getChannelData(0));
      src.connect(node); node.connect(ac.destination);
    }
    mic = { stream, ac, node };
    micBtn.setAttribute("aria-pressed", "true");
    micBtn.textContent = "Mic on: stop";
    caption.textContent = "Mic on. Clap twice. Nothing is recorded or sent.";
  } catch {
    caption.textContent = "Mic access was blocked. Press Wake instead.";
  }
}
function stopMic() {
  if (!mic) return;
  mic.stream.getTracks().forEach((t) => t.stop());
  mic.node.disconnect();
  mic.ac.close();
  mic = null;
  micLevel = 0;
  if (meterFill) meterFill.style.width = "0";
  micBtn.setAttribute("aria-pressed", "false");
  micBtn.textContent = "Listen for claps";
  caption.textContent = "Mic off.";
}
micBtn?.addEventListener("click", startMic);
addEventListener("pagehide", stopMic);

function makeDetector(rate) {
  let t = 0, prevRms = 0, floor = 0.003, pending = null, cooldown = 0.6, candidate = null;
  const claps = [], ticks = [];

  return function process(x) {
    const now = t;
    t += x.length / rate;
    let sum = 0, peak = 0, dsum = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      sum += v * v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
      if (i) dsum += (v - x[i - 1]) ** 2;
    }
    const rms = Math.sqrt(sum / x.length) + 1e-9;
    const bright = Math.sqrt(dsum / x.length) / rms;
    micLevel = Math.min(1, micLevel * 0.85 + peak * 0.6);
    if (meterFill) meterFill.style.width = Math.min(100, peak * 160) + "%";
    let result = null;
    const sharp = rms > 3 * Math.max(prevRms, floor) && bright > 0.32;

    if (sharp && rms > Math.max(floor * 5, 0.006)) {
      ticks.push(now);
      if (ticks.length > 64) ticks.shift();
      if (candidate && now > candidate.c2 + 0.08) candidate = null;
    }
    if (pending) {
      pending.buf.push(Float32Array.from(x));
      if (now - pending.t >= 0.12) {
        if (clapShaped(pending.buf, rate)) result = confirmClap(pending.t);
        pending = null;
      }
    } else if (now >= cooldown && sharp && peak > 0.22 && rms > Math.max(floor * 8, 0.025) && bright > 0.4) {
      pending = { t: now, buf: [Float32Array.from(x)] };
    }
    if (candidate && now >= candidate.fire) {
      candidate = null; claps.length = 0; cooldown = now + 1; result = "double";
    }
    if (!pending && rms < Math.max(floor * 3, 0.01)) {
      floor = rms < floor ? 0.9 * floor + 0.1 * rms : 0.995 * floor + 0.005 * rms;
      floor = Math.max(floor, 1e-4);
    }
    prevRms = rms;
    return result;
  };

  function confirmClap(tc) {
    cooldown = tc + 0.1;
    claps.push(tc);
    if (claps.length > 4) claps.shift();
    if (claps.length >= 2) {
      const c1 = claps.at(-2), c2 = claps.at(-1);
      const alone = !ticks.some((x) => x >= c1 - 0.7 && x < c1 - 0.05);
      if (c2 - c1 >= 0.12 && c2 - c1 <= 1.0 && alone) candidate = { c2, fire: c2 + 0.45 };
    }
    return "clap";
  }
}

function clapShaped(bufs, rate) {
  const w = Math.round(rate * 0.002), env = [];
  for (const b of bufs) {
    for (let i = 0; i < b.length; i += w) {
      let m = 0;
      for (let j = i; j < Math.min(i + w, b.length); j++) m = Math.max(m, Math.abs(b[j]));
      env.push(m);
    }
  }
  const max = Math.max(...env) + 1e-9;
  const ringTime = env.filter((v) => v > 0.25 * max).length * 0.002;
  const tail = env.slice(-15).reduce((a, b) => a + b, 0) / 15 / max;
  return ringTime >= 0.01 && ringTime <= 0.09 && tail < 0.25;
}

// ---------- session log ----------
const SCRIPT = [
  ["sys", "[00:00.00] double clap detected · gap 0.34 s · ring 38 ms"],
  ["kai", "Good evening, Kevin. It's 48 degrees and clear in Columbia. Today's focus: practice one interview answer out loud."],
  ["you", "Interview me for a data analyst internship."],
  ["kai", "Let's do it. Tell me about a project where data changed a decision."],
  ["you", "StormReady. I used seventy years of NOAA hurricane data to rank South Carolina counties by risk…"],
  ["kai", "Strong result. Next time, open with the decision it changed, then the numbers. Want the next question?"],
  ["you", "Later. Open my StormReady project."],
  ["sys", "[00:41.12] action: PROJECT stormready → VS Code"],
  ["kai", "Opening your StormReady project in VS Code."],
];
const logEl = $("#log");
let playId = 0;
function playLog() {
  if (!logEl) return;
  const id = ++playId;
  logEl.replaceChildren();
  SCRIPT.forEach(([who, text], i) => {
    const add = () => {
      if (id !== playId) return;
      const li = el("li", who);
      if (who === "sys") li.textContent = text;
      else li.append(el("span", "who", who === "you" ? "You" : "K-AI"), " ", text);
      logEl.append(li);
    };
    if (reduceMotion) add(); else setTimeout(add, i * 1300);
  });
}
$("#replay")?.addEventListener("click", playLog);
if (logEl) {
  new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting) { playLog(); obs.disconnect(); }
  }, { threshold: 0.3 }).observe(logEl);
}

// ---------- copy button ----------
$$("[data-copy]").forEach((btn) => btn.addEventListener("click", async () => {
  const text = $("#" + btn.dataset.copy).textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Select and copy";
  }
  setTimeout(() => { btn.textContent = "Copy"; }, 2000);
}));

// ---------- command palette ----------
const palette = $("#palette");
const pInput = $("#palette-input");
const pList = $("#palette-list");
const go = (hash) => () => {
  const target = $(hash);
  if (target) {
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    history.replaceState(null, "", hash);
  } else {
    location.href = "./" + hash;
  }
};
const COMMANDS = [
  { label: "Wake K-AI", kind: "action", run: () => { go("#console")(); if (busy) stopVoice(); wake("palette"); } },
  { label: "Listen for claps (mic on or off)", kind: "action", run: () => { go("#console")(); startMic(); } },
  { label: "Stop voice", kind: "action", run: stopVoice },
  { label: "Hear: interview coach", kind: "demo", run: () => answer("interview", $('[data-say="interview"]')?.closest(".card")) },
  { label: "Hear: do I need a jacket?", kind: "demo", run: () => answer("weather", $('[data-say="weather"]')?.closest(".card")) },
  { label: "Go to capabilities", kind: "section", run: go("#capabilities") },
  { label: "Go to how it works", kind: "section", run: go("#protocol") },
  { label: "Go to security architecture", kind: "section", run: go("#security") },
  { label: "Go to deploy", kind: "section", run: go("#deploy") },
  { label: "Go to FAQ", kind: "section", run: go("#faq") },
  { label: "Open Trust Center", kind: "page", run: () => { location.href = "trust.html"; } },
  { label: "Report a vulnerability", kind: "page", run: () => { location.href = "trust.html#disclosure"; } },
  { label: "Turn animations off or on", kind: "setting", run: () => {
      reduceMotion = !reduceMotion;
      localStorage.setItem("kai-motion", reduceMotion ? "off" : "on");
      applyMotion();
      window.kaiRedrawNeural?.();
      requestAnimationFrame((n) => drawOrb(n, reduceMotion));
    } },
];
let filtered = COMMANDS, active = 0;

function renderPalette() {
  const q = pInput.value.trim().toLowerCase();
  filtered = COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.kind.includes(q));
  active = Math.min(active, Math.max(0, filtered.length - 1));
  pList.replaceChildren(...filtered.map((c, i) => {
    const li = el("li");
    li.id = "cmd-" + i;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(i === active));
    li.append(el("span", null, c.label), el("span", "kind", c.kind));
    li.addEventListener("click", () => runCommand(i));
    li.addEventListener("mousemove", () => { if (active !== i) { active = i; renderPalette(); } });
    return li;
  }));
  if (!filtered.length) pList.append(el("li", null, "No matching commands"));
  pInput.setAttribute("aria-activedescendant", filtered.length ? "cmd-" + active : "");
  $("#cmd-" + active)?.scrollIntoView({ block: "nearest" });
}
function openPalette() {
  if (!palette || palette.open) return;
  pInput.value = ""; active = 0;
  renderPalette();
  palette.showModal();
  pInput.focus();
}
function runCommand(i) {
  const cmd = filtered[i];
  if (!cmd) return;
  palette.close();
  cmd.run();
}
$("#open-palette")?.addEventListener("click", openPalette);
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
});
pInput?.addEventListener("input", () => { active = 0; renderPalette(); });
pInput?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % Math.max(1, filtered.length); renderPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + filtered.length) % Math.max(1, filtered.length); renderPalette(); }
  else if (e.key === "Enter") { e.preventDefault(); runCommand(active); }
});
palette?.addEventListener("click", (e) => { if (e.target === palette) palette.close(); });
