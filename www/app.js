const p = (id) => document.getElementById(id);
const fileInput = p("fileInput");
const addBtn = p("addBtn");
const audio = p("audio");
const playBtn = p("play");
const playIcon = p("playIcon");
const prevBtn = p("prev");
const nextBtn = p("next");
const shuffleBtn = p("shuffle");
const repeatBtn = p("repeat");
const seek = p("seek");
const vol = p("vol");
const clearDbBtn = p("clearDb");
const tTitle = p("tTitle");
const tSub = p("tSub");
const cur = p("cur");
const dur = p("dur");
const libList = p("libList");
const hdr = p("hdr");
const volText = p("volText");
const art = p("art");

const eqCard = p("eqCard");
const eqToggle = p("eqToggle");
const eqReset = p("eqReset");
const eqStatus = p("eqStatus");
const eqBass = p("eqBass");
const eqMid = p("eqMid");
const eqTreble = p("eqTreble");
const bassVal = p("bassVal");
const midVal = p("midVal");
const trebleVal = p("trebleVal");

const bars = [...document.querySelectorAll(".level-meter .bar")];
const dockBtns = [...document.querySelectorAll("#dock button")];
const tabOrder = ["player", "library", "storage", "settings"];
const pages = {
  player: p("p-player"),
  library: p("p-library"),
  storage: p("p-storage"),
  settings: p("p-settings")
};
const titles = {
  player: "HyperXMusic",
  library: "Library",
  storage: "Storage",
  settings: "Settings"
};

const storageHint = document.querySelector("#p-storage .card:last-child");

let songs = [];
let idx = 0;
let timer = null;
let seeking = false;
let shuffleOn = false;
let repeatMode = 0; // 0 = off, 1 = all, 2 = one
let isClearing = false;
let activeTab = "player";

let eqEnabled = true;
let eqGains = { bass: 0, mid: 0, treble: 0 };

let audioCtx = null;
let analyser = null;
let freqData = null;
let bassFilter = null;
let midFilter = null;
let trebleFilter = null;

function setStorageMsg(msg) {
  if (storageHint) storageHint.textContent = msg;
}

function formatDb(v) {
  return (v > 0 ? "+" : "") + v + " dB";
}

function applyEq() {
  const b = eqEnabled ? eqGains.bass : 0;
  const m = eqEnabled ? eqGains.mid : 0;
  const tr = eqEnabled ? eqGains.treble : 0;

  if (bassFilter) bassFilter.gain.value = b;
  if (midFilter) midFilter.gain.value = m;
  if (trebleFilter) trebleFilter.gain.value = tr;

  bassVal.textContent = formatDb(eqGains.bass);
  midVal.textContent = formatDb(eqGains.mid);
  trebleVal.textContent = formatDb(eqGains.treble);

  eqToggle.textContent = eqEnabled ? "ON" : "OFF";
  eqToggle.classList.toggle("on", eqEnabled);
  eqToggle.setAttribute("aria-pressed", String(eqEnabled));
  eqCard.classList.toggle("off", !eqEnabled);

  const isFlat = eqGains.bass === 0 && eqGains.mid === 0 && eqGains.treble === 0;
  eqStatus.textContent = eqEnabled
    ? (isFlat ? "On • Flat" : `On • B ${formatDb(eqGains.bass)} / M ${formatDb(eqGains.mid)} / T ${formatDb(eqGains.treble)}`)
    : "Off • Bypassed";
}

function initAudioGraph() {
  if (audioCtx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    audioCtx = new Ctx();
    const src = audioCtx.createMediaElementSource(audio);

    bassFilter = audioCtx.createBiquadFilter();
    bassFilter.type = "lowshelf";
    bassFilter.frequency.value = 100;

    midFilter = audioCtx.createBiquadFilter();
    midFilter.type = "peaking";
    midFilter.frequency.value = 1000;
    midFilter.Q.value = 1.2;

    trebleFilter = audioCtx.createBiquadFilter();
    trebleFilter.type = "highshelf";
    trebleFilter.frequency.value = 6000;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    src.connect(bassFilter);
    bassFilter.connect(midFilter);
    midFilter.connect(trebleFilter);
    trebleFilter.connect(analyser);
    analyser.connect(audioCtx.destination);

    applyEq();
  } catch (_) {
    analyser = null;
  }
}

eqToggle.onclick = () => {
  eqEnabled = !eqEnabled;
  applyEq();
};

eqReset.onclick = () => {
  eqGains = { bass: 0, mid: 0, treble: 0 };
  eqBass.value = 0;
  eqMid.value = 0;
  eqTreble.value = 0;
  applyEq();
};

eqBass.oninput = () => {
  eqGains.bass = Number(eqBass.value);
  applyEq();
};
eqMid.oninput = () => {
  eqGains.mid = Number(eqMid.value);
  applyEq();
};
eqTreble.oninput = () => {
  eqGains.treble = Number(eqTreble.value);
  applyEq();
};

