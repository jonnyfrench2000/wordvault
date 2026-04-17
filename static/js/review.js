/* ── State ───────────────────────────────────────────── */
let queue = [];
let current = 0;
let sessionRatings = { again: 0, hard: 0, good: 0, easy: 0 };

/* ── Elements ─────────────────────────────────────────── */
const $empty   = document.getElementById("review-empty");
const $progWrap = document.getElementById("review-progress-wrap");
const $cardWrap = document.getElementById("flashcard-wrap");
const $done    = document.getElementById("session-complete");
const $progFill  = document.getElementById("progress-fill");
const $progLabel = document.getElementById("progress-label");
const $progPct   = document.getElementById("progress-pct");

/* ── Load due words ───────────────────────────────────── */
async function loadDue() {
  const r = await fetch("/api/review/due");
  queue = await r.json();

  if (!queue.length) {
    $empty.style.display = "block";
    return;
  }

  $progWrap.style.display = "block";
  $cardWrap.style.display = "block";
  updateProgress();
  showCard(queue[current]);
}

/* ── Progress ─────────────────────────────────────────── */
function updateProgress() {
  const total = queue.length;
  const done  = current;
  const pct   = total ? Math.round((done / total) * 100) : 0;
  $progLabel.textContent = `${done} / ${total}`;
  $progPct.textContent   = `${pct}%`;
  $progFill.style.width  = `${pct}%`;
}

/* ── Show card ────────────────────────────────────────── */
function showCard(word) {
  document.getElementById("fc-word").textContent    = word.word;
  document.getElementById("fc-phonetic").textContent = word.phonetic || "";
  document.getElementById("fc-pos").textContent     = word.part_of_speech || "";

  document.getElementById("fc-word-back").textContent = word.word;
  document.getElementById("fc-definition").textContent = word.definition;

  const exEl = document.getElementById("fc-example");
  if (word.example) {
    exEl.textContent = `"${word.example}"`;
    exEl.style.display = "block";
  } else {
    exEl.style.display = "none";
  }

  // Show front, hide back
  document.querySelector(".flashcard-front").style.display = "flex";
  document.getElementById("flashcard-back").style.display  = "none";

  // Update interval hints on rating buttons
  updateIntervalHints(word);
}

/* ── Interval hints ───────────────────────────────────── */
function updateIntervalHints(word) {
  const ef  = word.ease_factor   || 2.5;
  const iv  = word.interval      || 1;
  const rps = word.repetitions   || 0;

  // Simulate what SM-2 would produce for each rating
  function calcInterval(q) {
    let newIv = iv, newEf = ef, newRps = rps;
    if (q < 3) {
      newIv = 1; newRps = 0;
    } else {
      if (newRps === 0) newIv = 1;
      else if (newRps === 1) newIv = 6;
      else newIv = Math.round(iv * ef);
      newRps++;
    }
    newEf = Math.max(1.3, ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    return newIv;
  }

  function fmtIv(days) {
    if (days === 0) return "today";
    if (days === 1) return "+1 day";
    if (days < 7)  return `+${days} days`;
    if (days === 7) return "+1 week";
    if (days < 30) return `+${Math.round(days/7)} wks`;
    return `+${Math.round(days/30)} mo`;
  }

  const hints = {
    again: fmtIv(0),
    hard:  fmtIv(1),
    good:  fmtIv(calcInterval(3)),
    easy:  fmtIv(calcInterval(5)),
  };

  document.querySelectorAll(".rating-btn").forEach(btn => {
    const rt = btn.dataset.rating;
    btn.querySelector(".rating-interval").textContent = hints[rt] || "";
  });
}

/* ── Reveal ───────────────────────────────────────────── */
document.getElementById("reveal-btn").addEventListener("click", () => {
  document.querySelector(".flashcard-front").style.display = "none";
  document.getElementById("flashcard-back").style.display  = "flex";
});

/* ── Rating ───────────────────────────────────────────── */
document.querySelectorAll(".rating-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const rating = btn.dataset.rating;
    const word   = queue[current];

    // Disable buttons to prevent double-tap
    document.querySelectorAll(".rating-btn").forEach(b => b.disabled = true);

    await fetch(`/api/review/${word.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });

    sessionRatings[rating]++;
    current++;
    updateProgress();

    if (current >= queue.length) {
      showSessionComplete();
    } else {
      // Animate card out and next in
      const card = document.getElementById("flashcard");
      card.style.opacity = "0";
      card.style.transform = "translateY(12px)";
      card.style.transition = "opacity .15s, transform .15s";
      setTimeout(() => {
        showCard(queue[current]);
        document.querySelectorAll(".rating-btn").forEach(b => b.disabled = false);
        card.style.opacity = "1";
        card.style.transform = "translateY(0)";
      }, 160);
    }
  });
});

/* ── Session complete ─────────────────────────────────── */
function showSessionComplete() {
  $cardWrap.style.display = "none";
  $done.style.display = "block";

  const total = Object.values(sessionRatings).reduce((a, b) => a + b, 0);
  const passed = sessionRatings.good + sessionRatings.easy;
  const summary = document.getElementById("session-summary");
  summary.textContent =
    `You reviewed ${total} word${total !== 1 ? "s" : ""}. ` +
    `${passed} rated good or easy, ${sessionRatings.hard} hard, ${sessionRatings.again} again.`;
}

/* ── Init ─────────────────────────────────────────────── */
loadDue();
