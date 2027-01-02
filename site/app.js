import { pairError } from "./math.mjs";

const $ = (id) => document.getElementById(id);
const names = {
  recurrence: "Rounded recurrence",
  normalize_each_step: "Normalize each step",
  refresh64: "Refresh every 64",
  refresh256: "Refresh every 256",
  direct_native: "Direct native",
  direct32: "Direct binary32",
};
const key = "phase-pair-review-v1";
let study,
  current,
  trace,
  control,
  selected,
  ticket = 0,
  timer,
  undo,
  off = false;
let state = {
  width: 256,
  precision: "binary16",
  method: "normalize_each_step",
  gap: 750,
  j: 0,
  m: 0,
};
const pointer = document.createElement("div");
pointer.className = "pair-pointer";
pointer.setAttribute("aria-hidden", "true");
document.body.append(pointer);
let pointerTimeout;
document.addEventListener("pointermove", (event) => {
  if (!matchMedia("(pointer:fine)").matches || event.pointerType === "touch")
    return;
  pointer.style.left = event.clientX + "px";
  pointer.style.top = event.clientY + "px";
  document.body.classList.add("pointer-active");
  clearTimeout(pointerTimeout);
  pointerTimeout = setTimeout(
    () => document.body.classList.remove("pointer-active"),
    1200,
  );
});
document.addEventListener("pointerleave", () =>
  document.body.classList.remove("pointer-active"),
);
let verified = false, reviewNote = "", metadataRequest = 0;
let loadMessage = "Loading saved study…", loadError = "";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function syncPresentation() {
  $("theme").setAttribute("aria-pressed", String(document.documentElement.classList.contains("dark")));
  $("motion").setAttribute("aria-pressed", String(off));
}

const cache = new Map();
const fmt = (n) =>
  n === 0
    ? "0"
    : Math.abs(n) < 0.001
      ? n.toExponential(3)
      : Number(n.toPrecision(5)).toString();
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const status = (text) => {
  $("review-status").textContent = text;
};
const rowFor = (method) =>
  study.settings.find(
    (r) =>
      r.width === state.width &&
      r.precision === state.precision &&
      r.method === method,
  );
