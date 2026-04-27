// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import guidelineRules from "./data/guidelines.json";
import guidelineCases from "./data/guidelines_cases.json";

const FREQ_CODE_TO_LABEL = {
  "1-0-0": "OD",
  "0-0-1": "OD",
  "0-1-0": "OD",
  "1-0-1": "BD",
  "1-1-0": "BD",
  "0-1-1": "BD",
  "1-1-1": "TID",
};

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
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

function toFrequencyLabel(valueObj) {
  if (!valueObj || typeof valueObj !== "object") return null;
  const m = Number(valueObj.m || 0);
  const a = Number(valueObj.a || 0);
  const n = Number(valueObj.n || 0);
  const total = m + a + n;
  if (total >= 4) return "QID";
  const code = `${m}-${a}-${n}`;
  return FREQ_CODE_TO_LABEL[code] || null;
}

function matchRule(sentence, type) {
  const normalizedSentence = normalizeText(sentence);
  if (!normalizedSentence) return null;
  const rules = Array.isArray(guidelineRules) ? guidelineRules : [];
  for (const rule of rules) {
    if (rule?.type !== type || !Array.isArray(rule.patterns)) continue;
    const matched = rule.patterns.some((pattern) => {
      const normalizedPattern = normalizeText(pattern);
      return normalizedPattern && includesWholePhrase(normalizedSentence, normalizedPattern);
    });
    if (matched) return rule;
  }
  return null;
}

export function findGuidelineFrequency(sentence) {
  const rule = matchRule(sentence, "frequency");
  if (!rule) return null;
  return toFrequencyLabel(rule.value);
}

export function findGuidelineDuration(sentence) {
  const rule = matchRule(sentence, "duration");
  if (!rule) return null;
  return typeof rule.value === "string" ? rule.value : null;
}

export function getGuidelineCases() {
  const list = guidelineCases?.guidelines;
  return Array.isArray(list) ? list : [];
}

