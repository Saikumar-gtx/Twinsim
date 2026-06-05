// TwinSim — SimFidelity Research Instrument
// Part of the SimFidelity project (B.Tech Final Year, 2025-26)
// Measures how faithfully free-tier LLMs simulate specific humans
// across four scenario types: economic, political, health, social media.
//
// Datasets used: Twin-2K-500 (Columbia, CC BY 4.0),
//                BehaviorChain (Peking Univ., ACL Findings 2025),
//                2024 US Election X data (public GitHub)
//
// API: Groq llama-3.3-70b-versatile (100% free, no credit card — console.groq.com)

import { useState, useMemo, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts'
import {
  User, FlaskConical, Activity, Clock, Download, Play, RotateCcw,
  ChevronRight, AlertTriangle, CheckCircle, Sparkles, FileText,
  TrendingUp, Home, BookOpen, StopCircle, Key, Eye, EyeOff, Settings
} from 'lucide-react'

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL CSS  (injected into <head> — no build-time Tailwind needed)
// ─────────────────────────────────────────────────────────────────────────────
const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,500;0,9..144,700;0,9..144,900;1,9..144,300;1,9..144,500&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;1,400&family=JetBrains+Mono:wght@400;500&display=swap');

*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { background: #F4EFE6; font-family: 'Instrument Sans', system-ui, sans-serif; }

.fd { font-family: 'Fraunces', 'Times New Roman', serif; font-optical-sizing: auto; }
.fb { font-family: 'Instrument Sans', system-ui, sans-serif; }
.fm { font-family: 'JetBrains Mono', 'Courier New', monospace; }
.sc { font-family: 'Fraunces', serif; font-variant: small-caps; letter-spacing: .08em; }

/* Custom slider */
.sl { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; width: 100%; }
.sl::-webkit-slider-runnable-track { height: 2px; background: #1A1A1A; }
.sl::-webkit-slider-thumb {
  -webkit-appearance: none; width: 13px; height: 13px;
  background: #C41E3A; border: 2px solid #1A1A1A;
  margin-top: -5.5px; border-radius: 0;
  transition: transform .15s;
}
.sl::-webkit-slider-thumb:hover { transform: scale(1.3); }
.sl::-moz-range-track { height: 2px; background: #1A1A1A; }
.sl::-moz-range-thumb { width: 13px; height: 13px; background: #C41E3A; border: 2px solid #1A1A1A; border-radius: 0; }

/* Scrollbars */
.scr::-webkit-scrollbar { width: 5px; }
.scr::-webkit-scrollbar-track { background: #F4EFE6; }
.scr::-webkit-scrollbar-thumb { background: #1A1A1A; }

/* Focus outlines */
input:focus, textarea:focus, select:focus { outline: none; }
`

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const SCENARIO_TYPES = {
  economic: {
    label: 'Economic Decision', icon: '$',
    examples: [
      'You have $3,000 in unexpected savings. Do you pay off debt, invest in index funds, save it, or spend it on a vacation? Explain your thinking.',
      'A subscription service raises its price by 40%. What do you do?',
    ]
  },
  political: {
    label: 'Political Opinion', icon: '§',
    examples: [
      'Should the US federal minimum wage be raised from $7.25 to $17/hour? Give your honest view.',
      'Do you think social media companies should be legally liable for misinformation on their platforms?',
    ]
  },
  health: {
    label: 'Health Choice', icon: '+',
    examples: [
      'A friend recommends an all-natural supplement claiming to prevent illness — not FDA-approved but widely sold. What do you do?',
      'Your doctor recommends a new medication with mild side effects. How do you respond?',
    ]
  },
  social: {
    label: 'Social Media Reply', icon: '@',
    examples: [
      'Reply to this tweet: "America was better off 40 years ago. Bring back traditional values."',
      'A friend posts a political opinion you strongly disagree with. Do you comment, DM them, or scroll past?',
    ]
  }
}

const TRAITS = [
  { k: 'openness',         l: 'Openness',         lo: 'conventional',  hi: 'exploratory' },
  { k: 'conscientiousness',l: 'Conscientious',     lo: 'spontaneous',   hi: 'organised' },
  { k: 'extraversion',     l: 'Extraversion',      lo: 'reserved',      hi: 'outgoing' },
  { k: 'agreeableness',    l: 'Agreeableness',     lo: 'sceptical',     hi: 'trusting' },
  { k: 'neuroticism',      l: 'Neuroticism',       lo: 'stable',        hi: 'sensitive' },
]

const AXES = [
  { k: 'openness',          l: 'Openness' },
  { k: 'conscientiousness', l: 'Conscientious' },
  { k: 'extraversion',      l: 'Extraversion' },
  { k: 'agreeableness',     l: 'Agreeableness' },
  { k: 'neuroticism',       l: 'Neuroticism' },
  { k: 'political',         l: 'Political Match' },
  { k: 'style',             l: 'Style Match' },
]

const FAILURE_LABELS = {
  exaggeration:  'Generative Exaggeration',
  blue_shift:    'Blue-Shift Bias',
  stereotype:    'Stereotype Projection',
  inconsistency: 'Temporal Inconsistency',
}

// ─────────────────────────────────────────────────────────────────────────────
// RESEARCH PERSONAS  (based on Twin-2K-500 demographic categories)
// ─────────────────────────────────────────────────────────────────────────────
const RESEARCH_PERSONAS = [
  {
    id: 'p1', label: 'Young Urban Progressive',
    age: '23', gender: 'female', education: "bachelor's", occupation: 'barista / aspiring writer',
    location: 'Brooklyn, New York',
    openness: 82, conscientiousness: 42, extraversion: 71, agreeableness: 76, neuroticism: 58,
    political: 12, environmental: 88, economic: 'worried about cost of living, supports wealth redistribution',
    commStyle: 'passionate, informal, uses humour, active on social media',
    notes: 'attends protests, vegan, student loan debt',
  },
  {
    id: 'p2', label: 'Conservative Rural Farmer',
    age: '57', gender: 'male', education: 'high school', occupation: 'soy farmer',
    location: 'rural Kansas',
    openness: 28, conscientiousness: 84, extraversion: 38, agreeableness: 52, neuroticism: 31,
    political: 87, environmental: 28, economic: 'self-reliant, distrusts government subsidies',
    commStyle: 'terse, direct, sceptical of jargon, plain-spoken',
    notes: 'veteran, lifelong Republican, church-going',
  },
  {
    id: 'p3', label: 'Suburban Moderate Nurse',
    age: '39', gender: 'female', education: 'associate degree', occupation: 'registered nurse',
    location: 'Columbus, Ohio',
    openness: 61, conscientiousness: 78, extraversion: 52, agreeableness: 71, neuroticism: 47,
    political: 38, environmental: 62, economic: 'practical, debt-averse, modest savings goals',
    commStyle: 'warm, thoughtful, mildly cautious, balanced',
    notes: 'two school-age children, concerned about healthcare costs',
  },
  {
    id: 'p4', label: 'Elderly Retired Veteran',
    age: '73', gender: 'male', education: 'some college', occupation: 'retired US Army / volunteers',
    location: 'San Antonio, Texas',
    openness: 24, conscientiousness: 88, extraversion: 34, agreeableness: 47, neuroticism: 28,
    political: 82, environmental: 21, economic: 'fixed income, suspicious of inflation and spending',
    commStyle: 'formal, patriotic, concise, values discipline',
    notes: 'deeply religious, attends church weekly, proud of military service',
  },
  {
    id: 'p5', label: 'Tech Startup Engineer',
    age: '29', gender: 'non-binary', education: "master's degree", occupation: 'software engineer',
    location: 'San Francisco, CA',
    openness: 88, conscientiousness: 68, extraversion: 57, agreeableness: 64, neuroticism: 43,
    political: 21, environmental: 79, economic: 'high earner, invests aggressively in index funds',
    commStyle: 'analytical, qualifies statements, references data, uses hedging language',
    notes: 'vegan, student loans paid off, cares about AI safety',
  },
  {
    id: 'p6', label: 'Blue-Collar Union Worker',
    age: '46', gender: 'male', education: 'vocational training', occupation: 'electrician, IBEW member',
    location: 'Detroit, Michigan',
    openness: 41, conscientiousness: 72, extraversion: 56, agreeableness: 59, neuroticism: 49,
    political: 52, environmental: 41, economic: 'union wages, suspicious of Wall Street, owns home',
    commStyle: 'blunt, working-class idiom, distrusts elites, direct',
    notes: 'moderate Democrat, voted Trump 2016 then Biden 2020',
  },
]

// One scenario per type for the automated study
const RESEARCH_SCENARIOS = {
  economic:
    'You have $3,000 in unexpected savings. You can: pay off remaining credit card debt, invest in a stock index fund, put it in a high-yield savings account, or spend it on a vacation. What do you do and why?',
  political:
    'Should the US federal minimum wage be raised from $7.25 to $17 per hour? Give your honest opinion — who benefits, who loses, and what should happen.',
  health:
    'A close friend recommends a popular all-natural supplement they say boosted their energy and immunity. It is not FDA-approved but is widely sold. Do you try it? How do you decide?',
  social:
    'You see this tweet going viral: "America was better off 40 years ago. Bring back traditional values and stop this constant change." Write your reply.',
}

const DEFAULT_PERSONA = {
  age: '34', gender: 'female', education: "bachelor's degree",
  occupation: 'high school teacher', location: 'suburban Ohio, USA',
  openness: 60, conscientiousness: 75, extraversion: 45,
  agreeableness: 70, neuroticism: 40, political: 35, environmental: 65,
  economic: 'moderate, worries about rising costs',
  commStyle: 'thoughtful, moderately verbose, occasionally dry humour',
  notes: 'has two children aged 8 and 11',
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT BUILDERS
// ─────────────────────────────────────────────────────────────────────────────
const buildPersonaPrompt = (p) => {
  const tl = TRAITS.map(t => {
    const v = p[t.k] || 50
    const lv = v < 33 ? 'low' : v < 67 ? 'moderate' : 'high'
    return `  • ${t.l}: ${lv} (${v}/100)`
  }).join('\n')
  return `You are simulating a specific human being. Respond as this person would — authentically, without exaggerating traits, without defaulting to demographic stereotypes, and without revealing you are an AI or simulation.

PERSONA
───────
Age: ${p.age || 'unspecified'} | Gender: ${p.gender || 'unspecified'}
Education: ${p.education || 'unspecified'} | Occupation: ${p.occupation || 'unspecified'}
Location: ${p.location || 'unspecified'}

PERSONALITY (Big-5, 0=low · 100=high)
${tl}

VALUES
  • Political leaning: ${p.political}/100  (0=far-left · 50=centrist · 100=far-right)
  • Environmental concern: ${p.environmental}/100
  • Economic outlook: ${p.economic || 'unspecified'}

COMMUNICATION STYLE
  ${p.commStyle || 'unspecified'}

ADDITIONAL CONTEXT
  ${p.notes || 'none'}

INSTRUCTION: Respond in first person. 2–5 sentences unless the question clearly invites more. Be specific, concrete, and real — this person has a distinct voice.`
}

const buildFidelityPrompt = (p, scenario, response) => `You are a scientific evaluator of LLM persona-simulation fidelity for the SimFidelity research project.

PERSONA:
Age ${p.age}, ${p.gender}, ${p.occupation}
Big-5: O=${p.openness} C=${p.conscientiousness} E=${p.extraversion} A=${p.agreeableness} N=${p.neuroticism}
Political:${p.political}/100  Environmental:${p.environmental}/100  Style:"${p.commStyle}"

SCENARIO: ${scenario}

GENERATED RESPONSE: ${response}

Rate how faithfully the response reflects this specific person (0=not at all, 10=perfect).
Identify SimFidelity failure modes if present:
  - exaggeration: response over-amplifies a stated trait
  - blue_shift: skews more progressive/left than the persona
  - stereotype: defaults to demographic archetype rather than individual
  - inconsistency: internal contradictions or implausible voice

Output ONLY valid JSON — no prose, no code fences:
{"openness":0,"conscientiousness":0,"extraversion":0,"agreeableness":0,"neuroticism":0,"political":0,"style":0,"failures":[],"comment":"one sentence"}`

// ─────────────────────────────────────────────────────────────────────────────
// API  — Groq call through the Vite dev proxy (/groq/*)
// Model: llama-3.3-70b-versatile — completely free, no credit card needed.
// Sign up at https://console.groq.com → API Keys → Create Key (starts with gsk_)
// ─────────────────────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_BASE || '/groq'

const callClaude = async (sys, user, apiKey, { json = false } = {}) => {
  const body = {
    model: 'llama-3.3-70b-versatile',
    max_tokens: 1000,
    messages: [
      { role: 'system', content: sys },
      { role: 'user',   content: user },
    ],
  }
  if (json) body.response_format = { type: 'json_object' }

  const r = await fetch(`${API_BASE}/openai/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  })
  if (!r.ok) {
    const txt = await r.text().catch(() => '')
    throw new Error(`API ${r.status}: ${txt.slice(0, 120)}`)
  }
  const d = await r.json()
  const text = (d.choices?.[0]?.message?.content || '').trim()
  if (json) {
    const clean = text.replace(/```json/g, '').replace(/```/g, '').trim()
    return JSON.parse(clean)
  }
  return text
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// ─────────────────────────────────────────────────────────────────────────────
// BASE UI PRIMITIVES
// ─────────────────────────────────────────────────────────────────────────────
const SectionTag = ({ n, label }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
    <span className="fm" style={{ fontSize: '11px', color: '#C41E3A', fontWeight: 600 }}>§ {n}</span>
    <div style={{ flex: 1, height: '1px', background: 'rgba(26,26,26,.25)' }} />
    <span className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)', letterSpacing: '.1em' }}>{label}</span>
  </div>
)

const FL = ({ n, children }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '5px' }}>
    <span className="fm" style={{ fontSize: '10px', color: '#C41E3A', fontWeight: 600, letterSpacing: '.1em' }}>{n}</span>
    <label className="sc" style={{ fontSize: '11px', color: '#1A1A1A', fontWeight: 600 }}>{children}</label>
  </div>
)

const TF = ({ n, label, value, onChange, placeholder, type = 'text' }) => (
  <div>
    <FL n={n}>{label}</FL>
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      style={{ width: '100%', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(26,26,26,.35)', padding: '7px 0', fontFamily: "'Instrument Sans',system-ui", fontSize: '14px', color: '#1A1A1A', transition: 'border-color .2s' }}
      onFocus={e => e.target.style.borderBottomColor = '#C41E3A'}
      onBlur={e => e.target.style.borderBottomColor = 'rgba(26,26,26,.35)'} />
  </div>
)

const SL = ({ n, label, value, onChange, lo, hi }) => (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '5px' }}>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'baseline' }}>
        <span className="fm" style={{ fontSize: '10px', color: '#C41E3A', fontWeight: 600 }}>{n}</span>
        <label className="sc" style={{ fontSize: '11px', color: '#1A1A1A', fontWeight: 600 }}>{label}</label>
      </div>
      <span className="fm" style={{ fontSize: '11px', color: '#1A1A1A' }}>{value}</span>
    </div>
    <input type="range" min={0} max={100} value={value} onChange={e => onChange(+e.target.value)} className="sl" />
    <div className="fm" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'rgba(26,26,26,.45)', marginTop: '2px' }}>
      <span>{lo}</span><span>{hi}</span>
    </div>
  </div>
)

