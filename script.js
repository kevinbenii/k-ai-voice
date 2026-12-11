// K-AI site: live orb, clap-to-wake demo, spoken sample answers, example conversation.

// ---------- menu ----------
const toggle = document.querySelector(".menu-toggle");
const links = document.querySelector(".links");
toggle.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => links.classList.remove("open")));

// ---------- orb ----------
const canvas = document.getElementById("orb");
const ctx = canvas.getContext("2d");
const captionEl = document.getElementById("caption");
let state = "asleep";
let stateStart = performance.now();

function setState(next, caption) {
  state = next;
  stateStart = performance.now();
  if (caption) captionEl.textContent = caption;
}

function circle(r, fill, stroke, width) {
  ctx.beginPath();
  ctx.arc(210, 210, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 2; ctx.stroke(); }
}

function drawOrb(now) {
  const t = (now - stateStart) / 1000;
  const base = 92;
  ctx.clearRect(0, 0, 420, 420);
  ctx.save();

  if (state === "asleep") {
    const k = 0.5 + 0.5 * Math.sin(now / 650);
    ctx.shadowColor = "rgba(179,18,31,0.5)";
    ctx.shadowBlur = 30 + 20 * k;
    circle(base - 6 + 5 * k, "#3b0006", "#73000a", 3);
    ctx.shadowBlur = 0;
    circle(base + 18, null, "rgba(115,0,10,0.6)", 2);
  } else if (state === "listening") {
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.9 + i / 3) % 1;
      circle(base + 10 + ph * 70, null, `rgba(179,18,31,${1 - ph})`, 5 * (1 - ph) + 1);
    }
    ctx.shadowColor = "#b3121f";
    ctx.shadowBlur = 40;
    circle(base, "#73000a", "#f4f1f1", 3);
  } else if (state === "thinking") {
    ctx.shadowColor = "rgba(201,162,39,0.5)";
    ctx.shadowBlur = 30;
    circle(base, "#160a0c", "#73000a", 4);
    ctx.shadowBlur = 0;
    const a = t * 2 * Math.PI;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(210, 210, base + 16, a, a + 1.6);
    ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); ctx.arc(210, 210, base + 16, a + Math.PI, a + Math.PI + 1.6);
    ctx.strokeStyle = "#f4f1f1"; ctx.lineWidth = 3; ctx.stroke();
  } else {
    const k = Math.abs(Math.sin(t * 7)) * 0.6 + Math.abs(Math.sin(t * 11.3)) * 0.4;
    circle(base + 10 + 22 * k, null, "rgba(244,241,241,0.85)", 3);
    circle(base + 30 + 30 * k, null, "rgba(201,162,39,0.35)", 2);
    ctx.shadowColor = "#b3121f";
    ctx.shadowBlur = 50;
    circle(base, "#73000a", "#f4f1f1", 3);
  }

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#f4f1f1";
  ctx.font = "700 34px 'Space Grotesk', 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("K·AI", 210, 212);
  ctx.restore();
  requestAnimationFrame(drawOrb);
}
requestAnimationFrame(drawOrb);

// ---------- voice ----------
let voice = null;
function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.startsWith("en-US"));
  voice =
    voices.find((v) => /Andrew|Brian|Guy|Christopher|Davis/i.test(v.name) && /Natural|Online/i.test(v.name)) ||
    voices.find((v) => /Google US English/i.test(v.name)) ||
    voices.find((v) => /David|Mark|Guy/i.test(v.name)) ||
    voices[0] || null;
}
if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text) {
  return new Promise((resolve) => {
    setState("speaking", text);
    if (!("speechSynthesis" in window)) return setTimeout(resolve, 2500);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.rate = 0.97;
    u.pitch = 0.95;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

function chime() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [[660, 0], [990, 0.16]].forEach(([f, at]) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, ac.currentTime + at);
      g.gain.linearRampToValueAtTime(0.18, ac.currentTime + at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + at + 0.3);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + at);
      o.stop(ac.currentTime + at + 0.32);
    });
  } catch (e) { /* no audio */ }
}

// ---------- weather (Columbia, SC) ----------
const SKY = {
  0: "clear skies", 1: "mostly clear skies", 2: "partly cloudy skies", 3: "overcast skies",
  45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "drizzle", 61: "light rain",
  63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers",
  81: "rain showers", 82: "heavy rain showers", 95: "thunderstorms", 96: "thunderstorms", 99: "thunderstorms",
};
let weather = null;
fetch("https://api.open-meteo.com/v1/forecast?latitude=34.0007&longitude=-81.0348" +
      "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min" +
      "&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=1")
  .then((r) => r.json())
  .then((j) => {
    weather = {
      temp: Math.round(j.current.temperature_2m),
      sky: SKY[j.current.weather_code] || "mixed skies",
      high: Math.round(j.daily.temperature_2m_max[0]),
      low: Math.round(j.daily.temperature_2m_min[0]),
    };
  })
  .catch(() => {});

function weatherLine() {
  if (!weather) return "I couldn't reach the weather service just now.";
  return `It's ${weather.temp} degrees with ${weather.sky} in Columbia, with a high of ${weather.high} and a low of ${weather.low}.`;
}

