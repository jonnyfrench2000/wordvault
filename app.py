import os
import sqlite3
import requests
from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from datetime import datetime, date, timedelta
from functools import wraps

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-secret-change-in-production")
APP_PASSWORD = os.environ.get("APP_PASSWORD", "wordvault123")
DB_PATH = os.environ.get("DB_PATH", "wordvault.db")

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS words (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                word TEXT NOT NULL UNIQUE,
                phonetic TEXT,
                part_of_speech TEXT,
                definition TEXT NOT NULL,
                example TEXT,
                added_at TEXT NOT NULL,

                -- SM-2 spaced repetition fields
                ease_factor REAL NOT NULL DEFAULT 2.5,
                interval INTEGER NOT NULL DEFAULT 1,
                repetitions INTEGER NOT NULL DEFAULT 0,
                next_review TEXT NOT NULL,
                last_reviewed TEXT
            )
        """)
        db.commit()

init_db()

# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get("logged_in"):
            return redirect(url_for("login"))
        return f(*args, **kwargs)
    return decorated

@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        if request.form.get("password") == APP_PASSWORD:
            session["logged_in"] = True
            return redirect(url_for("index"))
        error = "Wrong password. Try again."
    return render_template("login.html", error=error)

@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))

# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------

@app.route("/")
@login_required
def index():
    return render_template("index.html")

@app.route("/review")
@login_required
def review():
    return render_template("review.html")

# ---------------------------------------------------------------------------
# API — word lookup
# ---------------------------------------------------------------------------

@app.route("/api/lookup")
@login_required
def lookup():
    word = request.args.get("word", "").strip().lower()
    if not word:
        return jsonify({"error": "No word provided"}), 400

    try:
        resp = requests.get(
            f"https://api.dictionaryapi.dev/api/v2/entries/en/{word}",
            timeout=5
        )
        if resp.status_code == 404:
            return jsonify({"error": f'No definition found for "{word}"'}), 404
        resp.raise_for_status()
        data = resp.json()[0]

        phonetic = data.get("phonetic", "")
        if not phonetic:
            for p in data.get("phonetics", []):
                if p.get("text"):
                    phonetic = p["text"]
                    break

        meanings = data.get("meanings", [])
        part_of_speech = ""
        definition = ""
        example = ""

        if meanings:
            m = meanings[0]
            part_of_speech = m.get("partOfSpeech", "")
            defs = m.get("definitions", [])
            if defs:
                definition = defs[0].get("definition", "")
                example = defs[0].get("example", "")

        return jsonify({
            "word": word,
            "phonetic": phonetic,
            "part_of_speech": part_of_speech,
            "definition": definition,
            "example": example,
        })
    except requests.exceptions.RequestException:
        return jsonify({"error": "Could not reach dictionary API. Check your connection."}), 503

# ---------------------------------------------------------------------------
# API — save word
# ---------------------------------------------------------------------------

@app.route("/api/words", methods=["POST"])
@login_required
def save_word():
    data = request.json
    word = data.get("word", "").strip().lower()
    if not word:
        return jsonify({"error": "Word is required"}), 400

    today = date.today().isoformat()
    try:
        with get_db() as db:
            db.execute("""
                INSERT INTO words
                    (word, phonetic, part_of_speech, definition, example, added_at, next_review)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                word,
                data.get("phonetic", ""),
                data.get("part_of_speech", ""),
                data.get("definition", ""),
                data.get("example", ""),
                today,
                today,
            ))
            db.commit()
        return jsonify({"success": True, "message": f'"{word}" saved!'})
    except sqlite3.IntegrityError:
        return jsonify({"error": f'"{word}" is already in your vault.'}), 409

# ---------------------------------------------------------------------------
# API — list all words
# ---------------------------------------------------------------------------

@app.route("/api/words")
@login_required
def list_words():
    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM words ORDER BY added_at DESC"
        ).fetchall()
    return jsonify([dict(r) for r in rows])

# ---------------------------------------------------------------------------
# API — delete word
# ---------------------------------------------------------------------------

@app.route("/api/words/<int:word_id>", methods=["DELETE"])
@login_required
def delete_word(word_id):
    with get_db() as db:
        db.execute("DELETE FROM words WHERE id = ?", (word_id,))
        db.commit()
    return jsonify({"success": True})

# ---------------------------------------------------------------------------
# API — words due for review today
# ---------------------------------------------------------------------------

@app.route("/api/review/due")
@login_required
def due_words():
    today = date.today().isoformat()
    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM words WHERE next_review <= ? ORDER BY next_review ASC",
            (today,)
        ).fetchall()
    return jsonify([dict(r) for r in rows])

# ---------------------------------------------------------------------------
# API — submit review rating (SM-2 algorithm)
# ---------------------------------------------------------------------------

@app.route("/api/review/<int:word_id>", methods=["POST"])
@login_required
def submit_review(word_id):
    """
    SM-2 algorithm grades:
      again=0, hard=1, good=3, easy=5
    """
    rating_map = {"again": 0, "hard": 1, "good": 3, "easy": 5}
    rating_label = request.json.get("rating", "good")
    q = rating_map.get(rating_label, 3)

    with get_db() as db:
        row = db.execute("SELECT * FROM words WHERE id = ?", (word_id,)).fetchone()
        if not row:
            return jsonify({"error": "Word not found"}), 404

        ef = row["ease_factor"]
        interval = row["interval"]
        reps = row["repetitions"]

        if q < 3:
            # Failed — reset repetitions, review again soon
            reps = 0
            if q == 0:  # again
                interval = 1
            else:       # hard
                interval = 1
        else:
            # Passed
            if reps == 0:
                interval = 1
            elif reps == 1:
                interval = 6
            else:
                interval = round(interval * ef)
            reps += 1

        # Update ease factor (stays >= 1.3)
        ef = max(1.3, ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))

        next_review = (date.today() + timedelta(days=interval)).isoformat()
        today = date.today().isoformat()

        db.execute("""
            UPDATE words
            SET ease_factor=?, interval=?, repetitions=?, next_review=?, last_reviewed=?
            WHERE id=?
        """, (ef, interval, reps, next_review, today, word_id))
        db.commit()

    return jsonify({
        "success": True,
        "next_review": next_review,
        "interval_days": interval,
    })

# ---------------------------------------------------------------------------
# API — stats
# ---------------------------------------------------------------------------

@app.route("/api/stats")
@login_required
def stats():
    today = date.today().isoformat()
    with get_db() as db:
        total = db.execute("SELECT COUNT(*) FROM words").fetchone()[0]
        due   = db.execute("SELECT COUNT(*) FROM words WHERE next_review <= ?", (today,)).fetchone()[0]
        learned = db.execute("SELECT COUNT(*) FROM words WHERE repetitions >= 3").fetchone()[0]
    return jsonify({"total": total, "due": due, "learned": learned})

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