function stop() {
  clearInterval(timer);
  timer = null;
  if ($("stop")) $("stop").disabled = true;
}
function syncDataView() {
  $("bench-data").hidden = !verified;
  $("bench-placeholder").hidden = verified;
  $("export").disabled = !verified;
  $("load-status").textContent = loadMessage;
  $("load-error").hidden = !loadError;
  $("error-text").textContent = loadError;
  $("placeholder-label").textContent = loadError
    ? "Saved traces are unavailable. Use Retry saved data above."
    : "Waiting for verified traces. No pair values are shown yet.";
  for (const id of ["worst", "width", "gap", "frequency"]) $(id).disabled = !study;
  document.querySelectorAll("[name=precision]").forEach(input => { input.disabled = !study; });
}
function ready(value) {
  verified = value;
  syncDataView();
}
function fail(error) {
  loadError = `Saved data could not be verified. ${error.message} Nothing from a previous pair can be exported.`;
  loadMessage = "Data unavailable";
  ready(false);
}
function asset(row) {
  return row.traces[Math.floor(state.j / 8)];
}
function calculate(values, m, n) {
  const p = pairError(values, 8, m, n, state.j % 8, current.theta[state.j]);
  p.frequency = state.j;
  return p;
}
async function loadTrace(row) {
  const part = asset(row),
    cacheId = part.file;
  if (cache.has(cacheId)) return cache.get(cacheId);
  const response = await fetch(part.file, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Trace returned HTTP ${response.status}.`);
  const bytes = await response.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  if (hash !== part.sha256)
    throw new Error("The saved trace checksum did not match.");
  if (!("DecompressionStream" in window))
    throw new Error("This browser cannot decompress the saved trace.");
  const raw = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  if (raw.byteLength !== part.uncompressed_bytes)
    throw new Error("The trace dimensions did not match.");
  const values = new Float32Array(raw);
  if (!values.every(Number.isFinite))
    throw new Error("The saved trace contains a nonfinite state.");
  if (cache.size >= 4) cache.delete(cache.keys().next().value);
  cache.set(cacheId, values);
  return values;
}
function setup() {
  syncPresentation();
  $("note").value = reviewNote;
  $("method-buttons").innerHTML = Object.entries(names)
    .map(
      ([id, name]) =>
        `<button data-method="${id}" aria-pressed="${state.method === id}">${name}</button>`,
    )
    .join("");
  $("width").value = state.width;
  $("gap").value = state.gap;
  document
    .querySelectorAll("[name=precision]")
    .forEach((x) => (x.checked = x.value === state.precision));
  $("frequency").innerHTML = Array.from(
    { length: state.width / 2 },
    (_, j) => `<option value="${j}">${j + 1} of ${state.width / 2}</option>`,
  ).join("");
  $("frequency").value = state.j;
}
async function select(worst = false) {
  stop();
  const own = ++ticket;
  loadError = "";
  loadMessage = "Verifying saved traces…";
  ready(false);
  current = rowFor(state.method);
  if (worst) {
    const g = current.gaps.find((g) => g.gap === state.gap);
    state.j = g.frequency;
    state.m = g.m;
  }
  state.j = Math.min(state.j, state.width / 2 - 1);
  state.m = Math.min(state.m, 8192 - state.gap);
  setup();
  try {
    const values = await Promise.all([
      loadTrace(current),
      loadTrace(rowFor("direct32")),
    ]);
    if (own !== ticket) return;
    [trace, control] = values;
    loadError = "";
    loadMessage = "Saved traces verified. Pair calculations use binary64 in this browser.";
    ready(true);
    render();
    return true;
  } catch (error) {
    if (own === ticket) fail(error);
    return false;
  }
}
function line(x, y, scale, cls) {
  return `<line x1="0" y1="0" x2="${x * scale}" y2="${-y * scale}" class="${cls}" stroke-width="3"/><circle cx="${x * scale}" cy="${-y * scale}" r="4" class="${cls}" fill="currentColor"/>`;
}
function diagram(p) {
  const r1 = Math.max(1, Math.hypot(...p.a), Math.hypot(...p.b)) * 1.15;
  const r2 = Math.max(1, Math.hypot(...p.relative)) * 1.15;
  const phone = matchMedia("(max-width:650px)").matches;
  $("phase").setAttribute("viewBox", phone ? "0 0 340 650" : "0 0 680 340");
  const axes = (cx, r, title, content, cy = 158) =>
    `<g transform="translate(${cx},${cy})"><circle r="${100 / r}" fill="none" class="axis"/><line x1="-116" x2="116" class="axis"/><line y1="-116" y2="116" class="axis"/>${Array.from(
      { length: 24 },
      (_, i) => {
        let a = (i * Math.PI) / 12;
        return `<line x1="${110 * Math.cos(a)}" y1="${110 * Math.sin(a)}" x2="${114 * Math.cos(a)}" y2="${114 * Math.sin(a)}" class="axis"/>`;
      },
    ).join(
      "",
    )}${content}<text y="-134" text-anchor="middle" font-size="17">${title}</text><text y="142" text-anchor="middle" font-size="14">Plot radius ${fmt(r)}</text></g>`;
  $("phase").innerHTML =
    `<title id="phase-title">${esc(names[state.method])}: positions ${p.m} and ${p.n}</title><desc id="phase-desc">State coordinates ${p.a.map(fmt)} and ${p.b.map(fmt)}. Relative error ${fmt(p.error)}. Each panel is rescaled; the circle marks unit radius.</desc>` +
    axes(
      170,
      r1,
      "Saved states",
      line(...p.a, 100 / r1, "first") + line(...p.b, 100 / r1, "second-line"),
    ) +
    axes(
      phone ? 170 : 510,
      r2,
      "Relative rotation",
      line(...p.ideal, 100 / r2, "ideal-line") +
        line(...p.relative, 100 / r2, "first"),
      phone ? 490 : 158,
    );
}
function curve() {
  const maxM = 8192 - state.gap;
  let peak = 0,
    peakM = 0;
  const points = [];
  for (let m = 0; m <= maxM; m++) {
    const e = calculate(trace, m, m + state.gap).error;
    if (e > peak) {
      peak = e;
      peakM = m;
    }
    if (m % Math.max(1, Math.ceil(maxM / 255)) === 0 || m === maxM)
      points.push([m, e]);
  }
  const phone = matchMedia("(max-width:650px)").matches,
    span = phone ? 335 : 815;
  $("curve").setAttribute("viewBox", phone ? "0 0 450 180" : "0 0 900 210");
  const top = peak || 1,
    path = points
      .map(
        ([m, e], i) =>
          `${i ? "L" : "M"}${85 + (m / maxM) * span},${165 - (e / top) * 135}`,
      )
      .join(" ");
  $("curve").innerHTML =
    `<title>Relative error at separation ${state.gap}</title><line x1="85" y1="165" x2="${85 + span}" y2="165" class="axis"/><line x1="85" y1="30" x2="85" y2="165" class="axis"/><path d="${path}" fill="none" class="first" stroke-width="2.5"/><line x1="${85 + (state.m / maxM) * span}" y1="25" x2="${85 + (state.m / maxM) * span}" y2="165" class="second-line" stroke-dasharray="4 5"/><circle cx="${85 + (peakM / maxM) * span}" cy="30" r="4" fill="currentColor"/><text x="85" y="193" font-size="16">m = 0</text><text x="${85 + span}" y="193" text-anchor="end" font-size="16">m = ${maxM}</text><text x="8" y="35" font-size="14">${esc(fmt(peak))}</text><text x="32" y="165" font-size="14">0</text>`;
  $("curve-scale").textContent = `First position runs from m = 0 to m = ${maxM}, left to right. Relative error runs from 0 to ${fmt(peak)}, bottom to top.`;
  $("curve-summary").textContent =
    `Full-trace maximum for angle pair ${state.j + 1}: ${fmt(peak)} at m = ${peakM}. Dashed marker: your first position.`;
}
function render() {
  if (!trace || !verified) return;
  $("export").disabled = false;
  selected = calculate(trace, state.m, state.m + state.gap);
  const p = selected,
    direct = calculate(control, p.m, p.n);
  $("error-value").textContent = fmt(p.error);
  $("control-value").textContent = fmt(direct.error);
  $("norm-value").textContent = fmt(p.normDrift);
  const interval = { refresh64: 64, refresh256: 256 }[state.method];
  $("boundary-value").textContent = interval
    ? Math.floor(p.m / interval) === Math.floor(p.n / interval)
      ? "Same refresh block"
      : "Crosses a refresh boundary"
    : "No periodic refresh";
  const saved = current.gaps.find((g) => g.gap === state.gap);
  $("observation").textContent =
    p.m === saved.m && state.j === saved.frequency
      ? "Saved worst pair for this setting and separation."
      : "Derived pair from saved rounded states; no new experiment.";
  const b = current.budget_per_frequency;
  $("budget").textContent =
    `Through position 8192, per angle pair: ${b.recurrence_steps} recurrence updates, ${b.anchor_calls} direct anchors, ${b.normalization_calls} norm corrections. Mathematical counts only.`;
  for (const id of ["position", "position-number"]) {
    $(id).max = 8192 - state.gap;
    $(id).value = state.m;
    $(id).setCustomValidity("");
  }
  $("second-position").textContent = `n = ${p.n}`;
  $("coordinates").textContent =
    `Angle pair: ${state.j + 1}\nθ = ${p.theta}\nz_m = (${p.a.join(", ")})\nz_n = (${p.b.join(", ")})\nD = (${p.delta.join(", ")})\nq = (1, 0)\nk = (${p.k.join(", ")})\nAttained absolute score difference = ${p.error}\nDirect binary32 control at this pair = ${direct.error}`;
  diagram(p);
  curve();
}
function results() {
  const gap = Number($("table-gap").value);
  $("results-rows").innerHTML = study.settings
    .map((r) => {
      let g = r.gaps.find((x) => x.gap === gap);
      return `<tr><td>${r.width}</td><td>${r.precision}</td><td>${names[r.method]}</td><td>${fmt(g.maximum)}</td><td>${fmt(r.max_norm_drift)}</td><td><button data-inspect="${r.id}" data-gap="${gap}" aria-label="Inspect ${r.width} ${r.precision} ${names[r.method]}">Open pair</button></td></tr>`;
    })
    .join("");
  $("primary-table").innerHTML =
    '<div class="table-scroll" role="region" aria-label="Six primary comparisons" tabindex="0"><table><caption>Fixed primary: worst error at separation 750</caption><thead><tr><th>Width</th><th>Precision</th><th>Recurrence</th><th>Normalized</th><th>Difference</th></tr></thead><tbody>' +
    study.primary
      .map(
        (r) =>
          `<tr><td>${r.width}</td><td>${r.precision}</td><td>${fmt(r.recurrence)}</td><td>${fmt(r.normalized)}</td><td>${fmt(r.normalized_minus_recurrence)}</td></tr>`,
      )
      .join("") +
    "</tbody></table></div>";
}
function tab(name) {
  stop();
  document
    .querySelectorAll(".workspace")
    .forEach((x) => (x.hidden = x.id !== name));
  document.querySelectorAll("[data-tab]").forEach((x) => {
    if (x.dataset.tab === name) x.setAttribute("aria-current", "page");
    else x.removeAttribute("aria-current");
  });
}
function config() {
  return { state: { ...state }, note: reviewNote };
}
async function apply(saved) {
  const s = saved?.state;
  if (
    !s ||
    ![64, 128, 256].includes(s.width) ||
    !["binary16", "binary32"].includes(s.precision) ||
    !names[s.method] ||
    ![1, 50, 750, 2048].includes(s.gap) ||
    !Number.isInteger(s.j) ||
    s.j < 0 ||
    s.j >= s.width / 2 ||
    !Number.isInteger(s.m) ||
    s.m < 0 ||
    s.m > 8192 - s.gap ||
    typeof saved.note !== "string"
  )
    throw new Error("Saved review format is invalid.");
  state = { ...s };
  reviewNote = saved.note.slice(0, 4000);
  $("note").value = reviewNote;
  tab("bench");
  return await select(false);
}
function exportPair() {
  if ($("bench-data").hidden || !selected) return;
  const receipt = {
    ...config(),
    pair: selected,
    direct32: calculate(control, selected.m, selected.n),
    trace_sha256: asset(current).sha256,
    scope: study.scope,
    calculation:
      "Browser binary64 calculation from saved rounded states; no new hardware/model execution.",
    paper: "https://arxiv.org/abs/2507.09010v1",
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(receipt, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "phase-pair-review.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status("Review download prepared with its states, control and source assumptions.");
}
document.addEventListener("click", async (event) => {
  const b = event.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab(b.dataset.tab);
    return;
  }
  if (b.dataset.method) {
    state.method = b.dataset.method;
    select(false);
    return;
  }
  if (b.dataset.inspect) {
    const r = study.settings.find((r) => r.id === b.dataset.inspect);
    state = {
      ...state,
      width: r.width,
      precision: r.precision,
      method: r.method,
      gap: Number(b.dataset.gap),
    };
    tab("bench");
    select(true);
    return;
  }
  switch (b.id) {
    case "retry":
      if (study) { if (await select(false)) status("Saved data verified for the selected pair."); }
      else await boot();
      break;
    case "worst":
      select(true);
      break;
    case "theme": {
      document.documentElement.classList.toggle("dark");
      syncPresentation();
      break;
    }
    case "motion":
      off = !off;
      syncPresentation();
      document.documentElement.classList.toggle("motion-disabled", off);
      if (off) stop();
      break;
    case "stop":
      stop();
      break;
    case "play": {
      stop();
      if (state.m === 8192 - state.gap) {
        status("At the last valid position. Choose an earlier first position to play.");
        break;
      }
      if (off || reducedMotion.matches) {
        state.m = Math.min(state.m + 1, 8192 - state.gap);
        render();
        status("Motion is reduced: advanced one static step.");
        break;
      }
      let steps = 0;
      $("stop").disabled = false;
      timer = setInterval(() => {
        state.m = Math.min(state.m + 1, 8192 - state.gap);
        render();
        if (++steps === 40 || state.m === 8192 - state.gap) stop();
      }, 130);
      break;
    }
    case "save":
      try {
        localStorage.setItem(key, JSON.stringify(config()));
        status("Review saved in this browser.");
      } catch {
        status("Local storage is unavailable; use Export this pair.");
      }
      break;
    case "restore":
      try {
        const raw = localStorage.getItem(key);
        if (!raw) {
          status("No saved review in this browser.");
          break;
        }
        undo = config();
        const loaded = await apply(JSON.parse(raw));
        status(loaded ? "Saved review restored. Undo restore keeps your previous pair." : "Saved inputs selected, but trace data did not load. Retry to verify the pair before exporting.");
      } catch (e) {
        status(e.message);
      }
      break;
    case "undo":
      if (undo) {
        const previous = undo;
        undo = config();
        const loaded = await apply(previous);
        status(loaded ? "Previous review restored." : "Previous inputs selected, but trace data did not load. Retry to verify the pair.");
      } else status("Nothing to undo.");
      break;
    case "clear":
      try {
        localStorage.removeItem(key);
        status("Saved review cleared. The current pair is unchanged.");
      } catch {
        status("Local storage is unavailable.");
      }
      break;
    case "export":
      exportPair();
      break;
  }
});
document.addEventListener("change", (e) => {
  if (!study) return;
  if (e.target.id === "width") {
    state.width = Number(e.target.value);
    select(true);
  }
  if (e.target.name === "precision") {
    state.precision = e.target.value;
    select(true);
  }
  if (e.target.id === "gap") {
    state.gap = Number(e.target.value);
    select(true);
  }
  if (e.target.id === "frequency") {
    state.j = Number(e.target.value);
    select(false);
  }
  if (e.target.id === "table-gap") results();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "note") reviewNote = e.target.value;
  if (!["position", "position-number"].includes(e.target.id)) return;
  stop();
  const m = Number(e.target.value);
  if (
    e.target.value === "" ||
    !Number.isInteger(m) ||
    m < 0 ||
    m > 8192 - state.gap
  ) {
    e.target.setCustomValidity(
      "Choose an integer position inside the displayed range.",
    );
    $("export").disabled = true;
    status("Choose a valid integer position before exporting.");
    return;
  }
  e.target.setCustomValidity("");
  state.m = m;
  render();
});
window.addEventListener("resize", () => {
  if (trace && !$("bench-data").hidden) {
    diagram(selected);
    curve();
  }
});
reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) stop(); });
window.addEventListener("presentation-edit-open", stop);
document.addEventListener("focusin", event => { if (event.target.closest("button,input,select,textarea,a,summary")) stop(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
const phaseObserver = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) stop();
});
phaseObserver.observe($("phase"));
new MutationObserver(() => {
  stop();
  syncPresentation();
  syncDataView();
  if (study) {
    setup();
    results();
    ready(verified);
    if (verified) render();
    phaseObserver.disconnect();
    if ($("phase")) phaseObserver.observe($("phase"));
  }
}).observe($("ui-content"), { childList: true });
async function boot() {
  const own = ++metadataRequest;
  loadMessage = "Loading saved study…";
  loadError = "";
  ready(false);
  try {
    const response = await fetch("study.json", { cache: "no-cache" });
    if (!response.ok)
      throw new Error(`Study returned HTTP ${response.status}.`);
    const candidate = await response.json();
    if (own !== metadataRequest) return;
    if (candidate.settings?.length !== 36)
      throw new Error("Study cohort is incomplete.");
    study = candidate;
    results();
    await select(true);
  } catch (e) {
    if (own === metadataRequest) fail(e);
  }
}
syncPresentation();
boot();

document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key === "e") { event.preventDefault(); window.openEditor(); }
  if (event.key === "Escape") {
    if ($("ui-editor-modal").style.display !== "none") window.closeSourceEditor();
    else if ($("ui-edit-bar").style.display !== "none") window.cancelEdits();
  }
  if ((event.metaKey || event.ctrlKey) && event.key === "0") { event.preventDefault(); window.adjSize(1 - Number(document.documentElement.style.getPropertyValue("--font-scale") || 1)); }
});
