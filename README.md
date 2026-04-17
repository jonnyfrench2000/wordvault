# WordVault 📖

A personal English vocabulary app with spaced repetition (SM-2 algorithm, same as Anki).

## Features
- Look up any word → auto-fetches definition, phonetic, part of speech, and example sentence
- Save words to your personal vault
- Review with flashcards using **Again / Hard / Good / Easy** ratings
- SM-2 algorithm calculates next review date automatically
- Password protected
- Mobile-friendly (great for bus/train)

---

## Run locally (Ubuntu)

### 1. Open a terminal in VS Code and navigate to the project folder
```bash
cd ~/wordvault   # or wherever you placed the project
```

### 2. Create a virtual environment
```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Set your password (optional — default is `wordvault123`)
```bash
export APP_PASSWORD="your-chosen-password"
```

### 5. Run the app
```bash
python app.py
```

Open your browser at **http://localhost:5000**

---

## Deploy to Render (free, cloud hosting)

Render gives you a free web service with persistent storage. Perfect for personal use.

### Step 1 — Push to GitHub
```bash
cd ~/wordvault
git init
git add .
git commit -m "Initial WordVault"
```
Create a new repo on github.com, then:
```bash
git remote add origin https://github.com/YOUR_USERNAME/wordvault.git
git push -u origin main
```

### Step 2 — Create account on Render
Go to **https://render.com** and sign up (free).

### Step 3 — New Web Service
1. Click **New → Web Service**
2. Connect your GitHub account and select the `wordvault` repo
3. Render will detect `render.yaml` automatically

### Step 4 — Set your password
In the Render dashboard, go to **Environment** and add:
- `APP_PASSWORD` = your chosen password

### Step 5 — Deploy
Click **Deploy**. In ~2 minutes your app will be live at a URL like:
`https://wordvault-xxxx.onrender.com`

> **Note on free tier**: Render's free tier spins down after 15 minutes of inactivity.
> The first visit after a sleep takes ~30 seconds to wake up. This is normal and free.
> Your data is safe on the persistent disk.

---

## How the SM-2 Algorithm Works

Each word has an **ease factor** (starts at 2.5) and an **interval** (days until next review).

| Rating | Meaning | What happens |
|--------|---------|-------------|
| Again  | Forgot completely | Reset to 1 day |
| Hard   | Remembered with difficulty | 1 day, ease factor drops |
| Good   | Remembered correctly | Interval multiplies by ease factor |
| Easy   | Too easy | Larger interval, ease factor rises |

Over time, words you know well get reviewed less frequently (weeks → months).
Words you struggle with come back quickly until they stick.

---

## Project Structure

```
wordvault/
├── app.py              # Flask backend + SM-2 logic
├── requirements.txt    # Python dependencies
├── render.yaml         # Render deployment config
├── templates/
│   ├── base.html       # Shared layout
│   ├── login.html      # Login page
│   ├── index.html      # Add words page
│   └── review.html     # Flashcard review page
└── static/
    ├── css/style.css   # All styles
    └── js/
        ├── main.js     # Add/lookup logic
        └── review.js   # Flashcard + SM-2 UI logic
```