function switchTab(k) {
  const nextPage = pages[k];
  if (!nextPage || k === activeTab) return;

  const prevIdx = tabOrder.indexOf(activeTab);
  const nextIdx = tabOrder.indexOf(k);
  const dirClass = nextIdx > prevIdx ? "from-right" : "from-left";
  activeTab = k;

  dockBtns.forEach((b) => b.classList.toggle("active", b.dataset.p === k));
  hdr.textContent = titles[k];

  Object.keys(pages).forEach((m) => {
    pages[m].classList.remove("active", "from-left", "from-right");
  });

  nextPage.classList.add("active", dirClass);
}

dockBtns.forEach((b) => {
  b.onclick = () => switchTab(b.dataset.p);
});
addBtn.onclick = () => fileInput.click();

function syncModeButtons() {
  shuffleBtn.classList.toggle("active", shuffleOn);
  repeatBtn.classList.toggle("active", repeatMode !== 0);
  repeatBtn.classList.toggle("mode-one", repeatMode === 2);
}

shuffleBtn.onclick = () => {
  shuffleOn = !shuffleOn;
  syncModeButtons();
};

repeatBtn.onclick = () => {
  repeatMode = (repeatMode + 1) % 3;
  syncModeButtons();
};

function volColor(v) {
  if (v <= 0.45) return ["#00e676", "rgba(0,230,118,.85)"];
  if (v <= 0.75) return ["#ffd600", "rgba(255,214,0,.85)"];
  return ["#b347ff", "rgba(179,71,255,.92)"];
}

function renderBars() {
  const v = audio.volume;
  const [col, glow] = volColor(v);
  const playing = !audio.paused && songs.length > 0;
  const t = Date.now() * 0.012;

  let hasLiveFreq = false;
  if (playing && analyser && freqData) {
    analyser.getByteFrequencyData(freqData);
    hasLiveFreq = freqData.some((val) => val > 4);
  }

  bars.forEach((b, i) => {
    b.style.background = col;
    b.style.boxShadow = "0 0 10px " + glow;
    if (!playing) {
      b.style.height = "14px";
    } else if (hasLiveFreq) {
      const bin = freqData[(i * 2) % freqData.length] / 255;
      const h = Math.max(14, Math.min(118, Math.round((0.18 + bin * 0.85) * 118)));
      b.style.height = h + "px";
    } else {
      const wave = 0.25 + Math.abs(Math.sin(t + i * 0.85)) * 0.75;
      const h = Math.max(14, Math.min(118, Math.round((0.25 + v * 0.75) * wave * 118)));
      b.style.height = h + "px";
    }
  });
  art.style.transform = playing ? "scale(" + (1 + v * 0.04).toFixed(3) + ")" : "scale(1)";
}

function startMeter() {
  clearInterval(timer);
  renderBars();
  timer = setInterval(renderBars, 80);
}

function stopMeter() {
  clearInterval(timer);
  timer = null;
  renderBars();
}

function updateStatus() {
  const pct = Math.round(audio.volume * 100);
  volText.textContent = pct + "%";
  p("statusCard").textContent = "Library: " + songs.length + " songs • Volume: " + pct + "%";
  p("dCount").textContent = songs.length;
}

function renderLib() {
  if (!songs.length) {
    libList.innerHTML = '<div class="card">No songs loaded yet. Go to Storage and tap + Add Audio.</div>';
    return;
  }
  libList.innerHTML = songs
    .map((s, i) => `<div class="item ${i === idx ? "active" : ""}" data-i="${i}">${s.name}</div>`)
    .join("");
  libList.querySelectorAll(".item").forEach((el) => {
    el.onclick = () => {
      load(+el.dataset.i);
      playTrack();
      switchTab("player");
    };
  });
}

function load(i) {
  if (!songs.length) return;
  idx = i;
  audio.src = songs[i].url;
  tTitle.textContent = songs[i].name;
  tSub.textContent = "Track " + (i + 1) + " of " + songs.length + " • HyperXMusic";
  cur.textContent = "0:00";
  dur.textContent = "0:00";
  seek.value = 0;
  renderLib();
  syncMediaSession();
}

function nextIndex() {
  if (songs.length <= 1) return 0;
  if (!shuffleOn) return (idx + 1) % songs.length;
  let candidate = idx;
  while (candidate === idx) {
    candidate = Math.floor(Math.random() * songs.length);
  }
  return candidate;
}

function syncMediaSession() {
  if (!("mediaSession" in navigator) || !songs.length) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: songs[idx].name,
    artist: "Device / SD Card",
    album: "HyperXMusic"
  });
  navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing";
  navigator.mediaSession.setActionHandler("play", () => playTrack());
  navigator.mediaSession.setActionHandler("pause", () => pauseTrack());
  navigator.mediaSession.setActionHandler("previoustrack", () => prevBtn.click());
  navigator.mediaSession.setActionHandler("nexttrack", () => nextBtn.click());
}

function syncPlayIcon() {
  const isPlaying = !audio.paused && songs.length > 0;
  playIcon.innerHTML = isPlaying
    ? '<rect x="6" y="5" width="4.2" height="14" rx="1.2"></rect><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"></rect>'
    : '<path d="M8 5.5v13l11-6.5-11-6.5z"></path>';
  if (isPlaying) startMeter();
  else stopMeter();
  syncMediaSession();
}

