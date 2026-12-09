// Landing page instruments: live data channels, the contribution heatmap,
// the record timeline and a few small page behaviours (clock, scroll
// progress, copy button).
//
// Values reach the page through data-bind="path" attributes; each source
// calls setValue(path, value) and setState(channel, state). Elements with
// data-channel or data-watch follow a channel's loading/live/error state.
(function () {
  "use strict";

  const API_BASE = "https://api.kwlew.dev";
  const STARSOWN_POLL = 12000;
  const CONTRIB_URL = "https://github-contributions-api.jogruber.de/v4/kwlew?y=last";
  const EVENTS_URL = "https://api.github.com/users/kwlew/events/public?per_page=100";
  const GITHUB_STATS_URL = "/assets/data/github-stats.json";
  const HOUR = 60 * 60 * 1000;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const numberFormat = new Intl.NumberFormat("en-US");
  const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

  // ===== FETCH HELPERS =====
  async function fetchJSON(url, timeout = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const started = performance.now();

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      const ms = Math.round(performance.now() - started);
      if (!response.ok) {
        const error = new Error(`${url} returned ${response.status}`);
        error.status = response.status;
        error.ms = ms;
        throw error;
      }
      return { data: await response.json(), ms, status: response.status };
    } finally {
      clearTimeout(timer);
    }
  }

  function readCache(key, ttl) {
    try {
      const cached = JSON.parse(localStorage.getItem(key));
      if (cached && Date.now() - cached.savedAt < ttl) return cached;
    } catch (_) {
      // Storage can be disabled; live fetching still works without it.
    }
    return null;
  }

  function writeCache(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify({ data, savedAt: Date.now() }));
    } catch (_) {
      // A full or disabled localStorage should not break a channel.
    }
  }

  // Serve from localStorage while fresh; otherwise fetch, validate, cache.
  async function cachedJSON(url, key, ttl, validate = () => true) {
    const hit = readCache(key, ttl);
    if (hit) return hit;

    const { data } = await fetchJSON(url);
    if (!validate(data)) throw new TypeError(`Unexpected response from ${url}`);
    writeCache(key, data);
    return { data, savedAt: Date.now() };
  }

  // ===== BINDINGS =====
  const bound = new Map();
  document.querySelectorAll("[data-bind]").forEach(element => {
    const path = element.dataset.bind;
    if (!bound.has(path)) bound.set(path, []);
    bound.get(path).push(element);
  });

  function setValue(path, value) {
    for (const element of bound.get(path) || []) {
      element.textContent = typeof value === "number" ? numberFormat.format(value) : value;
    }
  }

  function blink(led) {
    if (!led || reduceMotion) return;
    led.classList.remove("blink");
    void led.offsetWidth;
    led.classList.add("blink");
  }

  function setState(channel, state, savedAt) {
    document.querySelectorAll(`[data-channel="${channel}"], [data-watch="${channel}"]`).forEach(element => {
      element.dataset.state = state;
      const age = element.querySelector("[data-age]");

      if (state === "live") {
        blink(element.querySelector(".led"));
        if (age) age.dataset.ts = String(savedAt || Date.now());
      } else if (state === "error" && age) {
        delete age.dataset.ts;
        age.textContent = "no signal";
      }
    });
    tickAges();
  }

  // ===== AGES =====
  function formatAge(ms) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    if (seconds < 5) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  function tickAges() {
    const now = Date.now();
    document.querySelectorAll("[data-age][data-ts]").forEach(element => {
      element.textContent = `updated ${formatAge(now - Number(element.dataset.ts))}`;
    });
    document.querySelectorAll("[data-rel][data-ts]").forEach(element => {
      element.textContent = formatAge(now - Number(element.dataset.ts));
    });
  }

  // ===== PAGE CHROME =====
  function initClock() {
    const clock = document.getElementById("clock");
    if (!clock) return;
    const format = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Fortaleza",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
    const tick = () => { clock.textContent = format.format(new Date()); };
    tick();
    setInterval(tick, 1000);
  }

  function initScrollProgress() {
    const bar = document.getElementById("scroll-progress");
    if (!bar) return;
    let queued = false;
    function update() {
      queued = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.setProperty("--progress", max > 0 ? String(Math.min(1, window.scrollY / max)) : "0");
    }
    const queue = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue, { passive: true });
    update();
  }

  function initCopy() {
    const button = document.getElementById("copy-email");
    const status = document.getElementById("copy-status");
    if (!button) return;
    let timer = null;

    function done(message) {
      button.textContent = message;
      button.classList.add("done");
      if (status) status.textContent = message === "Copied" ? "Email address copied" : "Email address selected";
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = "Copy";
        button.classList.remove("done");
      }, 1500);
    }

    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        done("Copied");
      } catch (_) {
        // No clipboard access (older browser or insecure context): select
        // the address so a manual copy is one keystroke away.
        const email = document.querySelector(".email");
        const range = document.createRange();
        range.selectNodeContents(email);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        done("Selected");
      }
    });
  }

  // ===== STARSOWN =====
  const sparkSamples = [];
  const SPARK_MAX = 60;
  let starsownTimer = null;

  function drawSparkline() {
    const svg = document.getElementById("so-spark");
    const count = document.getElementById("so-samples");
    if (count) count.textContent = `${sparkSamples.length} sample${sparkSamples.length === 1 ? "" : "s"}`;
    if (!svg) return;

    const max = Math.max(1, ...sparkSamples);
    const step = sparkSamples.length > 1 ? 100 / (sparkSamples.length - 1) : 0;
    const points = sparkSamples.map((value, index) => [
      sparkSamples.length > 1 ? index * step : 100,
      38 - (value / max) * 34
    ]);
    if (points.length === 1) points.unshift([0, points[0][1]]);

    const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
    svg.querySelector(".spark-line").setAttribute("d", line);
    svg.querySelector(".spark-area").setAttribute("d", `${line} L100 40 L0 40 Z`);
  }

  function renderStarsown(data) {
    const online = Number(data.online) || 0;
    const stars = Number(data.stars) || 0;
    const golden = Number(data.golden) || 0;
    const rainbow = Number(data.rainbow) || 0;

    setValue("starsown.online", online);
    setValue("starsown.stars", stars);
    setValue("starsown.golden", golden);
    setValue("starsown.rainbow", rainbow);
    setValue("starsown.goldenRarity", golden ? `1 golden for every ${Math.round(stars / golden)} stars` : "No golden stars yet");
    setValue("starsown.rainbowRarity", rainbow ? `1 rainbow for every ${Math.round(stars / rainbow)} stars` : "No rainbow stars yet");

    const idle = document.getElementById("so-idle");
    if (idle) {
      idle.textContent = online
        ? `${online === 1 ? "1 player" : `${numberFormat.format(online)} players`} in game right now`
        : "world idle, nobody playing right now";
    }

    sparkSamples.push(online);
    if (sparkSamples.length > SPARK_MAX) sparkSamples.shift();
    drawSparkline();
  }

  async function loadStarsown() {
    try {
      const { data } = await fetchJSON(`${API_BASE}/stats`);
      renderStarsown(data);
      setState("starsown", "live");
    } catch (_) {
      setState("starsown", "error");
    }
  }

  async function loadStarsownVersion() {
    try {
      const { data } = await fetchJSON(`${API_BASE}/version`);
      setValue("starsown.version", String(data.version || "?"));
    } catch (_) {
      setValue("starsown.version", "?");
    }
  }

  function scheduleStarsown() {
    clearInterval(starsownTimer);
    starsownTimer = setInterval(loadStarsown, STARSOWN_POLL);
  }

  // ===== GITHUB =====
  function streaks(days) {
    let longest = 0;
    let run = 0;
    for (const day of days) {
      run = day.count > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }

    // Today with no contributions yet does not break the current streak.
    let index = days.length - 1;
    if (index >= 0 && days[index].count === 0) index--;
    let current = 0;
    while (index >= 0 && days[index].count > 0) {
      current++;
      index--;
    }
    return { longest, current };
  }

  function renderHeatmap(days, total) {
    const heatmap = document.getElementById("heatmap");
    const months = document.getElementById("hm-months");
    const wrap = document.getElementById("heatmap-wrap");
    if (!heatmap || !months) return;

    const first = new Date(`${days[0].date}T00:00:00Z`);
    const pad = first.getUTCDay();
    const cells = document.createDocumentFragment();
    const labels = document.createDocumentFragment();

    for (let i = 0; i < pad; i++) {
      const blank = document.createElement("i");
      blank.className = "hm";
      blank.style.visibility = "hidden";
      cells.append(blank);
    }

    let lastLabelColumn = -3;
    days.forEach((day, index) => {
      const date = new Date(`${day.date}T00:00:00Z`);
      const column = Math.floor((pad + index) / 7);
      const cell = document.createElement("i");
      cell.className = "hm";
      cell.dataset.l = String(day.level);
      cell.style.setProperty("--c", String(column));
      cell.title = `${day.count} contribution${day.count === 1 ? "" : "s"} on ${dayFormat.format(date)}`;
      cells.append(cell);

      // Label a column with its month when the month starts in it, keeping
      // labels at least three columns apart so they never overlap.
      if (date.getUTCDate() === 1 && column - lastLabelColumn >= 3) {
        const label = document.createElement("span");
        label.textContent = monthFormat.format(date);
        label.style.gridColumn = String(column + 1);
        labels.append(label);
        lastLabelColumn = column;
      }
    });

    heatmap.replaceChildren(cells);
    months.replaceChildren(labels);
    if (wrap) wrap.setAttribute("aria-label", `Contribution heatmap: ${numberFormat.format(total)} contributions in the past year`);
    // On narrow screens the well scrolls; start at the most recent weeks.
    if (wrap) wrap.scrollLeft = wrap.scrollWidth;
  }

  async function loadContributions() {
    try {
      const { data, savedAt } = await cachedJSON(CONTRIB_URL, "kw:contributions", 6 * HOUR,
        body => body && Array.isArray(body.contributions) && body.contributions.length > 0);
      const days = data.contributions.slice().sort((a, b) => a.date.localeCompare(b.date));
      const total = Number(data.total && data.total.lastYear) || days.reduce((sum, day) => sum + day.count, 0);
      const { longest, current } = streaks(days);

      setValue("github.total", total);
      setValue("github.activeDays", days.filter(day => day.count > 0).length);
      setValue("github.days", days.length);
      setValue("github.longest", longest);
      setValue("github.current", current);
      renderHeatmap(days, total);
      setState("github", "live", savedAt);
    } catch (_) {
      setState("github", "error");
    }
  }

  async function loadEvents() {
    const feed = document.getElementById("gh-feed");
    try {
      const { data } = await cachedJSON(EVENTS_URL, "kw:events", 10 * 60 * 1000, Array.isArray);
      const latest = new Map();
      for (const event of data) {
        if (event.type !== "PushEvent") continue;
        const repo = event.repo.name.split("/")[1];
        if (!latest.has(repo)) latest.set(repo, event);
      }

      const haven = latest.get("Haven");
      for (const element of bound.get("github.push.Haven") || []) {
        if (haven) {
          element.dataset.rel = "";
          element.dataset.ts = String(Date.parse(haven.created_at));
        } else {
          element.textContent = "not recently";
        }
      }

      if (feed) {
        const rows = [...latest.values()].slice(0, 5).map(event => {
          const item = document.createElement("li");
          const link = document.createElement("a");
          const head = String(event.payload.head || "");
          link.href = head
            ? `https://github.com/${event.repo.name}/commit/${head}`
            : `https://github.com/${event.repo.name}`;
          link.target = "_blank";
          link.rel = "noopener noreferrer";

          const parts = [
            ["repo", event.repo.name.split("/")[1]],
            ["branch", String(event.payload.ref || "").replace("refs/heads/", "")],
            ["sha", head.slice(0, 7)],
            ["age", ""]
          ];
          for (const [name, text] of parts) {
            const span = document.createElement("span");
            span.className = name;
            span.textContent = text;
            if (name === "age") {
              span.dataset.rel = "";
              span.dataset.ts = String(Date.parse(event.created_at));
            }
            link.append(span);
          }
          item.append(link);
          return item;
        });
        if (rows.length) {
          feed.replaceChildren(...rows);
        } else {
          feed.replaceChildren(feedMessage("No public pushes in the last 90 days."));
        }
      }
      tickAges();
    } catch (_) {
      if (feed) feed.replaceChildren(feedMessage("Push feed is unavailable right now."));
      setValue("github.push.Haven", "unknown");
    }
  }

  function feedMessage(text) {
    const item = document.createElement("li");
    item.className = "readout-note";
    item.textContent = text;
    return item;
  }

  function loadGithub() {
    loadContributions();
    loadEvents();
  }

  // ===== LINES OF CODE (daily JSON from the stats workflow) =====
  async function loadGithubStats() {
    try {
      const { data } = await fetchJSON(GITHUB_STATS_URL);
      setValue("loc.added", Number(data.linesAdded) || 0);
      setValue("loc.repos", Number(data.repoCount) || 0);

      const list = document.getElementById("loc-repos");
      if (list && Array.isArray(data.repos)) {
        list.replaceChildren(...data.repos.filter(repo => repo.added > 0).map(repo => {
          const item = document.createElement("li");
          const count = document.createElement("b");
          count.textContent = numberFormat.format(repo.added);
          item.append(repo.name, count);
          return item;
        }));
      }

      const stamp = document.getElementById("stats-date");
      if (stamp && data.generatedAt) {
        stamp.textContent = `Stats updated ${dayFormat.format(new Date(data.generatedAt))}`;
      }
    } catch (_) {
      setValue("loc.added", "n/a");
      const stamp = document.getElementById("stats-date");
      if (stamp) stamp.textContent = "Stats unavailable";
    }
  }

  // ===== MODRINTH (rendered by modrinth-stats.js, mirrored here) =====
  window.addEventListener("kw:modrinth", event => {
    if (!event.detail) {
      setState("modrinth", "error");
      // The error message and its retry button live in the project list,
      // which sits inside the Details disclosure: open it so they show.
      const more = document.getElementById("live-more");
      if (more) more.open = true;
      return;
    }
    const { projects, totalDownloads, savedAt } = event.detail;
    const kmoney = projects.find(project => project.slug === "kmoney");
    setValue("modrinth.total", totalDownloads);
    setValue("modrinth.kmoney", kmoney ? Number(kmoney.downloads) || 0 : "--");
    renderMilestone(totalDownloads);
    setState("modrinth", "live", savedAt);
  });

  // Next round-number download target: 100, 250, 500, 1k, 2.5k, 5k, 10k...
  function milestoneAfter(total) {
    for (let scale = 100; ; scale *= 10) {
      for (const step of [1, 2.5, 5]) {
        if (scale * step > total) return scale * step;
      }
    }
  }

  function milestoneBefore(next) {
    const steps = [];
    for (let scale = 100; scale <= next; scale *= 10) {
      for (const step of [1, 2.5, 5]) steps.push(scale * step);
    }
    const lower = steps.filter(value => value < next);
    return lower.length ? lower[lower.length - 1] : 0;
  }

  function renderMilestone(total) {
    const block = document.getElementById("mr-milestone");
    const bar = document.getElementById("mr-milestone-bar");
    if (!block || !bar) return;

    const next = milestoneAfter(total);
    const previous = milestoneBefore(next);
    const progress = Math.max(0, Math.min(1, (total - previous) / (next - previous)));

    setValue("modrinth.nextMilestone", next);
    setValue("modrinth.prevMilestone", previous);
    setValue("modrinth.toGo", next - total);
    bar.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    block.hidden = false;

    const fill = bar.querySelector("span");
    fill.style.setProperty("--p", String(progress));
  }

  // ===== RECORD =====
  const BADGE_ORDER = ["world", "national", "gold", "silver", "bronze", "phase", "lost", "participant"];

  function expandYears(value) {
    return String(value)
      .split(",")
      .map(part => Number(part.trim()))
      .filter(year => Number.isFinite(year) && year > 0)
      .map(year => (year < 100 ? 2000 + year : year));
  }

  function initRecord() {
    const record = window.KW_RECORD;
    if (!record) return;
    const { ACHIEVEMENTS, PANELS } = record;
    const summaries = PANELS.personal.summaries.flat();

    // The tally comes straight from the record's summaries.
    const tally = document.getElementById("tally");
    if (tally) {
      tally.replaceChildren(...summaries.map(summary => {
        const item = document.createElement("li");
        const count = document.createElement("b");
        const label = document.createElement("span");
        item.className = summary.kind;
        count.textContent = String(Number(summary.count));
        label.textContent = summary.label;
        item.append(count, label);
        return item;
      }));
    }

    // Timeline: one square per dated result on the personal record.
    // Upcoming events are not results yet, so they are left out.
    const entries = [];
    let undated = 0;
    for (const id of PANELS.personal.cards) {
      const achievement = ACHIEVEMENTS[id];
      let groupYear = null;
      for (const result of achievement.results) {
        if (result.group) {
          groupYear = Number(result.group);
          continue;
        }
        if (/^upcoming$/i.test(result.text)) continue;

        const years = result.year ? expandYears(result.year) : (groupYear ? [groupYear] : []);
        if (!years.length) {
          undated++;
          continue;
        }
        const text = result.text.replace(/^\d+×\s*/, "");
        const what = result.label ? `${achievement.acronym} ${result.label}` : achievement.acronym;
        for (const year of years) {
          entries.push({ year, badge: result.badge, label: `${what}, ${year}: ${text}` });
        }
      }
    }
    renderTimeline(entries, undated);
  }

  function renderTimeline(entries, undated) {
    const timeline = document.getElementById("timeline");
    const columns = document.getElementById("tl-cols");
    const years = document.getElementById("tl-years");
    const readout = document.getElementById("tl-readout");
    const total = document.getElementById("tl-total");
    if (!timeline || !columns || !years || !entries.length) return;

    const first = Math.min(...entries.map(entry => entry.year));
    const last = Math.max(...entries.map(entry => entry.year));
    const span = last - first + 1;
    const template = `repeat(${span}, minmax(0, 1fr))`;
    columns.style.gridTemplateColumns = template;
    years.style.gridTemplateColumns = template;

    const defaultText = readout ? readout.textContent : "";
    const show = text => { if (readout) readout.textContent = text; };
    let k = 0;

    const columnNodes = [];
    const yearNodes = [];
    for (let year = first; year <= last; year++) {
      const results = entries
        .filter(entry => entry.year === year)
        .sort((a, b) => BADGE_ORDER.indexOf(a.badge) - BADGE_ORDER.indexOf(b.badge));

      const column = document.createElement("div");
      const count = document.createElement("span");
      const stack = document.createElement("div");
      column.className = "tl-col";
      column.tabIndex = 0;
      column.setAttribute("aria-label", `${year}: ${results.length} result${results.length === 1 ? "" : "s"}. ${results.map(entry => entry.label).join("; ")}`);
      count.className = "tl-count";
      count.textContent = String(results.length);
      stack.className = "tl-stack";

      for (const entry of results) {
        const square = document.createElement("span");
        square.className = `tl-sq ${entry.badge}`;
        square.style.setProperty("--k", String(k++));
        square.addEventListener("mouseenter", () => show(entry.label));
        stack.append(square);
      }

      column.addEventListener("focus", () => show(`${year}: ${results.map(entry => entry.label.replace(/, \d{4}:/, ":")).join(" / ")}`));
      column.addEventListener("mouseleave", () => show(defaultText));
      column.addEventListener("blur", () => show(defaultText));
      column.append(count, stack);
      columnNodes.push(column);

      const label = document.createElement("span");
      label.textContent = String(year);
      yearNodes.push(label);
    }

    columns.replaceChildren(...columnNodes);
    years.replaceChildren(...yearNodes);
    if (total) total.textContent = `${entries.length} results${undated ? `, ${undated} undated not shown` : ""}`;
  }

  // Days until RoboCup 2027 (Nuremberg, Jun 15 to 21), counted on the Fortaleza calendar.
  function initCountdown() {
    const element = document.getElementById("next-countdown");
    if (!element) return;
    const start = Date.UTC(2027, 5, 15);
    const end = Date.UTC(2027, 5, 21);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
    const [y, m, d] = today.split("-").map(Number);
    const now = Date.UTC(y, m - 1, d);
    const days = Math.round((start - now) / 86400000);

    if (now > end) {
      element.textContent = "results soon";
    } else if (now >= start) {
      element.textContent = "underway";
    } else if (days === 1) {
      element.textContent = "tomorrow";
    } else if (days <= 7) {
      element.textContent = "this week";
    } else {
      element.textContent = `in ${days} days`;
    }
  }

  // The heatmap is rendered while Details is closed, so it has no width yet to
  // scroll: start at the most recent weeks whenever the disclosure opens.
  const liveMore = document.getElementById("live-more");
  if (liveMore) {
    liveMore.addEventListener("toggle", () => {
      const wrap = document.getElementById("heatmap-wrap");
      if (liveMore.open && wrap) wrap.scrollLeft = wrap.scrollWidth;
    });
  }

  // ===== RETRY =====
  const retries = {
    starsown: loadStarsown,
    github: loadGithub
  };

  document.querySelectorAll("[data-retry]").forEach(button => {
    button.addEventListener("click", () => {
      const channel = button.dataset.retry;
      if (!retries[channel]) return;
      setState(channel, "loading");
      retries[channel]();
    });
  });

  // ===== INIT =====
  initRecord();
  initClock();
  initScrollProgress();
  initCopy();
  initCountdown();

  loadStarsown();
  loadStarsownVersion();
  scheduleStarsown();
  loadGithub();
  loadGithubStats();

  // Pause polling in background tabs and refresh immediately on return.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearInterval(starsownTimer);
    } else {
      loadStarsown();
      scheduleStarsown();
    }
  });

  setInterval(tickAges, 1000);
})();
