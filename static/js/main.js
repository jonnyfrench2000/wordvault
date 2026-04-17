/* ── Toast ───────────────────────────────────────────── */
let toastTimer;
function showToast(msg, type = "success") {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.className = "toast " + type;
  clearTimeout(toastTimer);
  requestAnimationFrame(() => {
    toast.classList.add("visible");
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
  });
}

/* ── Stats ───────────────────────────────────────────── */
async function loadStats() {
  try {
    const r = await fetch("/api/stats");
    const d = await r.json();
    document.getElementById("stat-total").textContent   = d.total;
    document.getElementById("stat-due").textContent     = d.due;
    document.getElementById("stat-learned").textContent = d.learned;
  } catch {}
}

/* ── Word list ───────────────────────────────────────── */
async function loadWords() {
  try {
    const r = await fetch("/api/words");
    const words = await r.json();
    renderWords(words);
  } catch {}
}

function renderWords(words) {
  const list = document.getElementById("words-list");
  if (!words.length) {
    list.innerHTML = '<p class="empty-state">No words saved yet. Start by looking one up above.</p>';
    return;
  }
  list.innerHTML = words.map(w => `
    <div class="word-item" id="word-${w.id}">
      <div class="word-item-main">
        <div>
          <span class="word-item-word">${w.word}</span>
          ${w.part_of_speech ? `<span class="word-item-pos">${w.part_of_speech}</span>` : ""}
        </div>
        <div class="word-item-def" title="${escHtml(w.definition)}">${escHtml(w.definition)}</div>
        <div class="word-item-meta">
          <span>Added ${w.added_at}</span>
          ${w.last_reviewed ? `<span>Reviewed ${w.last_reviewed}</span>` : "<span>Not yet reviewed</span>"}
          <span>Next: ${w.next_review}</span>
        </div>
      </div>
      <button class="word-item-delete" title="Remove word" onclick="deleteWord(${w.id})">✕</button>
    </div>
  `).join("");
}

function escHtml(s) {
  return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

async function deleteWord(id) {
  if (!confirm("Remove this word from your vault?")) return;
  await fetch(`/api/words/${id}`, { method: "DELETE" });
  document.getElementById(`word-${id}`)?.remove();
  await loadStats();
  const list = document.getElementById("words-list");
  if (!list.children.length) {
    list.innerHTML = '<p class="empty-state">No words saved yet. Start by looking one up above.</p>';
  }
  showToast("Word removed");
}

/* ── Lookup ───────────────────────────────────────────── */
let currentWord = null;

async function lookupWord() {
  const input = document.getElementById("word-input");
  const word = input.value.trim().toLowerCase();
  if (!word) return;

  const btn = document.getElementById("lookup-btn");
  const errEl = document.getElementById("lookup-error");
  const card = document.getElementById("result-card");

  btn.innerHTML = '<span class="spinner"></span>';
  btn.disabled = true;
  errEl.style.display = "none";
  card.style.display = "none";

  try {
    const r = await fetch(`/api/lookup?word=${encodeURIComponent(word)}`);
    const data = await r.json();

    if (!r.ok) {
      errEl.textContent = data.error || "Something went wrong.";
      errEl.style.display = "block";
      currentWord = null;
    } else {
      currentWord = data;
      document.getElementById("result-word").textContent     = data.word;
      document.getElementById("result-phonetic").textContent = data.phonetic || "";
      document.getElementById("result-pos").textContent      = data.part_of_speech || "";
      document.getElementById("result-def").textContent      = data.definition;

      const exWrap = document.getElementById("result-example-wrap");
      if (data.example) {
        document.getElementById("result-example").textContent = `"${data.example}"`;
        exWrap.style.display = "block";
      } else {
        exWrap.style.display = "none";
      }

      document.getElementById("save-btn").textContent = "Save to Vault";
      document.getElementById("save-btn").disabled = false;
      card.style.display = "block";
    }
  } catch {
    errEl.textContent = "Network error — please try again.";
    errEl.style.display = "block";
  } finally {
    btn.innerHTML = "Look up";
    btn.disabled = false;
  }
}

async function saveWord() {
  if (!currentWord) return;
  const btn = document.getElementById("save-btn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner" style="border-top-color:#fff"></span>';

  const r = await fetch("/api/words", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(currentWord),
  });
  const data = await r.json();

  if (r.ok) {
    showToast(data.message, "success");
    document.getElementById("result-card").style.display = "none";
    document.getElementById("word-input").value = "";
    currentWord = null;
    await loadWords();
    await loadStats();
  } else {
    showToast(data.error || "Could not save.", "error");
    btn.textContent = "Save to Vault";
    btn.disabled = false;
  }
}

/* ── Events ─────────────────────────────────────────────── */
document.getElementById("lookup-btn").addEventListener("click", lookupWord);
document.getElementById("word-input").addEventListener("keydown", e => {
  if (e.key === "Enter") lookupWord();
});
document.getElementById("save-btn").addEventListener("click", saveWord);
document.getElementById("discard-btn").addEventListener("click", () => {
  document.getElementById("result-card").style.display = "none";
  document.getElementById("word-input").value = "";
  currentWord = null;
});

/* ── Init ────────────────────────────────────────────────── */
loadStats();
loadWords();