function playTrack() {
  if (!songs.length) return;
  initAudioGraph();
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  const prom = audio.play();
  if (prom && typeof prom.catch === "function") {
    prom.catch(() => {});
  }
  syncPlayIcon();
}

function pauseTrack() {
  audio.pause();
  syncPlayIcon();
}

audio.addEventListener("play", syncPlayIcon);
audio.addEventListener("playing", syncPlayIcon);
audio.addEventListener("pause", syncPlayIcon);
audio.addEventListener("ended", () => {
  if (!songs.length) return;
  if (repeatMode === 2) {
    audio.currentTime = 0;
    playTrack();
    return;
  }
  const nxt = nextIndex();
  if (repeatMode === 0 && !shuffleOn && idx === songs.length - 1) {
    load(0);
    pauseTrack();
    return;
  }
  load(nxt);
  playTrack();
});
audio.addEventListener("loadedmetadata", () => {
  if (Number.isFinite(audio.duration)) dur.textContent = fmt(audio.duration);
});
audio.addEventListener("durationchange", () => {
  if (Number.isFinite(audio.duration)) dur.textContent = fmt(audio.duration);
});

fileInput.addEventListener("change", (e) => {
  const dtFiles = e.dataTransfer && e.dataTransfer.files ? [...e.dataTransfer.files] : [];
  const raw = e.target && e.target.files && e.target.files.length ? [...e.target.files] : dtFiles;

  if (!raw.length) {
    setStorageMsg("Picker returned 0 files in Spck Preview. Open Preview in Chrome to multi-select songs.");
    return;
  }

  const startIdx = songs.length;
  let added = 0;

  raw.forEach((f, i) => {
    const cleanName = (f.name || `Track ${startIdx + i + 1}`).replace(/\.[^/.]+$/, "");
    songs.push({
      key: `${cleanName}-${f.size || 0}-${i}-${Date.now()}`,
      name: cleanName,
      url: URL.createObjectURL(f)
    });
    added++;
  });

  updateStatus();
  renderLib();
  setStorageMsg(`Added ${added} songs. Total loaded: ${songs.length}.`);

  if (added > 0 && !audio.getAttribute("src")) {
    load(startIdx);
    playTrack();
    switchTab("player");
  }
  e.target.value = "";
});

playBtn.onclick = () => {
  if (songs.length) (audio.paused ? playTrack() : pauseTrack());
};
nextBtn.onclick = () => {
  if (songs.length) {
    load(nextIndex());
    playTrack();
  }
};
prevBtn.onclick = () => {
  if (songs.length) {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    load((idx - 1 + songs.length) % songs.length);
    playTrack();
  }
};

clearDbBtn.onclick = () => {
  if (isClearing) return;
  isClearing = true;
  clearDbBtn.classList.add("clearing");
  clearDbBtn.textContent = "Clearing...";
  libList.classList.add("lib-clearing");
  pages.storage.classList.add("storage-clearing");
  p("statusCard").classList.add("status-clearing");

  setTimeout(() => {
    songs.forEach((s) => s.url && URL.revokeObjectURL(s.url));
    songs = [];
    idx = 0;
    pauseTrack();
    audio.removeAttribute("src");
    tTitle.textContent = "No Audio Selected";
    tSub.textContent = "Low Vol = Green • High Vol = Purple";
    cur.textContent = "0:00";
    dur.textContent = "0:00";
    seek.value = 0;
    setStorageMsg("Library cleared. Tap + Add Audio to pick songs.");
    updateStatus();
    renderLib();

    libList.classList.remove("lib-clearing");
    pages.storage.classList.remove("storage-clearing");
    p("statusCard").classList.remove("status-clearing");
    clearDbBtn.textContent = "Cleared ✓";

    setTimeout(() => {
      clearDbBtn.classList.remove("clearing");
      clearDbBtn.textContent = "Clear Library";
      isClearing = false;
    }, 450);
  }, 180);
};

audio.ontimeupdate = () => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0 || seeking) return;
  seek.value = (audio.currentTime / audio.duration) * 100;
  cur.textContent = fmt(audio.currentTime);
  dur.textContent = fmt(audio.duration);
};

seek.addEventListener("pointerdown", () => {
  seeking = true;
});
seek.addEventListener("input", () => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  const target = (Number(seek.value) / 100) * audio.duration;
  cur.textContent = fmt(target);
});
const commitSeek = () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    audio.currentTime = (Number(seek.value) / 100) * audio.duration;
  }
  seeking = false;
};
seek.addEventListener("change", commitSeek);
seek.addEventListener("pointerup", commitSeek);
seek.addEventListener("pointercancel", commitSeek);

vol.oninput = () => {
  audio.volume = vol.value / 100;
  updateStatus();
  renderBars();
};

function fmt(s) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ":" + (sec < 10 ? "0" : "") + sec;
}

applyEq();
syncModeButtons();
updateStatus();
renderLib();
renderBars();
