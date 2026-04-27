// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { API_BASE_URL, SARVAM_LANGUAGES } from "./config";
import { auth } from "./firebase";
import { findGuidelineDuration, findGuidelineFrequency } from "./guidelinesData";

// â”€â”€â”€ SARVAM SPEECH-TO-TEXT â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Records audio from mic, sends to Sarvam API, returns transcript
export class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.chunks = [];
    this.stream = null;
    this.chunkUploadChain = Promise.resolve();
    this.onChunk = null;
  }

  async start({ chunkMs = 20000, onChunk = null } = {}) {
    this.chunks = [];
    this.chunkUploadChain = Promise.resolve();
    this.onChunk = typeof onChunk === "function" ? onChunk : null;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.mediaRecorder = new MediaRecorder(this.stream, { mimeType: "audio/webm" });
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size <= 0) return;
      this.chunks.push(e.data);
      if (!this.onChunk) return;
      const chunkBlob = new Blob([e.data], { type: "audio/webm" });
      this.chunkUploadChain = this.chunkUploadChain
        .then(() => this.onChunk(chunkBlob))
        .catch((err) => {
          console.error("Chunk transcription error:", err);
        });
    };
    this.mediaRecorder.start(this.onChunk ? Math.max(5000, chunkMs) : 250);
  }

  stop() {
    return new Promise((resolve) => {
      this.mediaRecorder.onstop = async () => {
        await this.chunkUploadChain;
        const blob = new Blob(this.chunks, { type: "audio/webm" });
        this.stream.getTracks().forEach((t) => t.stop());
        resolve(blob);
      };
      this.mediaRecorder.stop();
    });
  }
}