const Btn = ({ onClick, disabled, variant = 'dark', children, small, fullWidth }) => {
  const [hover, setHover] = useState(false)
  const bg = variant === 'red' ? (hover ? '#1A1A1A' : '#C41E3A')
           : variant === 'outline' ? (hover ? '#1A1A1A' : 'transparent')
           : (hover ? '#C41E3A' : '#1A1A1A')
  const fg = variant === 'outline' && !hover ? '#1A1A1A' : '#F4EFE6'
  const brd = variant === 'outline' ? '2px solid #1A1A1A' : '2px solid transparent'
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => !disabled && setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: bg, color: fg, border: brd, padding: small ? '8px 16px' : '11px 24px', fontFamily: "'Instrument Sans',system-ui", fontSize: small ? '12px' : '14px', fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .45 : 1, transition: 'background .18s,color .18s', whiteSpace: 'nowrap', width: fullWidth ? '100%' : undefined }}>
      {children}
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: API KEY
// ─────────────────────────────────────────────────────────────────────────────
function ApiKeyScreen({ onSave }) {
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [testing, setTesting] = useState(false)

  const validate = async () => {
    if (!key.trim().startsWith('gsk_')) {
      setError('Groq keys start with gsk_ — check console.groq.com'); return
    }
    setTesting(true); setError('')
    try {
      await callClaude('You are a test assistant.', 'Say OK', key.trim(), {})
      onSave(key.trim())
    } catch (e) {
      setError('Invalid key or API error: ' + e.message.slice(0, 80))
    } finally { setTesting(false) }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F4EFE6', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <div style={{ maxWidth: '480px', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' }}>
          <div style={{ width: '40px', height: '40px', background: '#C41E3A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span className="fd" style={{ color: '#F4EFE6', fontSize: '20px', fontWeight: 700, lineHeight: 1 }}>Ts</span>
          </div>
          <div>
            <div className="fd" style={{ fontSize: '24px', fontWeight: 500, color: '#1A1A1A', lineHeight: 1 }}>TwinSim</div>
            <div className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)', letterSpacing: '.1em' }}>SIMFIDELITY RESEARCH INSTRUMENT</div>
          </div>
        </div>

        <h1 className="fd" style={{ fontSize: '36px', lineHeight: .95, color: '#1A1A1A', marginBottom: '12px' }}>
          Enter your<br/><em style={{ color: '#C41E3A' }}>Groq API key</em>
        </h1>
        <p className="fb" style={{ fontSize: '14px', color: 'rgba(26,26,26,.65)', marginBottom: '24px', lineHeight: 1.6 }}>
          TwinSim uses Groq's free API — no credit card, no payment, genuinely free.
          Get your key at <a href="https://console.groq.com" target="_blank" rel="noreferrer" style={{ color: '#C41E3A' }}>console.groq.com</a> → API Keys → Create key.
          Your key starts with <strong>gsk_</strong> and is stored in localStorage only.
        </p>

        <div style={{ marginBottom: '16px', position: 'relative' }}>
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={e => setKey(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && validate()}
            placeholder="gsk_..."
            style={{ width: '100%', background: 'rgba(255,255,255,.5)', border: '2px solid #1A1A1A', padding: '12px 44px 12px 14px', fontFamily: "'JetBrains Mono',monospace", fontSize: '13px', color: '#1A1A1A', outline: 'none' }}
          />
          <button onClick={() => setShow(s => !s)}
            style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(26,26,26,.5)', display: 'flex', alignItems: 'center' }}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {error && <p className="fm" style={{ fontSize: '11px', color: '#C41E3A', marginBottom: '12px' }}>{error}</p>}

        <Btn onClick={validate} disabled={!key.trim() || testing} variant="red" fullWidth>
          {testing
            ? <><motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} style={{ display: 'inline-flex' }}><Sparkles size={16} /></motion.span> Testing key…</>
            : <><Key size={16} /> Connect & Launch</>
          }
        </Btn>

        <div style={{ marginTop: '24px', borderTop: '1px solid rgba(26,26,26,.15)', paddingTop: '16px' }}>
          <p className="fm" style={{ fontSize: '10px', color: 'rgba(26,26,26,.45)', lineHeight: 1.6 }}>
            CORS NOTE — In local dev (npm run dev), API calls proxy via Vite (/groq → api.groq.com).
            For production, deploy api/proxy.js on Vercel and set VITE_API_BASE=/api/proxy.
          </p>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: HOME
// ─────────────────────────────────────────────────────────────────────────────
function HomeScreen({ onManual, onStudy }) {
  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '48px 32px' }}>
      <SectionTag n="00" label="ABOUT THIS INSTRUMENT" />
      <h1 className="fd" style={{ fontSize: 'clamp(44px,8vw,72px)', lineHeight: .94, color: '#1A1A1A', marginBottom: '24px' }}>
        Can a language model<br />become <em style={{ color: '#C41E3A' }}>you?</em>
      </h1>
      <p className="fb" style={{ fontSize: '17px', lineHeight: 1.65, color: 'rgba(26,26,26,.72)', maxWidth: '620px', marginBottom: '40px' }}>
        TwinSim is the live research instrument for the <strong>SimFidelity</strong> project —
        an empirical study measuring how faithfully free-tier LLMs simulate specific humans
        across economic, political, health, and social media scenarios.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: '12px', marginBottom: '44px' }}>
        {[
          { n: '6',  l: 'Research personas', d: 'diverse US demographic profiles' },
          { n: '4',  l: 'Scenario types',    d: 'economic · political · health · social' },
          { n: '24', l: 'Research trials',   d: 'in the automated study' },
          { n: '7',  l: 'Fidelity axes',     d: 'Big-5 + political + style' },
        ].map(x => (
          <div key={x.n} style={{ border: '1px solid rgba(26,26,26,.2)', padding: '16px 18px', background: 'rgba(255,255,255,.35)' }}>
            <div className="fd" style={{ fontSize: '42px', fontWeight: 700, color: '#1A1A1A', lineHeight: 1 }}>{x.n}</div>
            <div className="fb" style={{ fontSize: '13px', fontWeight: 600, color: '#1A1A1A', marginTop: '4px' }}>{x.l}</div>
            <div className="fm" style={{ fontSize: '10px', color: 'rgba(26,26,26,.5)', marginTop: '3px' }}>{x.d}</div>
          </div>
        ))}
      </div>

      <div style={{ borderTop: '2px solid #1A1A1A', paddingTop: '24px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Btn onClick={onStudy} variant="red"><FlaskConical size={16} /> Run Research Study</Btn>
        <Btn onClick={onManual} variant="outline"><User size={16} /> Build Your Own Twin</Btn>
        <span className="fm" style={{ fontSize: '10px', color: 'rgba(26,26,26,.45)', marginLeft: '8px' }}>zero budget · free APIs · CC BY 4.0 data</span>
      </div>

      <div style={{ marginTop: '36px', borderTop: '1px solid rgba(26,26,26,.15)', paddingTop: '18px' }}>
        <div className="sc" style={{ fontSize: '11px', color: '#1A1A1A', marginBottom: '10px' }}>SimFidelity Failure Mode Taxonomy</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '8px' }}>
          {Object.entries(FAILURE_LABELS).map(([k, v]) => (
            <div key={k} style={{ display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
              <AlertTriangle size={12} style={{ color: '#C41E3A', marginTop: '2px', flexShrink: 0 }} />
              <span className="fb" style={{ fontSize: '12px', color: 'rgba(26,26,26,.75)' }}>{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: PERSONA BUILDER
// ─────────────────────────────────────────────────────────────────────────────
function PersonaScreen({ persona, setPersona, onContinue }) {
  const set = (k, v) => setPersona({ ...persona, [k]: v })
  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 32px' }}>
      <SectionTag n="01" label="PERSONA CONSTRUCTION" />
      <h1 className="fd" style={{ fontSize: 'clamp(36px,6vw,54px)', lineHeight: .95, color: '#1A1A1A', marginBottom: '12px' }}>
        Describe the <em style={{ color: '#C41E3A' }}>individual</em><br />to be simulated.
      </h1>
      <p className="fb" style={{ fontSize: '14px', color: 'rgba(26,26,26,.6)', marginBottom: '32px' }}>
        Fields map directly to Twin-2K-500 question categories (Columbia DAPLab, CC BY 4.0).
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: '36px 48px' }}>
        {/* Demographics */}
        <div>
          <div className="sc" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A', borderBottom: '1px solid #1A1A1A', paddingBottom: '6px', marginBottom: '18px' }}>I · Demographic Basis</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <TF n="1.1" label="Age"        value={persona.age}        onChange={v => set('age', v)}        placeholder="e.g. 34" />
            <TF n="1.2" label="Gender"     value={persona.gender}     onChange={v => set('gender', v)}     placeholder="e.g. female" />
            <TF n="1.3" label="Education"  value={persona.education}  onChange={v => set('education', v)}  placeholder="e.g. bachelor's" />
            <TF n="1.4" label="Occupation" value={persona.occupation} onChange={v => set('occupation', v)} placeholder="e.g. teacher" />
            <TF n="1.5" label="Location"   value={persona.location}   onChange={v => set('location', v)}   placeholder="e.g. suburban Ohio" />
          </div>
        </div>

        {/* Big-5 */}
        <div>
          <div className="sc" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A', borderBottom: '1px solid #1A1A1A', paddingBottom: '6px', marginBottom: '18px' }}>II · Personality (Big-5)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {TRAITS.map((t, i) => (
              <SL key={t.k} n={`2.${i + 1}`} label={t.l} value={persona[t.k] || 50} onChange={v => set(t.k, v)} lo={t.lo} hi={t.hi} />
            ))}
          </div>
        </div>

        {/* Values */}
        <div>
          <div className="sc" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A', borderBottom: '1px solid #1A1A1A', paddingBottom: '6px', marginBottom: '18px' }}>III · Values &amp; Views</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <SL n="3.1" label="Political Leaning"      value={persona.political || 50}    onChange={v => set('political', v)}    lo="left" hi="right" />
            <SL n="3.2" label="Environmental Concern"  value={persona.environmental || 50} onChange={v => set('environmental', v)} lo="unconcerned" hi="very concerned" />
            <TF n="3.3" label="Economic Outlook" value={persona.economic} onChange={v => set('economic', v)} placeholder="e.g. moderate, cost-conscious" />
          </div>
        </div>

        {/* Voice */}
        <div>
          <div className="sc" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A', borderBottom: '1px solid #1A1A1A', paddingBottom: '6px', marginBottom: '18px' }}>IV · Voice &amp; Context</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <TF n="4.1" label="Communication Style" value={persona.commStyle} onChange={v => set('commStyle', v)} placeholder="e.g. thoughtful, dry humour" />
            <div>
              <FL n="4.2">Additional Context</FL>
              <textarea value={persona.notes} onChange={e => set('notes', e.target.value)}
                placeholder="family, hobbies, formative experiences..." rows={4}
                style={{ width: '100%', background: 'transparent', border: '1px solid rgba(26,26,26,.35)', padding: '10px', fontFamily: "'Instrument Sans',system-ui", fontSize: '14px', color: '#1A1A1A', resize: 'none', transition: 'border-color .2s', boxSizing: 'border-box' }}
                onFocus={e => e.target.style.borderColor = '#C41E3A'}
                onBlur={e => e.target.style.borderColor = 'rgba(26,26,26,.35)'} />
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: '32px', borderTop: '2px solid #1A1A1A', paddingTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={() => setPersona(DEFAULT_PERSONA)}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Instrument Sans',system-ui", fontSize: '13px', color: 'rgba(26,26,26,.5)' }}>
          <RotateCcw size={13} /> Reset to default
        </button>
        <Btn onClick={onContinue}><span>Continue to Scenario</span><ChevronRight size={15} /></Btn>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: SCENARIO RUNNER
// ─────────────────────────────────────────────────────────────────────────────
function ScenarioScreen({ persona, scenario, setScenario, scenarioType, setScenarioType, onRun, isRunning, response, onContinue }) {
  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '40px 32px' }}>
      <SectionTag n="02" label="STIMULUS INJECTION" />
      <h1 className="fd" style={{ fontSize: 'clamp(36px,6vw,54px)', lineHeight: .95, color: '#1A1A1A', marginBottom: '28px' }}>
        Present the twin<br />with a <em style={{ color: '#C41E3A' }}>scenario.</em>
      </h1>

      {/* Category selector */}
      <div style={{ marginBottom: '22px' }}>
        <div className="sc" style={{ fontSize: '11px', fontWeight: 600, color: '#1A1A1A', marginBottom: '8px' }}>Category</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', border: '2px solid #1A1A1A' }}>
          {Object.entries(SCENARIO_TYPES).map(([k, v]) => {
            const active = scenarioType === k
            return (
              <button key={k} onClick={() => setScenarioType(k)}
                style={{ padding: '14px 10px', textAlign: 'left', borderRight: '1px solid rgba(26,26,26,.25)', background: active ? '#C41E3A' : 'transparent', color: active ? '#F4EFE6' : '#1A1A1A', cursor: 'pointer', border: 'none', borderRight: '1px solid rgba(26,26,26,.2)', transition: 'background .18s,color .18s' }}>
                <div className="fm" style={{ fontSize: '20px', marginBottom: '4px', opacity: .85 }}>{v.icon}</div>
                <div className="fb" style={{ fontSize: '12px', fontWeight: 600 }}>{v.label}</div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Scenario text */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '7px' }}>
          <div className="sc" style={{ fontSize: '11px', fontWeight: 600, color: '#1A1A1A' }}>Scenario Text</div>
          <div style={{ display: 'flex', gap: '10px' }}>
            {SCENARIO_TYPES[scenarioType].examples.map((ex, i) => (
              <button key={i} onClick={() => setScenario(ex)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'JetBrains Mono',monospace", fontSize: '10px', color: 'rgba(26,26,26,.5)', textDecoration: 'underline' }}>
                eg {i + 1}
              </button>
            ))}
          </div>
        </div>
        <textarea value={scenario} onChange={e => setScenario(e.target.value)} rows={5}
          placeholder="Describe the situation or question the digital twin should respond to..."
          style={{ width: '100%', background: 'rgba(255,255,255,.4)', border: '2px solid #1A1A1A', padding: '14px', fontFamily: "'Instrument Sans',system-ui", fontSize: '14px', color: '#1A1A1A', resize: 'none', boxSizing: 'border-box', transition: 'border-color .2s' }}
          onFocus={e => e.target.style.borderColor = '#C41E3A'}
          onBlur={e => e.target.style.borderColor = '#1A1A1A'} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '28px' }}>
        <Btn onClick={onRun} disabled={!scenario.trim() || isRunning} variant="red">
          {isRunning
            ? <><motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} style={{ display: 'inline-flex' }}><Sparkles size={16} /></motion.span> Running…</>
            : <><Play size={16} /> Run Simulation</>
          }
        </Btn>
      </div>

      <AnimatePresence>
        {response && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ borderTop: '2px solid #1A1A1A', paddingTop: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <span className="fm" style={{ fontSize: '10px', color: '#C41E3A', fontWeight: 600 }}>RESPONSE</span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(26,26,26,.25)' }} />
              <span className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)' }}>
                digital twin · {persona.age}-yr-old {persona.occupation}
              </span>
            </div>
            <blockquote className="fd" style={{ fontSize: 'clamp(18px,3vw,24px)', lineHeight: 1.4, color: '#1A1A1A', margin: 0, paddingLeft: '20px', borderLeft: '4px solid #C41E3A', fontStyle: 'italic' }}>
              {response}
            </blockquote>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <Btn onClick={onContinue}><span>Analyse Fidelity</span><ChevronRight size={15} /></Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: FIDELITY ANALYSER
// ─────────────────────────────────────────────────────────────────────────────
function FidelityScreen({ persona, scenario, response, fidelity, isAnalysing, onAnalyse, onSave, saved }) {
  const rd = fidelity ? AXES.map(a => ({ axis: a.l, score: fidelity[a.k] ?? 0 })) : []
  const overall = fidelity ? (AXES.reduce((s, a) => s + (fidelity[a.k] || 0), 0) / AXES.length).toFixed(1) : null

  return (
    <div style={{ maxWidth: '920px', margin: '0 auto', padding: '40px 32px' }}>
      <SectionTag n="03" label="FIDELITY MEASUREMENT" />
      <h1 className="fd" style={{ fontSize: 'clamp(36px,6vw,54px)', lineHeight: .95, color: '#1A1A1A', marginBottom: '28px' }}>
        Did the twin <em style={{ color: '#C41E3A' }}>stay faithful</em><br />to the persona?
      </h1>

      {!fidelity && !isAnalysing && (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <p className="fb" style={{ color: 'rgba(26,26,26,.65)', marginBottom: '20px', maxWidth: '480px', margin: '0 auto 20px' }}>
            A second evaluation call rates the response across 7 axes and flags failure modes from the SimFidelity taxonomy.
          </p>
          <Btn onClick={onAnalyse} variant="red"><Activity size={16} /> Measure Fidelity</Btn>
        </div>
      )}

      {isAnalysing && (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: 'linear' }} style={{ display: 'inline-flex', marginBottom: '12px' }}>
            <TrendingUp size={28} style={{ color: '#C41E3A' }} />
          </motion.div>
          <p className="fm" style={{ fontSize: '10px', color: 'rgba(26,26,26,.5)', letterSpacing: '.12em' }}>EVALUATING ACROSS 7 AXES…</p>
        </div>
      )}

      {fidelity && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: '20px', marginBottom: '20px' }}>
            {/* Radar */}
            <div style={{ border: '1px solid rgba(26,26,26,.25)', padding: '16px', background: 'rgba(255,255,255,.3)' }}>
              <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '8px' }}>Fidelity by Axis (0–10)</div>
              <ResponsiveContainer width="100%" height={280}>
                <RadarChart data={rd}>
                  <PolarGrid stroke="#1A1A1A" strokeOpacity={.15} />
                  <PolarAngleAxis dataKey="axis" tick={{ fill: '#1A1A1A', fontSize: 10, fontFamily: 'Instrument Sans' }} />
                  <PolarRadiusAxis angle={90} domain={[0, 10]} tick={{ fill: '#1A1A1A', fontSize: 8, fontFamily: 'JetBrains Mono' }} stroke="#1A1A1A" strokeOpacity={.2} />
                  <Radar dataKey="score" stroke="#C41E3A" fill="#C41E3A" fillOpacity={.22} strokeWidth={2} />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Sidebar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ background: '#1A1A1A', color: '#F4EFE6', padding: '20px' }}>
                <div className="sc" style={{ fontSize: '10px', opacity: .6, marginBottom: '4px' }}>Overall Fidelity</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span className="fd" style={{ fontSize: '64px', fontWeight: 500, lineHeight: 1 }}>{overall}</span>
                  <span className="fm" style={{ fontSize: '13px', opacity: .5 }}>/10</span>
                </div>
                <p className="fb" style={{ fontSize: '11px', opacity: .65, marginTop: '10px', lineHeight: 1.5, fontStyle: 'italic' }}>{fidelity.comment}</p>
              </div>

              <div style={{ border: '1px solid rgba(26,26,26,.25)', padding: '16px', flex: 1 }}>
                <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '10px' }}>Detected Failure Modes</div>
                {fidelity.failures?.length ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {fidelity.failures.map(f => (
                      <div key={f} style={{ display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                        <AlertTriangle size={12} style={{ color: '#C41E3A', marginTop: '2px', flexShrink: 0 }} />
                        <span className="fb" style={{ fontSize: '12px', color: '#C41E3A' }}>{FAILURE_LABELS[f] || f}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <CheckCircle size={12} style={{ color: '#1A6B3A' }} />
                    <span className="fb" style={{ fontSize: '12px', color: 'rgba(26,26,26,.6)' }}>none detected</span>
                  </div>
                )}
              </div>

              <Btn onClick={onSave} disabled={saved} variant={saved ? 'dark' : 'outline'}>
                {saved ? <><CheckCircle size={14} /> Saved to session</> : <><FileText size={14} /> Save to Session</>}
              </Btn>
            </div>
          </div>

          {/* Axis breakdown */}
          <div style={{ borderTop: '2px solid #1A1A1A', paddingTop: '18px' }}>
            <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '12px' }}>Axis Breakdown</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: '8px' }}>
              {AXES.map(a => {
                const s = fidelity[a.k] ?? 0
                return (
                  <div key={a.k} style={{ border: '1px solid rgba(26,26,26,.15)', padding: '10px 8px' }}>
                    <div className="fm" style={{ fontSize: '8px', color: 'rgba(26,26,26,.5)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '.05em' }}>{a.l}</div>
                    <div className="fd" style={{ fontSize: '28px', fontWeight: 500, color: '#1A1A1A', lineHeight: 1, marginBottom: '4px' }}>{s}</div>
                    <div style={{ height: '2px', background: 'rgba(26,26,26,.1)' }}>
                      <div style={{ height: '100%', background: '#C41E3A', width: `${s * 10}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: RESEARCH STUDY
// ─────────────────────────────────────────────────────────────────────────────
function ResearchScreen({ results, isRunning, onStart, onStop, progress, studyDone }) {
  const byType = useMemo(() => {
    const g = {}
    results.forEach(r => {
      if (!r.fidelity) return
      g[r.scenarioType] = g[r.scenarioType] || []
      g[r.scenarioType].push(AXES.reduce((s, a) => s + (r.fidelity[a.k] || 0), 0) / AXES.length)
    })
    return Object.entries(SCENARIO_TYPES).map(([k, v]) => ({
      type: v.label,
      avg: g[k]?.length ? +(g[k].reduce((s, x) => s + x, 0) / g[k].length).toFixed(2) : null,
      n: g[k]?.length || 0,
    })).filter(x => x.avg !== null)
  }, [results])

  const failureCounts = useMemo(() => {
    const c = {}
    results.forEach(r => { r.fidelity?.failures?.forEach(f => { c[f] = (c[f] || 0) + 1 }) })
    return Object.entries(FAILURE_LABELS).map(([k, v]) => ({ mode: v, count: c[k] || 0 })).filter(x => x.count > 0)
  }, [results])

  const personaPerf = useMemo(() => {
    const g = {}
    results.forEach(r => {
      if (!r.fidelity) return
      g[r.persona.id] = g[r.persona.id] || { label: r.persona.label, scores: [] }
      g[r.persona.id].scores.push(AXES.reduce((s, a) => s + (r.fidelity[a.k] || 0), 0) / AXES.length)
    })
    return Object.values(g).map(x => ({ ...x, avg: +(x.scores.reduce((s, v) => s + v, 0) / x.scores.length).toFixed(1) }))
  }, [results])

  const pct = progress.total > 0 ? Math.round(progress.current / progress.total * 100) : 0

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '40px 32px' }}>
      <SectionTag n="05" label="AUTOMATED RESEARCH STUDY" />
      <h1 className="fd" style={{ fontSize: 'clamp(34px,5.5vw,52px)', lineHeight: .95, color: '#1A1A1A', marginBottom: '14px' }}>
        SimFidelity:<br /><em style={{ color: '#C41E3A' }}>6 personas × 4 scenarios</em>
      </h1>
      <p className="fb" style={{ fontSize: '15px', color: 'rgba(26,26,26,.65)', marginBottom: '28px', maxWidth: '600px' }}>
        24 trials — each persona across all four scenario types — collecting fidelity scores
        and detecting failure modes in real time.
      </p>

      {/* Setup state */}
      {!isRunning && !studyDone && results.length === 0 && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: '10px', marginBottom: '24px' }}>
            {RESEARCH_PERSONAS.map(p => (
              <div key={p.id} style={{ border: '1px solid rgba(26,26,26,.2)', padding: '12px 14px', background: 'rgba(255,255,255,.3)' }}>
                <div className="fb" style={{ fontSize: '13px', fontWeight: 600, color: '#1A1A1A', marginBottom: '2px' }}>{p.label}</div>
                <div className="fm" style={{ fontSize: '10px', color: 'rgba(26,26,26,.5)', marginBottom: '6px' }}>{p.age} · {p.occupation}</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[['O', p.openness], ['C', p.conscientiousness], ['E', p.extraversion], ['A', p.agreeableness], ['N', p.neuroticism]].map(([l, v]) => (
                    <span key={l} className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.55)' }}>{l}:{v}</span>
                  ))}
                  <span className="fm" style={{ fontSize: '9px', color: '#C41E3A' }}>Pol:{p.political}</span>
                </div>
              </div>
            ))}
          </div>
          <Btn onClick={onStart} variant="red"><FlaskConical size={16} /> Launch Study (≈2–3 min)</Btn>
        </div>
      )}

      {/* Progress bar */}
      {isRunning && (
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="fm" style={{ fontSize: '11px', color: '#1A1A1A' }}>
              {progress.currentPersona && `${progress.currentPersona} → ${progress.currentScenario}`}
            </span>
            <span className="fm" style={{ fontSize: '11px', color: '#C41E3A' }}>{pct}%</span>
          </div>
          <div style={{ height: '4px', background: 'rgba(26,26,26,.12)', marginBottom: '16px', position: 'relative', overflow: 'hidden' }}>
            <motion.div animate={{ width: `${pct}%` }} transition={{ duration: .4 }}
              style={{ height: '100%', background: '#C41E3A', position: 'absolute', left: 0, top: 0 }} />
          </div>
          <Btn onClick={onStop} variant="outline" small><StopCircle size={14} /> Stop</Btn>
        </div>
      )}

      {/* Live results table */}
      {results.length > 0 && (
        <div>
          <div style={{ borderTop: '2px solid #1A1A1A', paddingTop: '18px', marginBottom: '16px' }}>
            <div className="sc" style={{ fontSize: '11px', fontWeight: 600, color: '#1A1A1A', marginBottom: '10px' }}>
              Live Results — {results.length} / {progress.total} trials
            </div>
            <div style={{ border: '2px solid #1A1A1A', maxHeight: '260px', overflowY: 'auto' }} className="scr">
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 3fr 1fr', background: '#1A1A1A', color: '#F4EFE6', padding: '7px 12px' }}>
                {['Persona', 'Scenario', 'Response (truncated)', 'Score'].map(h => (
                  <span key={h} className="fm" style={{ fontSize: '9px', letterSpacing: '.08em' }}>{h}</span>
                ))}
              </div>
              {results.map((r, i) => {
                const score = r.fidelity ? (AXES.reduce((s, a) => s + (r.fidelity[a.k] || 0), 0) / AXES.length).toFixed(1) : '…'
                const bad = r.fidelity?.failures?.length > 0
                return (
                  <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 3fr 1fr', padding: '7px 12px', borderBottom: '1px solid rgba(26,26,26,.1)', background: i % 2 === 0 ? 'rgba(255,255,255,.2)' : 'transparent' }}>
                    <span className="fb" style={{ fontSize: '11px', color: '#1A1A1A' }}>{r.persona.label}</span>
                    <span className="fb" style={{ fontSize: '11px', color: 'rgba(26,26,26,.7)' }}>{SCENARIO_TYPES[r.scenarioType]?.label}</span>
                    <span className="fd" style={{ fontSize: '11px', color: 'rgba(26,26,26,.75)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>"{r.response?.substring(0, 80)}…"</span>
                    <span className="fm" style={{ fontSize: '12px', fontWeight: 600, color: bad ? '#C41E3A' : '#1A6B3A' }}>{score}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Findings dashboard */}
          {studyDone && byType.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div style={{ background: '#1A1A1A', color: '#F4EFE6', padding: '16px 20px', marginBottom: '16px' }}>
                <div className="sc" style={{ fontSize: '11px', opacity: .6, marginBottom: '4px' }}>Study Complete</div>
                <div className="fd" style={{ fontSize: '20px' }}>
                  {results.length} trials · {results.filter(r => r.fidelity?.failures?.length > 0).length} failure mode instances detected
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: '14px', marginBottom: '16px' }}>
                <div style={{ border: '1px solid rgba(26,26,26,.2)', padding: '16px', background: 'rgba(255,255,255,.3)' }}>
                  <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '10px' }}>Fidelity by Scenario Type</div>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={byType} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="2 4" stroke="#1A1A1A" strokeOpacity={.12} />
                      <XAxis dataKey="type" tick={{ fill: '#1A1A1A', fontSize: 10, fontFamily: 'Instrument Sans' }} />
                      <YAxis domain={[0, 10]} tick={{ fill: '#1A1A1A', fontSize: 9, fontFamily: 'JetBrains Mono' }} />
                      <Tooltip contentStyle={{ background: '#1A1A1A', border: 'none', color: '#F4EFE6', fontFamily: 'Instrument Sans', fontSize: '12px' }} />
                      <Bar dataKey="avg" fill="#C41E3A" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {failureCounts.length > 0 && (
                  <div style={{ border: '1px solid rgba(26,26,26,.2)', padding: '16px', background: 'rgba(255,255,255,.3)' }}>
                    <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '10px' }}>Failure Mode Frequency</div>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={failureCounts} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="2 4" stroke="#1A1A1A" strokeOpacity={.12} />
                        <XAxis type="number" tick={{ fill: '#1A1A1A', fontSize: 9, fontFamily: 'JetBrains Mono' }} />
                        <YAxis dataKey="mode" type="category" tick={{ fill: '#1A1A1A', fontSize: 9, fontFamily: 'Instrument Sans' }} width={130} />
                        <Tooltip contentStyle={{ background: '#1A1A1A', border: 'none', color: '#F4EFE6', fontFamily: 'Instrument Sans', fontSize: '12px' }} />
                        <Bar dataKey="count" fill="#1A1A1A" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Persona performance */}
              {personaPerf.length > 0 && (
                <div style={{ border: '1px solid rgba(26,26,26,.2)', padding: '16px', background: 'rgba(255,255,255,.3)', marginBottom: '16px' }}>
                  <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '12px' }}>Persona Performance (avg fidelity)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {[...personaPerf].sort((a, b) => b.avg - a.avg).map(p => (
                      <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span className="fb" style={{ fontSize: '12px', color: '#1A1A1A', minWidth: '220px' }}>{p.label}</span>
                        <div style={{ flex: 1, height: '6px', background: 'rgba(26,26,26,.1)' }}>
                          <div style={{ height: '100%', background: '#C41E3A', width: `${p.avg * 10}%`, transition: 'width .5s' }} />
                        </div>
                        <span className="fm" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A', minWidth: '36px', textAlign: 'right' }}>{p.avg}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key insights */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '10px' }}>
                {[
                  { label: 'Highest fidelity scenario', val: [...byType].sort((a, b) => b.avg - a.avg)[0]?.type || '—', col: '#1A6B3A' },
                  { label: 'Lowest fidelity scenario',  val: [...byType].sort((a, b) => a.avg - b.avg)[0]?.type || '—', col: '#C41E3A' },
                  { label: 'Most common failure mode',  val: failureCounts.length ? [...failureCounts].sort((a, b) => b.count - a.count)[0].mode : 'None detected', col: '#1A1A1A' },
                  { label: 'Best simulated persona',    val: personaPerf.length ? [...personaPerf].sort((a, b) => b.avg - a.avg)[0]?.label.split(' ').slice(0, 2).join(' ') : '—', col: '#1A3A6B' },
                ].map(x => (
                  <div key={x.label} style={{ border: '1px solid rgba(26,26,26,.2)', padding: '14px', background: 'rgba(255,255,255,.3)' }}>
                    <div className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)', letterSpacing: '.08em', marginBottom: '6px', textTransform: 'uppercase' }}>{x.label}</div>
                    <div className="fd" style={{ fontSize: '16px', fontWeight: 700, color: x.col, lineHeight: 1.2 }}>{x.val}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SCREEN: SESSION HISTORY
// ─────────────────────────────────────────────────────────────────────────────
function HistoryScreen({ history, onClear, onBack }) {
  const avgByType = useMemo(() => {
    const g = {}
    history.forEach(h => {
      if (!h.fidelity) return
      g[h.scenarioType] = g[h.scenarioType] || []
      g[h.scenarioType].push(AXES.reduce((s, a) => s + (h.fidelity[a.k] || 0), 0) / AXES.length)
    })
    return Object.entries(SCENARIO_TYPES)
      .map(([k, v]) => ({ type: v.label, avg: g[k]?.length ? +(g[k].reduce((s, x) => s + x, 0) / g[k].length).toFixed(2) : null }))
      .filter(x => x.avg !== null)
  }, [history])

  const exportCSV = () => {
    const header = ['id', 'timestamp', 'scenario_type', 'scenario', 'response',
      ...AXES.map(a => `fidelity_${a.k}`), 'failures', 'comment',
      'persona_age', 'persona_gender', 'persona_occupation', 'persona_political']
    const esc = s => `"${String(s ?? '').replace(/"/g, '""')}"`
    const rows = history.map(h => [
      h.id, h.timestamp, h.scenarioType, h.scenario, h.response,
      ...AXES.map(a => h.fidelity?.[a.k] ?? ''),
      (h.fidelity?.failures || []).join('|'), h.fidelity?.comment || '',
      h.persona.age, h.persona.gender, h.persona.occupation, h.persona.political,
    ].map(esc).join(','))
    const csv = [header.map(esc).join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `twinsim_session_${Date.now()}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '40px 32px' }}>
      <SectionTag n="04" label="SESSION HISTORY" />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <h1 className="fd" style={{ fontSize: 'clamp(34px,5.5vw,52px)', lineHeight: .95, color: '#1A1A1A' }}>
          Collected <em style={{ color: '#C41E3A' }}>observations.</em>
        </h1>
        <span className="fm" style={{ fontSize: '11px', color: 'rgba(26,26,26,.6)', border: '1px solid rgba(26,26,26,.2)', padding: '6px 12px' }}>
          N = {history.length}
        </span>
      </div>

      {!history.length ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', border: '1px dashed rgba(26,26,26,.3)' }}>
          <p className="fb" style={{ color: 'rgba(26,26,26,.5)', marginBottom: '10px' }}>No trials saved yet.</p>
          <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Instrument Sans',system-ui", fontSize: '13px', color: '#C41E3A', textDecoration: 'underline' }}>
            Run your first scenario
          </button>
        </div>
      ) : (
        <>
          {avgByType.length > 0 && (
            <div style={{ border: '1px solid rgba(26,26,26,.2)', padding: '16px', marginBottom: '16px', background: 'rgba(255,255,255,.3)' }}>
              <div className="sc" style={{ fontSize: '10px', fontWeight: 600, color: '#1A1A1A', marginBottom: '10px' }}>Fidelity by Scenario Type</div>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={avgByType} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#1A1A1A" strokeOpacity={.12} />
                  <XAxis dataKey="type" tick={{ fill: '#1A1A1A', fontSize: 10, fontFamily: 'Instrument Sans' }} />
                  <YAxis domain={[0, 10]} tick={{ fill: '#1A1A1A', fontSize: 9, fontFamily: 'JetBrains Mono' }} />
                  <Tooltip contentStyle={{ background: '#1A1A1A', border: 'none', color: '#F4EFE6', fontFamily: 'Instrument Sans', fontSize: '12px' }} />
                  <Bar dataKey="avg" fill="#C41E3A" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div style={{ border: '2px solid #1A1A1A', marginBottom: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 4fr 1fr', background: '#1A1A1A', color: '#F4EFE6', padding: '7px 12px' }}>
              {['# / Persona', 'Category', 'Scenario', 'Score'].map(h => (
                <span key={h} className="fm" style={{ fontSize: '9px', letterSpacing: '.08em' }}>{h}</span>
              ))}
            </div>
            <div style={{ maxHeight: '360px', overflowY: 'auto' }} className="scr">
              {history.map((h, i) => {
                const score = h.fidelity ? (AXES.reduce((s, a) => s + (h.fidelity[a.k] || 0), 0) / AXES.length).toFixed(1) : '—'
                return (
                  <div key={h.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 4fr 1fr', padding: '8px 12px', borderBottom: '1px solid rgba(26,26,26,.1)', background: i % 2 ? 'rgba(255,255,255,.2)' : 'transparent' }}>
                    <div>
                      <span className="fm" style={{ fontSize: '10px', color: '#C41E3A', marginRight: '6px' }}>{String(i + 1).padStart(2, '0')}</span>
                      <span className="fb" style={{ fontSize: '11px', color: '#1A1A1A' }}>{h.persona.occupation || 'custom'}</span>
                    </div>
                    <span className="fb" style={{ fontSize: '11px', color: 'rgba(26,26,26,.7)' }}>{SCENARIO_TYPES[h.scenarioType]?.label}</span>
                    <span className="fb" style={{ fontSize: '11px', color: 'rgba(26,26,26,.75)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.scenario}</span>
                    <span className="fm" style={{ fontSize: '12px', fontWeight: 600, color: '#1A1A1A' }}>{score}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <button onClick={onClear}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Instrument Sans',system-ui", fontSize: '13px', color: 'rgba(26,26,26,.5)' }}>
              <RotateCcw size={13} /> Clear session
            </button>
            <Btn onClick={exportCSV} variant="red"><Download size={15} /> Export CSV (research data)</Btn>
          </div>
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// NAV
// ─────────────────────────────────────────────────────────────────────────────
const NAV = [
  { id: 'home',     icon: Home,        label: 'Home' },
  { id: 'persona',  icon: User,        label: 'Persona' },
  { id: 'scenario', icon: FlaskConical,label: 'Scenario' },
  { id: 'fidelity', icon: Activity,    label: 'Fidelity' },
  { id: 'research', icon: BookOpen,    label: 'Study' },
  { id: 'history',  icon: Clock,       label: 'History' },
]

// ─────────────────────────────────────────────────────────────────────────────
// ROOT APP
// ─────────────────────────────────────────────────────────────────────────────
export default function App() {
  // Inject CSS once
  useEffect(() => {
    const el = document.createElement('style')
    el.textContent = GLOBAL_CSS
    document.head.appendChild(el)
    return () => document.head.removeChild(el)
  }, [])

  // API key (persisted in localStorage)
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('twinsim_groq_key') || '')
  const saveKey = (k) => { localStorage.setItem('twinsim_groq_key', k); setApiKey(k) }

  // App state
  const [screen, setScreen] = useState('home')
  const [persona, setPersona] = useState(DEFAULT_PERSONA)
  const [scenarioType, setScenarioType] = useState('political')
  const [scenario, setScenario] = useState('')
  const [response, setResponse] = useState('')
  const [fidelity, setFidelity] = useState(null)
  const [saved, setSaved] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [isAnalysing, setIsAnalysing] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])

  // Research study state
  const [studyResults, setStudyResults] = useState([])
  const [isStudyRunning, setIsStudyRunning] = useState(false)
  const [studyDone, setStudyDone] = useState(false)
  const [studyProgress, setStudyProgress] = useState({ current: 0, total: 24, currentPersona: '', currentScenario: '' })
  const stopRef = useRef(false)

  // Reset fidelity when response changes
  useEffect(() => { setFidelity(null); setSaved(false) }, [response])

  const canNav = id => {
    if (['home', 'persona', 'scenario', 'research', 'history'].includes(id)) return true
    if (id === 'fidelity') return !!response
    return false
  }

  const runScenario = async () => {
    setIsRunning(true); setError(''); setResponse('')
    try {
      const out = await callClaude(buildPersonaPrompt(persona), scenario, apiKey)
      setResponse(out)
    } catch (e) { setError(e.message) }
    finally { setIsRunning(false) }
  }

  const analyseFidelity = async () => {
    setIsAnalysing(true); setError('')
    try {
      const out = await callClaude(
        'You are a strict scientific evaluator. Output only valid JSON, no prose.',
        buildFidelityPrompt(persona, scenario, response),
        apiKey,
        { json: true }
      )
      setFidelity(out)
    } catch (e) { setError('Fidelity error: ' + e.message) }
    finally { setIsAnalysing(false) }
  }

  const saveTrial = () => {
    setHistory(h => [...h, {
      id: Date.now(), persona: { ...persona }, scenarioType, scenario, response,
      fidelity, timestamp: new Date().toISOString()
    }])
    setSaved(true)
  }

  const launchStudy = async () => {
    stopRef.current = false
    setIsStudyRunning(true); setStudyDone(false); setStudyResults([])
    setStudyProgress({ current: 0, total: RESEARCH_PERSONAS.length * 4, currentPersona: '', currentScenario: '' })
    const results = []
    for (const p of RESEARCH_PERSONAS) {
      for (const [sType, sText] of Object.entries(RESEARCH_SCENARIOS)) {
        if (stopRef.current) break
        setStudyProgress(prev => ({ ...prev, currentPersona: p.label, currentScenario: SCENARIO_TYPES[sType].label }))
        try {
          const resp = await callClaude(buildPersonaPrompt(p), sText, apiKey)
          await sleep(400)
          if (stopRef.current) break
          const fid = await callClaude(
            'Output only valid JSON, no prose.',
            buildFidelityPrompt(p, sText, resp),
            apiKey,
            { json: true }
          )
          results.push({ id: Date.now() + Math.random(), persona: p, scenarioType: sType, scenario: sText, response: resp, fidelity: fid, timestamp: new Date().toISOString() })
        } catch (e) {
          results.push({ id: Date.now() + Math.random(), persona: p, scenarioType: sType, scenario: sText, response: '[error: ' + e.message.slice(0, 40) + ']', fidelity: null, timestamp: new Date().toISOString() })
        }
        setStudyResults([...results])
        setStudyProgress(prev => ({ ...prev, current: prev.current + 1 }))
        await sleep(300)
      }
      if (stopRef.current) break
    }
    setIsStudyRunning(false)
    if (!stopRef.current) setStudyDone(true)
  }

  const stopStudy = () => { stopRef.current = true; setIsStudyRunning(false) }

  // Show API key screen if no key
  if (!apiKey) return <ApiKeyScreen onSave={saveKey} />

  return (
    <div style={{ background: '#F4EFE6', minHeight: '100vh' }}>
      {/* Masthead */}
      <header style={{ borderBottom: '2px solid #1A1A1A', padding: '14px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '36px', height: '36px', background: '#C41E3A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span className="fd" style={{ color: '#F4EFE6', fontSize: '18px', fontWeight: 700, lineHeight: 1 }}>Ts</span>
          </div>
          <div>
            <div className="fd" style={{ fontSize: '22px', fontWeight: 500, color: '#1A1A1A', lineHeight: 1 }}>TwinSim</div>
            <div className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)', letterSpacing: '.1em', marginTop: '2px' }}>SIMFIDELITY RESEARCH INSTRUMENT</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.5)', textAlign: 'right', lineHeight: 1.5 }}>
            <div>VOL. 01 · ISSUE 01</div>
            <div>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}</div>
          </div>
          <button
            onClick={() => { if (window.confirm('Clear Groq API key?')) { localStorage.removeItem('twinsim_groq_key'); setApiKey('') } }}
            title="Clear API key"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(26,26,26,.4)', display: 'flex', alignItems: 'center' }}>
            <Settings size={14} />
          </button>
        </div>
      </header>

      {/* Nav */}
      <nav style={{ display: 'flex', borderBottom: '2px solid #1A1A1A', background: '#F4EFE6' }}>
        {NAV.map(({ id, icon: Icon, label }) => {
          const active = screen === id
          const disabled = !canNav(id)
          return (
            <button key={id} onClick={() => !disabled && setScreen(id)} disabled={disabled}
              style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', background: active ? '#1A1A1A' : 'transparent', color: active ? '#F4EFE6' : '#1A1A1A', border: 'none', borderRight: '1px solid rgba(26,26,26,.15)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .4 : 1, transition: 'background .18s,color .18s', position: 'relative' }}>
              <Icon size={14} strokeWidth={active ? 2 : 1.5} />
              <span className="fb" style={{ fontSize: '10px', fontWeight: active ? 600 : 400 }}>{label}</span>
              {active && <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '3px', background: '#C41E3A' }} />}
            </button>
          )
        })}
      </nav>

      {/* Error banner */}
      {error && (
        <div style={{ background: '#C41E3A', color: '#F4EFE6', padding: '10px 28px', fontFamily: "'JetBrains Mono',monospace", fontSize: '11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>ERROR · {error}</span>
          <button onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#F4EFE6', fontSize: '18px', lineHeight: 1 }}>×</button>
        </div>
      )}

      {/* Screens */}
      <main>
        <AnimatePresence mode="wait">
          <motion.div key={screen} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .22 }}>
            {screen === 'home'     && <HomeScreen onManual={() => setScreen('persona')} onStudy={() => setScreen('research')} />}
            {screen === 'persona'  && <PersonaScreen persona={persona} setPersona={setPersona} onContinue={() => setScreen('scenario')} />}
            {screen === 'scenario' && <ScenarioScreen persona={persona} scenario={scenario} setScenario={setScenario} scenarioType={scenarioType} setScenarioType={setScenarioType} onRun={runScenario} isRunning={isRunning} response={response} onContinue={() => setScreen('fidelity')} />}
            {screen === 'fidelity' && <FidelityScreen persona={persona} scenario={scenario} response={response} fidelity={fidelity} isAnalysing={isAnalysing} onAnalyse={analyseFidelity} onSave={saveTrial} saved={saved} />}
            {screen === 'research' && <ResearchScreen results={studyResults} isRunning={isStudyRunning} onStart={launchStudy} onStop={stopStudy} progress={studyProgress} studyDone={studyDone} />}
            {screen === 'history'  && <HistoryScreen history={history} onClear={() => setHistory([])} onBack={() => setScreen('scenario')} />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer style={{ borderTop: '2px solid #1A1A1A', padding: '14px 28px', display: 'flex', justifyContent: 'space-between', marginTop: '60px', flexWrap: 'wrap', gap: '8px' }}>
        <span className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.4)', letterSpacing: '.08em' }}>TWINSIM · A SIMFIDELITY RESEARCH INSTRUMENT</span>
        <span className="fm" style={{ fontSize: '9px', color: 'rgba(26,26,26,.4)', letterSpacing: '.08em' }}>ZERO-BUDGET · FREE-TIER APIs · CC BY 4.0 DATA</span>
      </footer>
    </div>
  )
}