// ---------- wake ----------
let busy = false;
async function wake(how) {
  if (busy) return;
  busy = true;
  chime();
  setState("thinking", how === "clap" ? "Double clap heard. Waking up..." : "Waking up...");
  await new Promise((r) => setTimeout(r, 700));
  const h = new Date().getHours();
  const part = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening";
  await speak(`${part}. K-AI is online. ${weatherLine()} What can I do for you?`);
  setState("listening", "Listening... In the real app, this is where you'd talk. Try a card below.");
  setTimeout(() => {
    if (state === "listening") setState("asleep", "Asleep. Clap twice or click the orb.");
    busy = false;
  }, 5000);
}
canvas.addEventListener("click", () => wake("click"));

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
document.querySelectorAll(".card").forEach((card) => {
  card.addEventListener("click", async () => {
    document.querySelectorAll(".card").forEach((c) => c.classList.remove("active"));
    card.classList.add("active");
    busy = true;
    setState("thinking", card.querySelector("q").textContent);
    document.getElementById("demo").scrollIntoView({ behavior: "smooth", block: "center" });
    await new Promise((r) => setTimeout(r, 900));
    await speak(ANSWERS[card.dataset.say]());
    setState("asleep", "Asleep. Clap twice or click the orb.");
    busy = false;
  });
});

// ---------- clap detection in the browser ----------
// Same idea as the app: two sharp claps 0.12-1 s apart that ring 10-90 ms,
// with no other sharp sounds just before or after.
const micBtn = document.getElementById("mic-btn");
const meter = document.getElementById("meter");
let listening = false;

micBtn.addEventListener("click", async () => {
  if (listening) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const src = ac.createMediaStreamSource(stream);
    const proc = ac.createScriptProcessor(512, 1, 1);
    const det = makeDetector(ac.sampleRate);
    proc.onaudioprocess = (e) => {
      const x = e.inputBuffer.getChannelData(0);
      const ev = det(x);
      if (ev === "double" && !busy) wake("clap");
      else if (ev === "clap" && !busy) captionEl.textContent = "Clap heard. One more...";
    };
    src.connect(proc);
    proc.connect(ac.destination);
    listening = true;
    micBtn.textContent = "🎤 Listening for claps";
    captionEl.textContent = "Mic on. Clap twice.";
  } catch (e) {
    captionEl.textContent = "Mic access was blocked. Click the orb instead.";
  }
});

function makeDetector(rate) {
  let t = 0, prevRms = 0, floor = 0.003, pending = null, cooldown = 0.6;
  const claps = [], ticks = [];
  let candidate = null;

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
    meter.style.width = Math.min(100, peak * 160) + "%";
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
        if (clapShaped(pending.buf, rate)) result = confirm(pending.t);
        pending = null;
      }
    } else if (now >= cooldown && sharp && peak > 0.22 && rms > Math.max(floor * 8, 0.025) && bright > 0.4) {
      pending = { t: now, buf: [Float32Array.from(x)] };
    }

    if (candidate && now >= candidate.fire) {
      candidate = null;
      claps.length = 0;
      cooldown = now + 1;
      result = "double";
    }
    if (!pending && rms < Math.max(floor * 3, 0.01)) {
      floor = rms < floor ? 0.9 * floor + 0.1 * rms : 0.995 * floor + 0.005 * rms;
      floor = Math.max(floor, 1e-4);
    }
    prevRms = rms;
    return result;
  };

  function confirm(tc) {
    cooldown = tc + 0.1;
    claps.push(tc);
    if (claps.length > 4) claps.shift();
    if (claps.length >= 2) {
      const c1 = claps[claps.length - 2], c2 = claps[claps.length - 1];
      const alone = !ticks.some((x) => x >= c1 - 0.7 && x < c1 - 0.05);
      if (c2 - c1 >= 0.12 && c2 - c1 <= 1.0 && alone) candidate = { c2, fire: c2 + 0.45 };
    }
    return "clap";
  }
}

function clapShaped(bufs, rate) {
  const w = Math.round(rate * 0.002);
  const env = [];
  for (const b of bufs) {
    for (let i = 0; i < b.length; i += w) {
      let m = 0;
      for (let j = i; j < Math.min(i + w, b.length); j++) m = Math.max(m, Math.abs(b[j]));
      env.push(m);
    }
  }
  const max = Math.max(...env) + 1e-9;
  const ring = env.filter((v) => v > 0.25 * max).length * 0.002;
  const tailN = 15;
  const tail = env.slice(-tailN).reduce((a, b) => a + b, 0) / tailN / max;
  return ring >= 0.01 && ring <= 0.09 && tail < 0.25;
}

// ---------- example conversation ----------
const SCRIPT = [
  ["act", "👏👏  Two claps. The orb lights up."],
  ["kai", "Good evening, Kevin. It's 48 degrees and clear in Columbia. Today's focus: practice one interview answer out loud."],
  ["you", "Interview me for a data analyst internship."],
  ["kai", "Let's do it. Tell me about a project where data changed a decision."],
  ["you", "StormReady. I used seventy years of NOAA hurricane data to rank South Carolina counties by risk..."],
  ["kai", "Strong result. Next time, open with the decision it changed, then the numbers. Want the next question?"],
  ["you", "Later. Open my StormReady project."],
  ["act", "VS Code opens stormready-sc."],
  ["kai", "Opening your StormReady project in VS Code."],
];
const linesEl = document.getElementById("lines");
let playId = 0;
function playScript() {
  const id = ++playId;
  linesEl.innerHTML = "";
  SCRIPT.forEach(([who, text], i) => {
    setTimeout(() => {
      if (id !== playId) return;
      const p = document.createElement("p");
      p.className = "line " + who;
      p.innerHTML = who === "act" ? text : `<b>${who === "you" ? "You" : "K-AI"}</b> ${text}`;
      linesEl.appendChild(p);
    }, i * 1400);
  });
}
document.getElementById("replay").addEventListener("click", playScript);
new IntersectionObserver((entries, obs) => {
  if (entries[0].isIntersecting) { playScript(); obs.disconnect(); }
}, { threshold: 0.3 }).observe(document.getElementById("transcript"));