// Send audio blob to Sarvam STT API
export async function transcribeWithSarvam(audioBlob, language = null) {
  const langCode = language ? (SARVAM_LANGUAGES[language] || "en-IN") : null;
  const user = auth.currentUser;
  if (!user) throw new Error("User not authenticated");
  const token = await user.getIdToken();

  const formData = new FormData();
  formData.append("file", audioBlob, "recording.webm");
  if (langCode) formData.append("language_code", langCode);
  formData.append("model", "saaras:v3");
  formData.append("with_timestamps", "false");

  const sttUrl = API_BASE_URL ? `${API_BASE_URL}/api/sarvam/stt` : "/api/sarvam/stt";
  const response = await fetch(sttUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Sarvam API error ${response.status}: ${err}`);
  }

  const payload = await response.json().catch(() => ({}));
  // Support both direct STT shape ({ transcript }) and backend envelope ({ ok, data: { transcript } }).
  const transcript =
    payload?.transcript ||
    payload?.data?.transcript ||
    payload?.raw?.transcript ||
    "";
  return String(transcript || "").trim();
}

// â”€â”€â”€ NLP MEDICINE EXTRACTION â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Extracts medicine names, dosage, frequency, duration, timing from transcript

const FREQUENCY_PATTERNS = [
  { pattern: /\b(once\s*a?\s*day|OD|once\s*daily|1\s*time)\b/i, value: "OD" },
  { pattern: /\b(twice\s*a?\s*day|BD|two\s*times|2\s*times)\b/i, value: "BD" },
  { pattern: /\b(thrice|three\s*times|TID|3\s*times|tid)\b/i, value: "TID" },
  { pattern: /\b(four\s*times|QID|4\s*times)\b/i, value: "QID" },
  { pattern: /\b(weekly|once\s*a?\s*week)\b/i, value: "Weekly" },
  { pattern: /\b(SOS|as\s*needed|when\s*needed|if\s*needed)\b/i, value: "SOS" },
  // Hindi patterns
  { pattern: /\b(din\s*mein\s*teen\s*baar|teen\s*baar)\b/i, value: "TID" },
  { pattern: /\b(din\s*mein\s*do\s*baar|do\s*baar)\b/i, value: "BD" },
  { pattern: /\b(ek\s*baar|roz)\b/i, value: "OD" },
  // Telugu patterns
  { pattern: /\b(rojuku\s*moodu\s*sarlu|moodu\s*sarlu)\b/i, value: "TID" },
  { pattern: /\b(rojuku\s*rendu\s*sarlu|rendu\s*sarlu)\b/i, value: "BD" },
  { pattern: /\b(oka\s*sarlu|rojuku\s*okasari)\b/i, value: "OD" },
];

const DURATION_PATTERNS = [
  /(\d+)\s*days?/i,
  /(\d+)\s*weeks?/i,
  /(\d+)\s*months?/i,
  /(\d+)\s*din/i,     // Hindi
  /(\d+)\s*roju/i,    // Telugu
];

const DURATION_WORD_PATTERN = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)\b\s*(days?|weeks?|months?)\b/i;

const TIMING_PATTERNS = [
  { pattern: /\b(morning|subah|thaella|early)\b/i, value: "Morning" },
  { pattern: /\b(night|raat|raatri|bedtime|sleeping)\b/i, value: "Night" },
  { pattern: /\b(after\s*food|after\s*meal|khane\s*ke\s*baad|thinaka\s*tarvata)\b/i, value: "After food" },
  { pattern: /\b(before\s*food|empty\s*stomach|khane\s*se\s*pehle)\b/i, value: "Before food" },
  { pattern: /\b(morning\s*and\s*night|twice\s*daily)\b/i, value: "Morning & Night" },
];

// Common medicine name patterns (generic + brand)
const MEDICINE_PATTERNS = [
  // Antibiotics
  /\b(amoxicillin|augmentin|azithromycin|ciprofloxacin|doxycycline|metronidazole|cefixime|cefpodoxime)\b/i,
  // Pain / Fever
  /\b(paracetamol|crocin|dolo|ibuprofen|diclofenac|nimesulide|aceclofenac|mefenamic\s*acid)\b/i,
  // Antacids / GI
  /\b(pantoprazole|omeprazole|rabeprazole|domperidone|ondansetron|metoclopramide|sucralfate)\b/i,
  // Antihypertensives
  /\b(amlodipine|telmisartan|losartan|atenolol|metoprolol|ramipril|enalapril)\b/i,
  // Diabetes
  /\b(metformin|glipizide|glimepiride|sitagliptin|vildagliptin|insulin)\b/i,
  // Respiratory
  /\b(salbutamol|montelukast|levocetrizine|cetirizine|fexofenadine|budesonide|formoterol)\b/i,
  // Vitamins / Supplements
  /\b(vitamin\s*[A-E0-9]+|vitamin\s*[A-E0-9]\s*\d+\s*(IU|mg)?|calcium|zinc|iron|folic\s*acid|b12|d3)\b/i,
  // Cough / Cold
  /\b(cough\s*syrup|codeine|dextromethorphan|guaifenesin|bromhexine|ambroxol|benadryl)\b/i,
  // Steroids
  /\b(prednisolone|dexamethasone|methylprednisolone|hydrocortisone)\b/i,
  // Other common
  /\b(atorvastatin|rosuvastatin|aspirin|clopidogrel|warfarin|heparin)\b/i,
];

// Extract dosage like "500mg", "10ml", "5mg", "60K IU"
const DOSAGE_PATTERN = /(\d+\.?\d*)\s*(mg|ml|g|IU|mcg|K\s*IU|units?)/i;

function normalizeForMatch(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactForMatch(text) {
  return normalizeForMatch(text).replace(/\s+/g, "");
}

function pickFirstString(row, keys) {
  for (const key of keys) {
    const value = row?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function hasLatinLetters(text) {
  return /[A-Za-z]/.test(String(text || ""));
}

function collectStringValues(value, out = [], depth = 0) {
  if (depth > 4 || value == null) return out;
  if (typeof value === "string") {
    if (value.trim()) out.push(value.trim());
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStringValues(item, out, depth + 1);
    return out;
  }
  if (typeof value === "object") {
    for (const v of Object.values(value)) collectStringValues(v, out, depth + 1);
  }
  return out;
}

function isLikelyProductCode(text) {
  const s = String(text || "").replace(/\s+/g, "").trim();
  return /^[a-z]{1,6}\d{3,}$/i.test(s) || /^\d{5,}$/.test(s);
}

const COMPANY_NAME_PATTERN =
  /\b(ltd|limited|pvt|private|llp|inc|corp|corporation|co|company|pharma|pharmaceuticals?|laboratories|labs|healthcare|industries|india)\b/i;

function isCompanyLikeName(text) {
  return COMPANY_NAME_PATTERN.test(String(text || "").trim());
}

function isGoodCanonicalName(value) {
  const text = String(value || "").trim();
  if (!text) return false;
  if (!hasLatinLetters(text)) return false;
  if (isLikelyProductCode(text)) return false;
  if (isCompanyLikeName(text)) return false;
  return true;
}

function pickCanonicalName(row, allStrings) {
  const priorityKeys = [
    "product_name",
    "medicine_name",
    "2_product_name",
    "name_en",
    "brand_name",
    "generic_name",
    "6_generic_name",
  ];

  const directLatin = priorityKeys
    .map((k) => row?.[k])
    .find((v) =>
      typeof v === "string" &&
      v.trim() &&
      isGoodCanonicalName(v)
    );
  if (directLatin) return directLatin.trim();

  const direct = pickFirstString(row, priorityKeys);
  if (isGoodCanonicalName(direct)) return direct;

  // Dynamic medicine/product keys, excluding company/manufacturer keys.
  const dynamicNameValue = Object.entries(row || {}).find(([k, v]) =>
    typeof v === "string" &&
    v.trim() &&
    /(product|medicine|brand|generic|drug)/i.test(k) &&
    !/(company|manufacturer|mfg|marketed|division|address|state|country|code)/i.test(k) &&
    isGoodCanonicalName(v)
  )?.[1];
  if (dynamicNameValue) return dynamicNameValue.trim();

  // Prefer any field whose key looks like a name field.
  const nameFieldValue = Object.entries(row || {}).find(([k, v]) =>
    typeof v === "string" && v.trim() &&
    /name/i.test(k) &&
    !/(company|manufacturer|mfg|marketed|division|address|state|country|code)/i.test(k) &&
    isGoodCanonicalName(v)
  )?.[1];
  if (nameFieldValue) return nameFieldValue.trim();

  // Prefer English aliases before generic fallback.
  const aliasEn = (row?.aliases_en || []).find((v) => isGoodCanonicalName(v));
  if (aliasEn) return String(aliasEn).trim();

  // Fallback to first meaningful Latin non-code string.
  const fallback = (allStrings || []).find((s) => isGoodCanonicalName(s));
  if (fallback) return fallback;

  // Do not return non-Latin canonical names; UI should show English medicine names.
  return "";
}

function deriveExtraAliases(alias) {
  const normalized = normalizeForMatch(alias);
  if (!normalized) return [];

  // Remove form and dosage noise so "antigrey tab 500 mg" can match "antigrey"
  const stripped = normalized
    .replace(/\b(tablet|tab|capsule|cap|syrup|inj|injection|cream|gel|soap)\b/g, " ")
    .replace(/\b\d+(\.\d+)?\s*(mg|ml|g|mcg|iu|units?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!stripped || stripped === normalized) return [];
  return [stripped];
}

const WEAK_ALIAS_WORDS = new Set([
  "anti", "tab", "tablet", "cap", "capsule", "syrup", "inj", "injection",
  "cream", "gel", "soap", "wash", "face", "plus", "forte",
  "once", "twice", "thrice", "daily", "day", "days", "week", "weeks",
  "for", "of", "and", "with", "after", "before", "food",
]);

function isWeakAlias(alias) {
  const normalized = normalizeForMatch(alias);
  if (!normalized) return true;
  const tokens = normalized.split(" ").filter(Boolean);
  if (tokens.length === 0) return true;

  if (tokens.length === 1) {
    const t = tokens[0];
    if (t.length < 5) return true;
    if (WEAK_ALIAS_WORDS.has(t)) return true;
  }

  const strongTokenCount = tokens.filter((t) => t.length >= 4 && !WEAK_ALIAS_WORDS.has(t)).length;
  return strongTokenCount === 0;
}

function includesWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  const idx = haystack.indexOf(needle);
  if (idx === -1) return false;
  const before = idx === 0 ? " " : haystack[idx - 1];
  const afterIdx = idx + needle.length;
  const after = afterIdx >= haystack.length ? " " : haystack[afterIdx];
  return /\s/.test(before) && /\s/.test(after);
}

function wordToNumber(word) {
  const map = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30,
  };
  return map[String(word || "").toLowerCase()] || null;
}

function normalizeDurationUnit(unit) {
  const u = String(unit || "").toLowerCase();
  if (u.startsWith("week")) return "weeks";
  if (u.startsWith("month")) return "months";
  return "days";
}

const REGIMEN_BOUNDARY_WORDS = new Set([
  "once", "twice", "thrice", "daily", "day", "days", "week", "weeks", "month", "months",
  "for", "after", "before", "morning", "night", "bedtime", "sos", "as", "needed",
  "od", "bd", "tid", "qid", "weekly", "every",
]);

const DOSAGE_FORM_WORDS = new Set([
  "tab", "tablet", "cap", "capsule", "syrup", "oil", "gel", "cream", "soap",
  "lotion", "drops", "spray", "ointment", "wash", "solution",
]);

const REGIMEN_DETECTION_PATTERN =
  /\b(once|twice|thrice|daily|od|bd|tid|qid|weekly|sos|for\s+\w+\s+(day|days|week|weeks|month|months)|for\s+\d+\s*(day|days|week|weeks|month|months))\b/i;

function trimLeadingArticle(text) {
  return String(text || "").replace(/^(a|an|the)\s+/i, "").trim();
}

function extractCandidatePhrase(sentence) {
  const normalized = normalizeForMatch(sentence);
  const tokens = normalized.split(" ").filter(Boolean);
  const out = [];

  for (const t of tokens) {
    if (REGIMEN_BOUNDARY_WORDS.has(t)) break;
    out.push(t);
    if (out.length >= 6) break;
  }

  const phrase = trimLeadingArticle(out.join(" "));
  return {
    phrase,
    compact: compactForMatch(phrase),
    tokens: phrase.split(" ").filter(Boolean),
  };
}

function levenshteinDistance(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  if (!s) return t.length;
  if (!t) return s.length;

  const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
  for (let i = 0; i <= s.length; i++) dp[i][0] = i;
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s.length][t.length];
}

function normalizedSimilarity(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  if (!s || !t) return 0;
  const dist = levenshteinDistance(s, t);
  return 1 - (dist / Math.max(s.length, t.length));
}

function phoneticToken(token) {
  return String(token || "")
    .toLowerCase()
    .replace(/ph/g, "f")
    .replace(/ght/g, "t")
    .replace(/ck/g, "k")
    .replace(/qu/g, "k")
    .replace(/x/g, "ks")
    .replace(/[^a-z]/g, "")
    .replace(/[aeiou]/g, "")
    .replace(/(.)\1+/g, "$1");
}

function phoneticPhrase(tokens = []) {
  return (tokens || []).map((t) => phoneticToken(t)).join("");
}

function tokenOverlapScore(aTokens, bTokens) {
  const a = new Set(aTokens || []);
  const b = new Set(bTokens || []);
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const token of a) if (b.has(token)) common++;
  return common / Math.max(a.size, b.size);
}

function hasRegimenCue(text) {
  return REGIMEN_DETECTION_PATTERN.test(String(text || ""));
}

function findDosageFormToken(tokens = []) {
  const list = Array.isArray(tokens) ? tokens : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const t = String(list[i] || "").toLowerCase();
    if (DOSAGE_FORM_WORDS.has(t)) return t;
  }
  return "";
}

function splitTranscriptIntoMedicineSegments(transcript) {
  const sentenceBlocks = String(transcript || "")
    .split(/[\n\r]+|[.?!;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments = [];

  for (const block of sentenceBlocks) {
    const commaParts = block.split(",").map((p) => p.trim()).filter(Boolean);
    if (commaParts.length <= 1) {
      const andParts = splitOnRegimenAnd(block);
      segments.push(...andParts);
      continue;
    }

    let current = "";
    for (const part of commaParts) {
      if (!current) {
        current = part;
        continue;
      }

      // Split only when both sides look like complete regimen clauses.
      // This avoids breaking ingredient lists like "A, B, C gel once daily".
      if (hasRegimenCue(current) && hasRegimenCue(part)) {
        segments.push(current.trim());
        current = part;
      } else {
        current = `${current}, ${part}`;
      }
    }
    if (current) {
      const andParts = splitOnRegimenAnd(current.trim());
      segments.push(...andParts);
    }
  }

  return segments;
}

function splitOnRegimenAnd(text) {
  const t = String(text || "").trim();
  if (!t) return [];
  if (!/\band\b/i.test(t)) return [t];

  const parts = t.split(/\s+\band\b\s+/i).map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1) return [t];

  // Only split by "and" when each side looks like a regimen clause.
  // This prevents splitting ingredient names that legitimately include "and".
  const out = [];
  let current = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const next = parts[i];
    const leftHasCue = hasRegimenCue(current);
    const rightHasCue = hasRegimenCue(next);
    if (leftHasCue && rightHasCue) {
      out.push(current.trim());
      current = next;
    } else {
      current = `${current} and ${next}`;
    }
  }
  out.push(current.trim());
  return out.filter(Boolean);
}

function findBestCatalogMatch(sentence, index) {
  const normalizedSentence = normalizeForMatch(sentence);
  const compactSentence = compactForMatch(sentence);
  const candidate = extractCandidatePhrase(sentence);

  let best = null;
  let bestScore = -1;

  for (const item of index) {
    const aliasTokens = item.alias.split(" ").filter(Boolean);
    const phraseMatch = includesWholePhrase(normalizedSentence, item.alias);
    const startsWithAlias = normalizedSentence.startsWith(item.alias);
    const compactContains = item.aliasCompact && item.aliasCompact.length >= 5 && compactSentence.includes(item.aliasCompact);
    const candidateCompact = candidate.compact;
    const aliasCompact = compactForMatch(trimLeadingArticle(item.alias));
    const editSim = normalizedSimilarity(candidateCompact, aliasCompact);
    const overlap = tokenOverlapScore(candidate.tokens, aliasTokens);
    const strongTextMatch = phraseMatch || startsWithAlias || compactContains;
    const prefixHit = aliasTokens.some((a) =>
      candidate.tokens.some((c) =>
        c.length >= 4 && a.length >= 4 && (a.startsWith(c) || c.startsWith(a))
      )
    );
    const candidatePhonetic = phoneticPhrase(candidate.tokens);
    const aliasPhonetic = phoneticPhrase(aliasTokens);
    const phoneticSim = normalizedSimilarity(candidatePhonetic, aliasPhonetic);
    const candidateForm = findDosageFormToken(candidate.tokens);
    const aliasForm = findDosageFormToken(aliasTokens);
    const formAligned = !candidateForm || !aliasForm || candidateForm === aliasForm;
    const fuzzyMatch = editSim >= 0.68 && (overlap >= 0.25 || prefixHit) && formAligned;
    const firstInitialMatch =
      (candidate.tokens[0]?.[0] || "") === (aliasTokens[0]?.[0] || "");
    const phoneticMatch =
      candidate.tokens.length >= 1 &&
      candidate.tokens.length <= 4 &&
      aliasTokens.length <= 4 &&
      Math.abs(candidate.tokens.length - aliasTokens.length) <= 1 &&
      firstInitialMatch &&
      phoneticSim >= 0.58 &&
      formAligned &&
      hasRegimenCue(sentence);
    if (!strongTextMatch && !fuzzyMatch && !phoneticMatch) continue;

    const tokenCount = aliasTokens.length;
    const lengthGapPenalty = Math.abs((candidate.tokens.length || 0) - tokenCount) * 12;
    const shortSinglePenalty = tokenCount === 1 && item.aliasCompact.length <= 5 ? 35 : 0;
    const score =
      Math.min(20, item.aliasCompact.length) +
      (Math.min(tokenCount, 3) * 5) +
      (phraseMatch ? 80 : 0) +
      (startsWithAlias ? 60 : 0) +
      (compactContains ? 45 : 0) +
      (candidateCompact && candidateCompact === aliasCompact ? 70 : 0) +
      Math.round(editSim * 80) +
      Math.round(overlap * 50) +
      Math.round(phoneticSim * 20) -
      lengthGapPenalty -
      shortSinglePenalty;

    if (score > bestScore) {
      bestScore = score;
      best = { canonical: item.canonical, alias: item.alias, score };
    }
  }

  if (!best || best.score < 72) return null;
  return best;
}

function getDoseFreqDurationTiming(sentence) {
  let medicineSuffix = "";
  const dosageMatch = sentence.match(DOSAGE_PATTERN);
  if (dosageMatch) medicineSuffix = ` ${dosageMatch[0].replace(/\s+/g, "")}`;

  const guidelineFrequency = findGuidelineFrequency(sentence);
  let frequency = guidelineFrequency || "OD";
  if (!guidelineFrequency) {
    for (const f of FREQUENCY_PATTERNS) {
      if (f.pattern.test(sentence)) { frequency = f.value; break; }
    }
  }

  const guidelineDuration = findGuidelineDuration(sentence);
  let duration = guidelineDuration || "As advised";
  if (!guidelineDuration) {
    for (const dp of DURATION_PATTERNS) {
      const dm = sentence.match(dp);
      if (dm) {
        const unit = dp.source.includes("week") ? " weeks" : dp.source.includes("month") ? " months" : " days";
        duration = `${dm[1]}${unit}`;
        break;
      }
    }
    if (duration === "As advised") {
      const wordMatch = sentence.match(DURATION_WORD_PATTERN);
      if (wordMatch) {
        const n = wordToNumber(wordMatch[1]);
        if (n != null) duration = `${n} ${normalizeDurationUnit(wordMatch[2])}`;
      }
    }
  }

  let timing = "As directed";
  for (const t of TIMING_PATTERNS) {
    if (t.pattern.test(sentence)) { timing = t.value; break; }
  }

  return { medicineSuffix, frequency, duration, timing };
}

function buildMedicineCatalogIndex(catalog) {
  return (catalog || []).flatMap((row) => {
    const allStrings = collectStringValues(row);
    const finalCanonical = pickCanonicalName(row, allStrings);
    if (!finalCanonical) return [];

    const dynamicNameAliases = Object.entries(row || {})
      .filter(([k, v]) => typeof v === "string" && v.trim() && /(name|alias|brand|generic|product|medicine)/i.test(k))
      .map(([, v]) => v);

    const dynamicArrayAliases = Object.entries(row || {})
      .filter(([k, v]) => Array.isArray(v) && /(name|alias|brand|generic|product|medicine)/i.test(k))
      .flatMap(([, v]) => v)
      .filter((v) => typeof v === "string" && v.trim());

    const aliasPool = [
      finalCanonical,
      row.product_name,
      row.medicine_name,
      row["2_product_name"],
      row["6_generic_name"],
      row.name_en,
      row.name,
      row.generic_name,
      ...dynamicNameAliases,
      ...dynamicArrayAliases,
      ...(row.aliases_en || []),
      ...(row.aliases_hi || []),
      ...(row.aliases_te || []),
    ];

    const baseAliases = aliasPool
      .map(normalizeForMatch)
      .filter((a) => a && !isLikelyProductCode(a));
    const expanded = baseAliases.flatMap((a) => [a, ...deriveExtraAliases(a)]);
    const uniqueAliases = [...new Set(expanded)]
      .filter((a) => a.length >= 3)
      .filter((a) => !isWeakAlias(a));
    return uniqueAliases.map((alias) => ({
      alias,
      aliasCompact: compactForMatch(alias),
      canonical: finalCanonical,
    }));
  });
}

function extractMedicinesWithMatcher(transcript, matcher) {
  const medicines = [];
  const sentences = splitTranscriptIntoMedicineSegments(transcript);

  sentences.forEach((sentence) => {
    const s = sentence.trim();
    if (!s) return;

    const match = matcher(s);
    if (!match) return;
    const medicineName = typeof match === "string" ? match : match?.canonical || match?.name;
    if (!medicineName) return;

    const { medicineSuffix, frequency, duration, timing } = getDoseFreqDurationTiming(s);
    const candidate = extractCandidatePhrase(s);
    const instructionLocal = removeLeadingWordTokens(s, candidate.tokens.length);
    medicines.push({
      name: `${medicineName}${medicineSuffix}`,
      frequency,
      duration,
      timing,
      instructionLocal,
    });
  });

  const grouped = new Map();
  for (const m of medicines) {
    const key = String(m?.name || "").trim().toLowerCase();
    if (!key) continue;

    const prev = grouped.get(key);
    if (!prev) {
      grouped.set(key, m);
      continue;
    }

    // Prefer the richer extraction over defaults from fragmented text.
    const prevScore =
      (prev.duration !== "As advised" ? 2 : 0) +
      (prev.timing !== "As directed" ? 1 : 0) +
      (prev.frequency !== "OD" ? 1 : 0) +
      (prev.instructionLocal ? 1 : 0);
    const nextScore =
      (m.duration !== "As advised" ? 2 : 0) +
      (m.timing !== "As directed" ? 1 : 0) +
      (m.frequency !== "OD" ? 1 : 0) +
      (m.instructionLocal ? 1 : 0);
    if (nextScore > prevScore) grouped.set(key, m);
  }

  return [...grouped.values()];
}

function removeLeadingWordTokens(text, tokenCount) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const n = Number(tokenCount || 0);
  if (n <= 0) return raw;
  const words = raw.split(/\s+/);
  if (words.length <= n) return "";
  return words.slice(n).join(" ").replace(/^[,;:\-.\s]+/, "").trim();
}

export function extractInstructionSlots(transcript) {
  const sentences = splitTranscriptIntoMedicineSegments(transcript);
  return sentences.map((s) => {
    const sentence = String(s || "").trim();
    if (!sentence) return null;
    const candidate = extractCandidatePhrase(sentence);
    const { frequency, duration, timing } = getDoseFreqDurationTiming(sentence);
    return {
      instructionLocal: removeLeadingWordTokens(sentence, candidate.tokens.length),
      frequency,
      duration,
      timing,
    };
  }).filter(Boolean);
}

export function extractMedicines(transcript) {
  return extractMedicinesWithMatcher(transcript, (sentence) => {
    for (const pattern of MEDICINE_PATTERNS) {
      const match = sentence.match(pattern);
      if (match) return match[0].charAt(0).toUpperCase() + match[0].slice(1).toLowerCase();
    }
    return null;
  });
}

export function extractMedicinesFromCatalog(transcript, catalog = []) {
  const index = buildMedicineCatalogIndex(catalog);
  if (index.length === 0) return [];

  const matched = extractMedicinesWithMatcher(transcript, (sentence) => {
    const best = findBestCatalogMatch(sentence, index);
    return best || null;
  });

  return matched.filter((m) => isGoodCanonicalName(m?.name || ""));
}

export function normalizeTranscriptWithCatalog(transcript, catalog = []) {
  const index = buildMedicineCatalogIndex(catalog);
  if (index.length === 0) return transcript || "";

  // Keep comma-separated formulations intact.
  const parts = String(transcript || "").split(/([.?!;\n\r]+)/);
  const out = [];

  for (let i = 0; i < parts.length; i++) {
    const chunk = parts[i];
    if (!chunk || /[.,;?\n\r]+/.test(chunk)) {
      out.push(chunk || "");
      continue;
    }
    const best = findBestCatalogMatch(chunk, index);
    if (!best) {
      out.push(chunk);
      continue;
    }

    const candidate = extractCandidatePhrase(chunk);
    if (!candidate.phrase) {
      out.push(chunk);
      continue;
    }

    const escaped = candidate.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const prefixPattern = new RegExp(`^\\s*(a\\s+|an\\s+|the\\s+)?${escaped}\\b`, "i");
    out.push(chunk.replace(prefixPattern, best.canonical));
  }

  return out.join("");
}
// Generate clean prescription text for printing/saving
export function generatePrescriptionText(patient, medicines, doctorName, notes) {
  const date = new Date().toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
  const lines = [
    `SIGNN Smart Clinic - Prescription`,
    `Date: ${date}`,
    `Patient: ${patient.name} (${patient.uid})`,
    `Doctor: ${doctorName}`,
    ``,
    `Medicines:`,
    ...medicines.map((m, i) => {
      const localInst = String(m?.instructionLocal || "").trim();
      if (localInst) return `${i+1}. ${m.name} ${localInst}`;
      return `${i+1}. ${m.name} - ${m.frequency} x ${m.duration} | ${m.timing}`;
    }),
    ``,
    notes ? `Notes: ${notes}` : "",
  ];
  return lines.filter((l) => l !== undefined).join("\n");
}

function safeFileName(text) {
  return String(text || "prescription")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "prescription";
}

export async function downloadEPrescriptionPdf({
  clinicName = "SIGNN Smart Clinic",
  apptId = "",
  patient = {},
  doctorName = "Doctor",
  medicines = [],
  notes = "",
  language = "",
  transcript = "",
}) {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const fileDate = now.toISOString().slice(0, 10);
  const fileName = `e-prescription-${safeFileName(patient?.uid || apptId || "patient")}-${fileDate}.pdf`;
  const medicinesRows = (Array.isArray(medicines) && medicines.length > 0)
    ? medicines.map((m, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(m?.name || "-")}</td>
        <td>${escapeHtml(m?.frequency || "OD")}</td>
        <td>${escapeHtml(m?.duration || "As advised")}</td>
        <td>${escapeHtml(m?.timing || "As directed")}</td>
      </tr>
    `).join("")
    : `
      <tr>
        <td>1</td>
        <td>No medicines extracted</td>
        <td>-</td>
        <td>-</td>
        <td>-</td>
      </tr>
    `;

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(fileName)}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        font-family: "Segoe UI", Arial, sans-serif;
        margin: 0;
        color: #111827;
        background: #ffffff;
      }
      .page {
        max-width: 900px;
        margin: 22px auto;
        padding: 24px;
        border: 1px solid #d1d5db;
        border-radius: 12px;
      }
      .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        border-bottom: 2px solid #111827;
        padding-bottom: 14px;
      }
      .clinic {
        font-size: 24px;
        font-weight: 700;
        letter-spacing: 0.2px;
      }
      .sub {
        margin-top: 4px;
        color: #4b5563;
        font-size: 12px;
      }
      .meta {
        text-align: right;
        font-size: 12px;
        color: #374151;
        line-height: 1.5;
      }
      .chip {
        display: inline-block;
        border: 1px solid #cbd5e1;
        border-radius: 999px;
        padding: 2px 10px;
        font-size: 11px;
        color: #334155;
        margin-bottom: 6px;
      }
      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px 16px;
        margin-top: 16px;
        padding: 12px;
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        background: #fafafa;
      }
      .field { font-size: 13px; }
      .k { color: #6b7280; font-weight: 600; margin-right: 6px; }
      .section { margin-top: 18px; }
      .label {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.4px;
        color: #111827;
        margin-bottom: 8px;
        text-transform: uppercase;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      th, td {
        border: 1px solid #d1d5db;
        padding: 8px 10px;
        vertical-align: top;
      }
      th {
        background: #f3f4f6;
        text-align: left;
        font-weight: 700;
      }
      td:first-child, th:first-child { width: 44px; text-align: center; }
      .box {
        white-space: pre-wrap;
        line-height: 1.45;
        border: 1px solid #d1d5db;
        border-radius: 8px;
        background: #fafafa;
        padding: 10px 12px;
        font-size: 12px;
      }
      .footer {
        margin-top: 26px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
      }
      .note {
        color: #6b7280;
        font-size: 11px;
      }
      .sign {
        text-align: center;
        min-width: 190px;
      }
      .line {
        border-top: 1px solid #9ca3af;
        margin-bottom: 6px;
      }
      .sign .name { font-size: 12px; font-weight: 600; }
      @media print {
        body { margin: 0; }
        .page {
          border: none;
          border-radius: 0;
          margin: 0;
          padding: 14mm 12mm;
        }
      }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="header">
        <div>
          <div class="clinic">${escapeHtml(clinicName)}</div>
          <div class="sub">Electronic Prescription</div>
        </div>
        <div class="meta">
          <div class="chip">E-PRESCRIPTION</div>
          <div><b>Date:</b> ${escapeHtml(dateStr)}</div>
          <div><b>Time:</b> ${escapeHtml(timeStr)}</div>
        </div>
      </div>

      <div class="grid">
        <div class="field"><span class="k">Patient</span>${escapeHtml(patient?.name || "-")}</div>
        <div class="field"><span class="k">Patient UID</span>${escapeHtml(patient?.uid || "-")}</div>
        <div class="field"><span class="k">Appointment ID</span>${escapeHtml(apptId || "-")}</div>
        <div class="field"><span class="k">Consulting Doctor</span>${escapeHtml(doctorName || "-")}</div>
      </div>

      <div class="section">
        <div class="label">Medicines</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Medicine</th>
              <th>Frequency</th>
              <th>Duration</th>
              <th>Timing</th>
            </tr>
          </thead>
          <tbody>
            ${medicinesRows}
          </tbody>
        </table>
      </div>

      ${notes ? `<div class="section"><div class="label">Clinical Notes</div><div class="box">${escapeHtml(String(notes))}</div></div>` : ""}

      <div class="footer">
        <div class="note">Generated by SIGNN Smart Clinic Platform</div>
        <div class="sign">
          <div class="line"></div>
          <div class="name">${escapeHtml(doctorName || "Doctor")}</div>
          <div class="note">Authorized Signature</div>
        </div>
      </div>
    </div>
    <script>window.onload = () => { window.print(); };</script>
  </body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    throw new Error("Unable to prepare print frame.");
  }

  doc.open();
  doc.write(html);
  doc.close();

  // Wait a tick so the frame can render before triggering print.
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  }, 250);
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


