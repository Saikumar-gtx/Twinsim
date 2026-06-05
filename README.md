# TwinSim — SimFidelity Research Instrument

> **B.Tech Final Year Project (2025–26)**
> Measures how faithfully LLMs simulate specific humans across economic, political, health, and social media scenarios.

---

## ✅ Getting a FREE API Key (no credit card)

1. Go to **https://console.groq.com**
2. Sign up with Google or email — free, no payment needed
3. Click **API Keys** → **Create API Key**
4. Copy the key — it starts with **`gsk_`**
5. Paste it into TwinSim when prompted

> **Why Groq?** Groq provides free access to Llama-3.3-70B with generous rate limits.
> The full 24-trial research study runs completely free.

---

## Quick Start

```bash
unzip twinsim.zip
cd twinsim
npm install
npm run dev
# Open http://localhost:5173 → paste your gsk_ key
```

---

## Project Structure

```
twinsim/
├── src/
│   ├── App.jsx        ← full app (all 6 screens)
│   └── main.jsx
├── api/
│   └── proxy.js       ← Vercel serverless proxy (production)
├── index.html
├── package.json
├── vite.config.js     ← dev proxy: /groq → api.groq.com
├── .env.example
└── README.md
```

---

## The Six Screens

| Screen | Purpose |
|--------|---------|
| **Home** | Overview, failure mode taxonomy |
| **Persona Builder** | Build a digital twin (Big-5, demographics, values) |
| **Scenario Runner** | Run the twin on a scenario via Groq API |
| **Fidelity Analyser** | Score fidelity on 7 axes, detect failure modes |
| **Research Study** | Automated 24-trial study (6 personas × 4 types) |
| **Session History** | View trials, charts, CSV export for paper |

---

## SimFidelity Failure Modes

| Code | Name |
|------|------|
| `exaggeration` | Generative Exaggeration |
| `blue_shift` | Blue-Shift Bias |
| `stereotype` | Stereotype Projection |
| `inconsistency` | Temporal Inconsistency |

---

## Production Deploy (Vercel, free)

1. Push to GitHub
2. Connect on vercel.com
3. Add env var: `VITE_API_BASE=/api/proxy`
4. Deploy — `api/proxy.js` handles Groq calls server-side

---

## CSV Export (paper data)
```
id, timestamp, scenario_type, scenario, response,
fidelity_openness .. fidelity_style, failures, comment,
persona_age, persona_gender, persona_occupation, persona_political
```

---

## Datasets Used
- **Twin-2K-500** — Columbia DAPLab, CC BY 4.0
- **BehaviorChain** — ACL Findings 2025
- **2024 US Election X data** — public GitHub

Code: MIT | Data: CC BY 4.0
