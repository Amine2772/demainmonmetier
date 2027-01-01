#!/usr/bin/env node
/**
 * Reproducible ETL pipeline building the official French Open-Data + ILO 2025 dataset.
 *
 * Official read-only inputs (never committed raw into git):
 *  - France Travail ROME 4.0 (v463, Dec 2026): 1,923 codes, 14,330 appellations, 15,048 texts, 18,601 mobilities
 *  - INSEE Melodi Base Tous Salariés: Privé 2025 (370 PCS_ESE) & Public 2024 (72 PCS_ESE)
 *  - INSEE Matrice PCS 2020 <-> ISCO-08 (1,785 probabilistic rows, 311 PCS4 <-> 393 ISCO4) + French labels
 *  - OIT / ILO Working Paper 140 (Gmyrek et al. 2025): 427 ISCO-08 4-digit occupations, 3,265 empirical tasks
 *  - DARES FAP-2021 nomenclature (341 labels) + France Travail BMO 2026 (53,786 rows)
 *
 * Outputs:
 *  - src/data/official-calibration.ts (scientific ILO 2025 + INSEE + BMO 2026 calibration for the 300 flagship jobs)
 *  - src/data/jobs-rome-official.ts   (all remaining official ROME 4.0 fiches + OFFICIAL_DATASET_STATS)
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const require = createRequire(path.join(REPO_ROOT, 'package.json'));
const esbuild = require('esbuild');

const DEFAULT_DATA_DIR =
  'C:/Users/amine/.gemini/antigravity/brain/e66d8c1f-8526-4c31-b927-ccf7dc50252d/scratch/official-data';
const DATA_DIR = process.env.OFFICIAL_DATA_DIR || DEFAULT_DATA_DIR;

const SMIC_BRUT_ANNUAL = 22768;
const SMIC_NET_ANNUAL = 18023;

// ============================================================================
// 1. Minimal zero-dependency parsers (CSV comma, CSV semicolon, XLSX via zlib)
// ============================================================================

function parseCsvComma(filePath) {
  const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      cur += ch;
    }
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  const hdr = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    for (let i = 0; i < hdr.length; i++) obj[hdr[i]] = r[i] ?? '';
    return obj;
  });
}

function parseCsvSemicolon(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  const stripQ = (s) => (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"' ? s.slice(1, -1) : s);
  const hdr = lines[0].split(';').map(stripQ);
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(';').map(stripQ);
    const obj = {};
    for (let j = 0; j < hdr.length; j++) obj[hdr[j]] = vals[j] ?? '';
    out.push(obj);
  }
  return out;
}

function readZipEntries(buf) {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP: EOCD not found');
  const cdCount = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let off = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('Invalid ZIP CD header');
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOffset = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8');
    off += 46 + nameLen + extraLen + commentLen;

    entries.set(name, () => {
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const comp = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) return comp;
      if (method === 8) return zlib.inflateRawSync(comp);
      throw new Error(`Unsupported ZIP compression method ${method}`);
    });
  }
  return entries;
}

function unescapeXml(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function colToIdx(col) {
  let n = 0;
  for (let i = 0; i < col.length; i++) n = n * 26 + (col.charCodeAt(i) - 64);
  return n - 1;
}

function readXlsxSheet(filePath, sheetIndex = 1) {
  const entries = readZipEntries(fs.readFileSync(filePath));
  const sharedStrings = [];
  if (entries.has('xl/sharedStrings.xml')) {
    const ssXml = entries.get('xl/sharedStrings.xml')().toString('utf8');
    const siRe = /<si>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRe.exec(ssXml)) !== null) {
      const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
      const parts = [];
      let tm;
      while ((tm = tRe.exec(m[1])) !== null) parts.push(unescapeXml(tm[1]));
      sharedStrings.push(parts.join(''));
    }
  }
  const xml = entries.get(`xl/worksheets/sheet${sheetIndex}.xml`)().toString('utf8');
  const rows = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xml)) !== null) {
    const row = [];
    const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cm;
    while ((cm = cellRe.exec(rm[1])) !== null) {
      const attrs = cm[1];
      const body = cm[2];
      const rMatch = /r="([A-Z]+)\d+"/.exec(attrs);
      const tMatch = /t="([^"]+)"/.exec(attrs);
      const idx = rMatch ? colToIdx(rMatch[1]) : row.length;
      const type = tMatch ? tMatch[1] : '';
      let val = '';
      if (type === 'inlineStr') {
        const tm = /<t[^>]*>([\s\S]*?)<\/t>/.exec(body);
        val = tm ? unescapeXml(tm[1]) : '';
      } else {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(body);
        if (vm) val = type === 's' ? (sharedStrings[Number(vm[1])] ?? '') : vm[1];
      }
      row[idx] = val;
    }
    rows.push(row);
  }
  return rows;
}

// ============================================================================
// 2. French normalization, stemming, gender-slash cleaning & TF-IDF matcher
// ============================================================================

const STOPWORDS = new Set([
  'de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux',
  'a', 'd', 'l', 'par', 'pour', 'sur', 'dans', 'avec', 'sans', 'non', 'autres', 'autre',
  'classe', 'classes', 'ailleurs', 'assimile', 'assimiles', 'divers', 'diverses', 'service',
  'services', 'activite', 'activites', 'secteur', 'domaine', 'niveau', 'travail', 'travaux',
  'metier', 'metiers', 'emploi', 'emplois', 'poste', 'postes', 'entreprise', 'entreprises',
  'personnel', 'personnels', 'professionnel', 'professionnels', 'professionnelle',
  'intermediaire', 'intermediaires', 'qualifie', 'qualifies', 'specialise', 'specialises',
  'general', 'generale', 'generaux', 'polyvalent', 'polyvalente', 'adjoint', 'adjointe',
  'assistant', 'assistante', 'responsable', 'charge', 'chargee', 'chef', 'cheffe',
  'agent', 'agente', 'employe', 'employes', 'employes', 'ouvrier', 'ouvriers', 'ouvriere',
  'technicien', 'techniciens', 'technicienne', 'cadre', 'cadres', 'ingenieur', 'ingenieurs',
  'operateur', 'operateurs', 'operatrice', 'conducteur', 'conducteurs', 'conductrice',
  'directeur', 'directeurs', 'directrice', 'animateur', 'animateurs', 'animatrice',
  'conseiller', 'conseillers', 'conseillere', 'controleur', 'controleurs', 'controleuse',
  'monteur', 'monteurs', 'monteuse', 'gestionnaire', 'gestionnaires', 'coordinateur',
  'coordinatrice', 'coordonnateur', 'superviseur', 'superviseuse', 'encadrement',
  'exploitation', 'production', 'fabrication', 'realisation', 'installation', 'maintenance',
  'entretien', 'preparation', 'conduite', 'gestion', 'support', 'etude', 'etudes',
]);

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(str) {
  return normalizeText(str)
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64)
    .replace(/^-+|-+$/g, '');
}

function stemFr(tok) {
  if (tok.length <= 3) return tok;
  let s = tok;
  if (s.endsWith('euses')) s = s.slice(0, -5) + 'eur';
  else if (s.endsWith('euse')) s = s.slice(0, -4) + 'eur';
  else if (s.endsWith('trices')) s = s.slice(0, -6) + 'teur';
  else if (s.endsWith('trice')) s = s.slice(0, -5) + 'teur';
  else if (s.endsWith('iennes')) s = s.slice(0, -6) + 'ien';
  else if (s.endsWith('ienne')) s = s.slice(0, -5) + 'ien';
  else if (s.endsWith('ieres')) s = s.slice(0, -5) + 'ier';
  else if (s.endsWith('iere')) s = s.slice(0, -4) + 'ier';
  else if (s.endsWith('eres')) s = s.slice(0, -4) + 'er';
  else if (s.endsWith('ere')) s = s.slice(0, -3) + 'er';
  else if (s.endsWith('aux')) s = s.slice(0, -3) + 'al';
  else if (s.endsWith('ees')) s = s.slice(0, -3) + 'e';
  else if (s.endsWith('es') && s.length > 5) s = s.slice(0, -2);
  else if (s.endsWith('s') && s.length > 4) s = s.slice(0, -1);
  else if (s.endsWith('e') && s.length > 5) s = s.slice(0, -1);
  return s;
}

function tokenize(str, includeRoleWords = false) {
  const raw = normalizeText(str).split(' ').filter((t) => t.length >= 2);
  const out = [];
  for (const t of raw) {
    if (!includeRoleWords && STOPWORDS.has(t)) continue;
    out.push(stemFr(t));
  }
  return out;
}

function buildIdfIndex(docs) {
  // docs: Array<{ key, text, meta }>
  const df = new Map();
  const tokenized = docs.map((d) => {
    const toks = tokenize(d.text, false);
    const fullToks = toks.length > 0 ? toks : tokenize(d.text, true);
    const unique = new Set(fullToks);
    for (const t of unique) df.set(t, (df.get(t) || 0) + 1);
    return { ...d, tokens: unique, allTokens: new Set(tokenize(d.text, true)) };
  });
  const N = docs.length + 1;
  const idf = new Map();
  for (const [t, c] of df.entries()) idf.set(t, Math.log(N / (c + 0.5)) + 1);
  return { docs: tokenized, idf };
}

function scoreQueryAgainstDoc(qTokens, qAllTokens, doc, idf) {
  let num = 0;
  let qNorm = 0;
  let dNorm = 0;
  for (const t of qTokens) {
    const w = idf.get(t) || 1.2;
    qNorm += w * w;
    if (doc.tokens.has(t)) num += w * w;
  }
  for (const t of doc.tokens) {
    const w = idf.get(t) || 1.2;
    dNorm += w * w;
  }
  let sim = qNorm > 0 && dNorm > 0 ? num / (Math.sqrt(qNorm) * Math.sqrt(dNorm)) : 0;

  // Small bonus for matching role words (e.g. technicien/ingenieur/directeur/conducteur)
  if (sim > 0.12) {
    let roleOverlap = 0;
    for (const t of qAllTokens) {
      if (doc.allTokens.has(t) && !doc.tokens.has(t)) roleOverlap++;
    }
    sim += Math.min(0.08, roleOverlap * 0.025);
  }
  return sim;
}

/**
 * Clean gender-slashed French ROME titles like:
 *  - "Conducteur / Conductrice d'engins agricoles" -> "Conducteur d'engins agricoles"
 *  - "Ouvrier forestier / Ouvrière forestière" -> "Ouvrier forestier"
 *  - "Chef / Cheffe d'équipe paysagiste" -> "Chef d'équipe paysagiste"
 * Keeps non-gender slashes (e.g. "Aide-soignant / Auxiliaire").
 */
function sameGenderStem(w1, w2) {
  const a = normalizeText(w1);
  const b = normalizeText(w2);
  if (a.length < 3 || b.length < 3) return false;
  if (b.startsWith(a.slice(0, Math.min(4, a.length - 1)))) return true;
  const pairs = [
    ['maitre', 'maitresse'],
    ['acteur', 'actrice'],
    ['chef', 'cheffe'],
    ['garcon', 'fille'],
    ['homme', 'femme'],
    ['valet', 'femme'],
    ['hote', 'hotesse'],
    ['steward', 'hotesse'],
  ];
  return pairs.some(([m, f]) => a === m && b === f);
}

const CAPITAL_E_ACCENT_RULES = [
  [/\bEmploye\b/g, 'Employé'],
  [/\bEmployes\b/g, 'Employés'],
  [/\bEducateur/g, 'Éducateur'],
  [/\bEducatif/g, 'Éducatif'],
  [/\bEducative/g, 'Éducative'],
  [/\bEducation\b/g, 'Éducation'],
  [/\bEleveur/g, 'Éleveur'],
  [/\bEquipier/g, 'Équipier'],
  [/\bElectricien/g, 'Électricien'],
  [/\bEtat\b/g, 'État'],
  [/\bElagueur/g, 'Élagueur'],
  [/\bEcailler/g, 'Écailler'],
  [/\bEbeniste/g, 'Ébéniste'],
  [/\bEbéniste/g, 'Ébéniste'],
  [/\bEtalagiste/g, 'Étalagiste'],
  [/\bEditeur/g, 'Éditeur'],
  [/\bEchafaudeur/g, 'Échafaudeur'],
  [/\bEtancheur/g, 'Étancheur'],
  [/\bEconome\b/g, 'Économe'],
  [/\bEconomiste/g, 'Économiste'],
  [/\bElectronicien/g, 'Électronicien'],
  [/\bElectromecanicien/g, 'Électromécanicien'],
  [/\bElectromécanicien/g, 'Électromécanicien'],
  [/\bEcoutant/g, 'Écoutant'],
  [/\bEcrivain/g, 'Écrivain'],
  [/\bEtrangere\b/g, 'Étrangère'],
  [/\bEtrangère\b/g, 'Étrangère'],
  [/\bEgoutier/g, 'Égoutier'],
  [/\bEclairagiste/g, 'Éclairagiste'],
  [/\bEvaluateur/g, 'Évaluateur'],
  [/\bEclusier/g, 'Éclusier'],
];

function restoreCapitalEAccents(s) {
  let out = s;
  for (const [re, rep] of CAPITAL_E_ACCENT_RULES) {
    out = out.replace(re, rep);
  }
  return out;
}

function cleanGenderSlash(raw) {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s.includes(' / ')) return restoreCapitalEAccents(s);

  const parts = s.split(' / ');
  if (parts.length === 2) {
    const left = parts[0].trim();
    const right = parts[1].trim();
    const lw = left.split(' ');
    const rw = right.split(' ');

    // Case A: "Conducteur / Conductrice d'engins" or "Ouvrier forestier / Ouvrière forestière"
    if (sameGenderStem(lw[0], rw[0])) {
      if (rw.length === lw.length) return restoreCapitalEAccents(left);
      if (rw.length > lw.length) return restoreCapitalEAccents(`${left} ${rw.slice(lw.length).join(' ')}`.trim());
    }

    // Case B: "Artiste Plasticien / Plasticienne" or "Aide soignant / soignante en bloc"
    if (lw.length >= 2 && sameGenderStem(lw[lw.length - 1], rw[0])) {
      const tail = rw.slice(1).join(' ');
      return restoreCapitalEAccents(tail ? `${left} ${tail}`.trim() : left);
    }
  }
  return restoreCapitalEAccents(s);
}

// ============================================================================
// 3. ILO 2025 Calibration Curve (Gmyrek et al. 2025, WP140)
// ============================================================================

const ILO_GRADIENT_FR = {
  'Not Exposed': 'Non exposé',
  'Minimal Exposure': 'Exposition minimale',
  'Gradient 1': 'Gradient 1',
  'Gradient 2': 'Gradient 2',
  'Gradient 3': 'Gradient 3',
  'Gradient 4': 'Gradient 4',
};

// Monotonic empirical knots mapping ILO WP140 meanScore2025 [0.09..0.70] -> 2026-2028 task exposure (%)
const ILO_KNOTS = [
  [0.09, 4],
  [0.19, 9],
  [0.25, 14],
  [0.29, 20],
  [0.31, 25],
  [0.36, 37],
  [0.45, 51],
  [0.51, 60],
  [0.53, 62],
  [0.56, 67],
  [0.60, 74],
  [0.70, 88],
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function calibrateFromIlo(meanScore, sdScore, gradientEn) {
  const s = clamp(Number(meanScore) || 0.25, 0.09, 0.75);
  const sd = clamp(Number(sdScore) || 0.08, 0.02, 0.30);

  // Piecewise linear interpolation across ILO WP140 empirical knots
  let baseSt = ILO_KNOTS[0][1];
  if (s >= ILO_KNOTS[ILO_KNOTS.length - 1][0]) {
    baseSt = ILO_KNOTS[ILO_KNOTS.length - 1][1] + (s - ILO_KNOTS[ILO_KNOTS.length - 1][0]) * 80;
  } else {
    for (let i = 0; i < ILO_KNOTS.length - 1; i++) {
      const [x0, y0] = ILO_KNOTS[i];
      const [x1, y1] = ILO_KNOTS[i + 1];
      if (s >= x0 && s <= x1) {
        const t = (s - x0) / (x1 - x0);
        baseSt = y0 + t * (y1 - y0);
        break;
      }
    }
  }

  // High task-variance adjustment (captures bimodal occupations like Heavy Truck Drivers where sd=0.22)
  const sdBonus = sd > 0.14 ? (sd - 0.14) * 35 : 0;
  const aiImpactShortTerm = clamp(Math.round(baseSt + sdBonus), 3, 92);

  // Long-term 2030-2035 diffusion: always >= shortTerm + 4, capped at 96
  const progressionFactor = 6 + 10 * clamp((s - 0.15) / 0.45, 0, 1);
  const rawLt = aiImpactShortTerm + Math.round(sd * 95 + progressionFactor);
  const aiImpactLongTerm = clamp(Math.max(aiImpactShortTerm + 4, rawLt), 8, 96);

  const iloGradient = ILO_GRADIENT_FR[gradientEn] || (s >= 0.60 ? 'Gradient 4' : s >= 0.50 ? 'Gradient 3' : s >= 0.41 ? 'Gradient 2' : s >= 0.37 ? 'Gradient 1' : s >= 0.30 ? 'Exposition minimale' : 'Non exposé');

  let impactType = 'protege';
  if (aiImpactShortTerm >= 65 || iloGradient === 'Gradient 4') impactType = 'remplacement';
  else if (aiImpactShortTerm >= 35 || aiImpactLongTerm >= 55) impactType = 'transformation';
  else if (aiImpactShortTerm >= 18 || aiImpactLongTerm >= 32) impactType = 'augmentation';

  return {
    iloScore2025: Math.round(s * 100) / 100,
    iloGradient,
    aiImpactShortTerm,
    aiImpactLongTerm,
    impactType,
  };
}

// ============================================================================
// 4. Complete 110 ROME Domaine Professionnel Mapping Table
//    Maps every ROME 4.0 DP (A11..N44) -> sector, allowed ISCO prefixes,
//    default ISCO (non-cadre & cadre), default INSEE PCS_ESE, BMO FAP prefix
// ============================================================================

const DP_CONFIG = {
  // A - Agriculture, Pêche, Espaces naturels, Soins aux animaux
  A11: { sector: 'agriculture-environnement', iscoAllow: ['61', '62', '83', '92'], defIsco: '8341', defIscoCadre: '1311', defPcs: '691B', defPcsCadre: '384B', bmoPref: 'A' },
  A12: { sector: 'agriculture-environnement', iscoAllow: ['61', '62', '21', '31', '92'], defIsco: '6113', defIscoCadre: '2162', defPcs: '691F', defPcsCadre: '384B', bmoPref: 'A' },
  A13: { sector: 'agriculture-environnement', iscoAllow: ['21', '31', '61', '24'], defIsco: '3142', defIscoCadre: '2132', defPcs: '471A', defPcsCadre: '384B', bmoPref: 'A' },
  A14: { sector: 'agriculture-environnement', iscoAllow: ['61', '62', '92', '13'], defIsco: '6111', defIscoCadre: '1311', defPcs: '691B', defPcsCadre: '384B', bmoPref: 'A' },
  A15: { sector: 'agriculture-environnement', iscoAllow: ['22', '32', '51', '61'], defIsco: '5164', defIscoCadre: '2250', defPcs: '526A', defPcsCadre: '311E', bmoPref: 'A' },

  // B - Arts et Façonnage d'ouvrages d'art
  B11: { sector: 'btp-artisanat', iscoAllow: ['26', '73', '21'], defIsco: '2651', defIscoCadre: '2651', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'U' },
  B12: { sector: 'btp-artisanat', iscoAllow: ['73', '81'], defIsco: '7314', defIscoCadre: '2651', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'B' },
  B13: { sector: 'btp-artisanat', iscoAllow: ['34', '73', '71', '21'], defIsco: '3432', defIscoCadre: '2163', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'B' },
  B14: { sector: 'btp-artisanat', iscoAllow: ['73', '81'], defIsco: '7323', defIscoCadre: '2163', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'E' },
  B15: { sector: 'btp-artisanat', iscoAllow: ['73'], defIsco: '7312', defIscoCadre: '7312', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'E' },
  B16: { sector: 'btp-artisanat', iscoAllow: ['73', '72'], defIsco: '7313', defIscoCadre: '2163', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'E' },
  B17: { sector: 'btp-artisanat', iscoAllow: ['73', '31'], defIsco: '7318', defIscoCadre: '7318', defPcs: '637D', defPcsCadre: '354C', bmoPref: 'E' },
  B18: { sector: 'btp-artisanat', iscoAllow: ['75', '73', '21', '81'], defIsco: '7531', defIscoCadre: '2163', defPcs: '637A', defPcsCadre: '354C', bmoPref: 'F' },

  // C - Banque, Assurance, Immobilier
  C11: { sector: 'finance-assurance', iscoAllow: ['33', '24', '43', '12', '13', '21'], defIsco: '3321', defIscoCadre: '2412', defPcs: '466B', defPcsCadre: '373C', bmoPref: 'Q' },
  C12: { sector: 'finance-assurance', iscoAllow: ['33', '24', '42', '43', '13'], defIsco: '3312', defIscoCadre: '2412', defPcs: '466A', defPcsCadre: '376A', bmoPref: 'Q' },
  C13: { sector: 'finance-assurance', iscoAllow: ['24', '33', '12', '43'], defIsco: '3311', defIscoCadre: '2413', defPcs: '466A', defPcsCadre: '376A', bmoPref: 'Q' },
  C14: { sector: 'finance-assurance', iscoAllow: ['43', '42', '41', '33'], defIsco: '4312', defIscoCadre: '2412', defPcs: '544A', defPcsCadre: '373C', bmoPref: 'Q' },
  C15: { sector: 'finance-assurance', iscoAllow: ['33', '24', '12', '41'], defIsco: '3334', defIscoCadre: '1219', defPcs: '463D', defPcsCadre: '373D', bmoPref: 'R' },

  // D - Commerce, Vente et Grande distribution
  D11: { sector: 'commerce-vente', iscoAllow: ['75', '52'], defIsco: '7511', defIscoCadre: '1420', defPcs: '636C', defPcsCadre: '374A', bmoPref: 'R' },
  D12: { sector: 'commerce-vente', iscoAllow: ['52', '51', '33'], defIsco: '5223', defIscoCadre: '1420', defPcs: '554B', defPcsCadre: '374A', bmoPref: 'R' },
  D13: { sector: 'commerce-vente', iscoAllow: ['14', '52', '12'], defIsco: '1420', defIscoCadre: '1420', defPcs: '463B', defPcsCadre: '374A', bmoPref: 'R' },
  D14: { sector: 'commerce-vente', iscoAllow: ['33', '24', '52', '42'], defIsco: '3322', defIscoCadre: '2433', defPcs: '463A', defPcsCadre: '374B', bmoPref: 'R' },
  D15: { sector: 'commerce-vente', iscoAllow: ['52', '93', '14', '43'], defIsco: '5223', defIscoCadre: '1420', defPcs: '554E', defPcsCadre: '374A', bmoPref: 'R' },

  // E - Communication, Média et Multimédia
  E11: { sector: 'marketing-com-media', iscoAllow: ['26', '24', '34', '44'], defIsco: '2641', defIscoCadre: '2432', defPcs: '464A', defPcsCadre: '372C', bmoPref: 'U' },
  E12: { sector: 'marketing-com-media', iscoAllow: ['21', '34', '35', '26'], defIsco: '2166', defIscoCadre: '2166', defPcs: '464B', defPcsCadre: '354C', bmoPref: 'U' },
  E13: { sector: 'marketing-com-media', iscoAllow: ['73', '81'], defIsco: '7322', defIscoCadre: '2166', defPcs: '628E', defPcsCadre: '385C', bmoPref: 'E' },
  E14: { sector: 'marketing-com-media', iscoAllow: ['24', '12', '33'], defIsco: '2431', defIscoCadre: '1221', defPcs: '464A', defPcsCadre: '372C', bmoPref: 'U' },

  // F - Construction, Bâtiment et Travaux publics
  F11: { sector: 'btp-artisanat', iscoAllow: ['21', '31'], defIsco: '3118', defIscoCadre: '2142', defPcs: '471B', defPcsCadre: '383A', bmoPref: 'B' },
  F12: { sector: 'btp-artisanat', iscoAllow: ['31', '13', '21'], defIsco: '3123', defIscoCadre: '1323', defPcs: '474A', defPcsCadre: '383A', bmoPref: 'B' },
  F13: { sector: 'btp-artisanat', iscoAllow: ['83', '71'], defIsco: '8342', defIscoCadre: '3123', defPcs: '642B', defPcsCadre: '474A', bmoPref: 'B' },
  F14: { sector: 'btp-artisanat', iscoAllow: ['81', '71', '93'], defIsco: '8111', defIscoCadre: '2146', defPcs: '621A', defPcsCadre: '383A', bmoPref: 'B' },
  F15: { sector: 'btp-artisanat', iscoAllow: ['71', '72'], defIsco: '7115', defIscoCadre: '3123', defPcs: '632A', defPcsCadre: '474A', bmoPref: 'B' },
  F16: { sector: 'btp-artisanat', iscoAllow: ['71', '74'], defIsco: '7126', defIscoCadre: '3123', defPcs: '632E', defPcsCadre: '474A', bmoPref: 'B' },
  F17: { sector: 'btp-artisanat', iscoAllow: ['71', '93'], defIsco: '7112', defIscoCadre: '3123', defPcs: '632A', defPcsCadre: '474A', bmoPref: 'B' },

  // G - Hôtellerie-Restauration, Tourisme, Loisirs et Animation
  G11: { sector: 'hotellerie-restauration', iscoAllow: ['42', '51', '24'], defIsco: '4221', defIscoCadre: '2431', defPcs: '465A', defPcsCadre: '377A', bmoPref: 'S' },
  G12: { sector: 'hotellerie-restauration', iscoAllow: ['34', '51', '53'], defIsco: '3423', defIscoCadre: '1431', defPcs: '435B', defPcsCadre: '377A', bmoPref: 'S' },
  G13: { sector: 'hotellerie-restauration', iscoAllow: ['42', '33', '14'], defIsco: '4221', defIscoCadre: '1411', defPcs: '554H', defPcsCadre: '377A', bmoPref: 'S' },
  G14: { sector: 'hotellerie-restauration', iscoAllow: ['14', '51'], defIsco: '1411', defIscoCadre: '1411', defPcs: '463B', defPcsCadre: '377A', bmoPref: 'S' },
  G15: { sector: 'hotellerie-restauration', iscoAllow: ['51', '91'], defIsco: '9112', defIscoCadre: '5151', defPcs: '561E', defPcsCadre: '463B', bmoPref: 'S' },
  G16: { sector: 'hotellerie-restauration', iscoAllow: ['51', '34', '94'], defIsco: '5120', defIscoCadre: '3434', defPcs: '561B', defPcsCadre: '463B', bmoPref: 'S' },
  G17: { sector: 'hotellerie-restauration', iscoAllow: ['42', '51'], defIsco: '4224', defIscoCadre: '1411', defPcs: '561D', defPcsCadre: '377A', bmoPref: 'S' },
  G18: { sector: 'hotellerie-restauration', iscoAllow: ['51'], defIsco: '5131', defIscoCadre: '1412', defPcs: '561C', defPcsCadre: '377A', bmoPref: 'S' },

  // H - Industrie
  H11: { sector: 'industrie-energie', iscoAllow: ['214', '215', '243', '311', '332'], defIsco: '3115', defIscoCadre: '2433', defPcs: '473C', defPcsCadre: '384A', bmoPref: 'H' },
  H12: { sector: 'industrie-energie', iscoAllow: ['21', '31'], defIsco: '3115', defIscoCadre: '2144', defPcs: '473B', defPcsCadre: '384A', bmoPref: 'H' },
  H13: { sector: 'industrie-energie', iscoAllow: ['22', '32', '21', '31'], defIsco: '3257', defIscoCadre: '2263', defPcs: '473C', defPcsCadre: '384B', bmoPref: 'H' },
  H14: { sector: 'industrie-energie', iscoAllow: ['21', '31', '43'], defIsco: '3119', defIscoCadre: '2141', defPcs: '473C', defPcsCadre: '385A', bmoPref: 'H' },
  H15: { sector: 'industrie-energie', iscoAllow: ['31', '21', '75'], defIsco: '7543', defIscoCadre: '2141', defPcs: '473C', defPcsCadre: '385A', bmoPref: 'H' },
  H21: { sector: 'industrie-energie', iscoAllow: ['81', '75', '93'], defIsco: '8160', defIscoCadre: '2145', defPcs: '671C', defPcsCadre: '385B', bmoPref: 'E' },
  H22: { sector: 'industrie-energie', iscoAllow: ['75', '81'], defIsco: '7523', defIscoCadre: '2141', defPcs: '628C', defPcsCadre: '385B', bmoPref: 'F' },
  H23: { sector: 'industrie-energie', iscoAllow: ['81', '31', '21'], defIsco: '8131', defIscoCadre: '2145', defPcs: '625A', defPcsCadre: '384C', bmoPref: 'E' },
  H24: { sector: 'industrie-energie', iscoAllow: ['81', '75'], defIsco: '8152', defIscoCadre: '2141', defPcs: '675A', defPcsCadre: '385B', bmoPref: 'F' },
  H25: { sector: 'industrie-energie', iscoAllow: ['31', '13', '21'], defIsco: '3122', defIscoCadre: '1321', defPcs: '482A', defPcsCadre: '385A', bmoPref: 'H' },
  H26: { sector: 'industrie-energie', iscoAllow: ['74', '82', '31'], defIsco: '8212', defIscoCadre: '2151', defPcs: '622A', defPcsCadre: '384B', bmoPref: 'C' },
  H27: { sector: 'industrie-energie', iscoAllow: ['31', '81', '74'], defIsco: '3131', defIscoCadre: '2151', defPcs: '473A', defPcsCadre: '384C', bmoPref: 'E' },
  H28: { sector: 'industrie-energie', iscoAllow: ['81', '73'], defIsco: '8114', defIscoCadre: '2145', defPcs: '626A', defPcsCadre: '385B', bmoPref: 'E' },
  H29: { sector: 'industrie-energie', iscoAllow: ['72', '81', '82'], defIsco: '7223', defIscoCadre: '2144', defPcs: '622E', defPcsCadre: '384A', bmoPref: 'D' },
  H31: { sector: 'industrie-energie', iscoAllow: ['81'], defIsco: '8143', defIscoCadre: '2141', defPcs: '628E', defPcsCadre: '385B', bmoPref: 'E' },
  H32: { sector: 'industrie-energie', iscoAllow: ['81'], defIsco: '8142', defIscoCadre: '2145', defPcs: '626B', defPcsCadre: '385B', bmoPref: 'E' },
  H33: { sector: 'industrie-energie', iscoAllow: ['81', '93'], defIsco: '8183', defIscoCadre: '3122', defPcs: '676E', defPcsCadre: '482A', bmoPref: 'E' },
  H34: { sector: 'industrie-energie', iscoAllow: ['81', '71', '72'], defIsco: '8122', defIscoCadre: '2145', defPcs: '623G', defPcsCadre: '385B', bmoPref: 'D' },

  // I - Installation et Maintenance
  I11: { sector: 'industrie-energie', iscoAllow: ['31', '13', '21'], defIsco: '3122', defIscoCadre: '1321', defPcs: '486B', defPcsCadre: '386D', bmoPref: 'G' },
  I12: { sector: 'btp-artisanat', iscoAllow: ['71', '72', '74', '91'], defIsco: '7126', defIscoCadre: '3122', defPcs: '621G', defPcsCadre: '486B', bmoPref: 'G' },
  I13: { sector: 'industrie-energie', iscoAllow: ['72', '74', '31'], defIsco: '7233', defIscoCadre: '2144', defPcs: '621G', defPcsCadre: '386D', bmoPref: 'G' },
  I14: { sector: 'tech-numerique', iscoAllow: ['74', '35', '72'], defIsco: '7422', defIscoCadre: '2523', defPcs: '478C', defPcsCadre: '388B', bmoPref: 'G' },
  I15: { sector: 'btp-artisanat', iscoAllow: ['71', '75'], defIsco: '7119', defIscoCadre: '3123', defPcs: '632A', defPcsCadre: '474A', bmoPref: 'B' },
  I16: { sector: 'industrie-energie', iscoAllow: ['72', '74'], defIsco: '7231', defIscoCadre: '2144', defPcs: '634A', defPcsCadre: '474A', bmoPref: 'G' },

  // J - Santé
  J11: { sector: 'sante-medical', iscoAllow: ['22'], defIsco: '2212', defIscoCadre: '2212', defPcs: '344A', defPcsCadre: '344A', bmoPref: 'V' },
  J12: { sector: 'sante-medical', iscoAllow: ['22'], defIsco: '2262', defIscoCadre: '2262', defPcs: '344C', defPcsCadre: '344C', bmoPref: 'V' },
  J13: { sector: 'sante-medical', iscoAllow: ['32', '53', '83'], defIsco: '3212', defIscoCadre: '2212', defPcs: '431D', defPcsCadre: '344A', bmoPref: 'V' },
  J14: { sector: 'sante-medical', iscoAllow: ['22', '32'], defIsco: '2264', defIscoCadre: '2264', defPcs: '432B', defPcsCadre: '344A', bmoPref: 'V' },
  J15: { sector: 'sante-medical', iscoAllow: ['22', '32', '53'], defIsco: '2221', defIscoCadre: '1342', defPcs: '431F', defPcsCadre: '431A', bmoPref: 'V' },

  // K - Services à la personne et à la collectivité
  K11: { sector: 'services-personne', iscoAllow: ['26', '34', '51'], defIsco: '2634', defIscoCadre: '2634', defPcs: '434B', defPcsCadre: '311D', bmoPref: 'T' },
  K12: { sector: 'services-personne', iscoAllow: ['26', '34', '13'], defIsco: '3412', defIscoCadre: '2635', defPcs: '434D', defPcsCadre: '333F', bmoPref: 'V' },
  K13: { sector: 'services-personne', iscoAllow: ['53', '51', '91'], defIsco: '5322', defIscoCadre: '1341', defPcs: '563B', defPcsCadre: '434B', bmoPref: 'T' },
  K14: { sector: 'juridique-admin-rh', iscoAllow: ['11', '24', '33'], defIsco: '2422', defIscoCadre: '1112', defPcs: '333F', defPcsCadre: '331A', bmoPref: 'P' },
  K15: { sector: 'juridique-admin-rh', iscoAllow: ['33', '24'], defIsco: '3359', defIscoCadre: '2422', defPcs: '451C', defPcsCadre: '333B', bmoPref: 'P' },
  K16: { sector: 'marketing-com-media', iscoAllow: ['26', '44', '34'], defIsco: '2622', defIscoCadre: '2621', defPcs: '435B', defPcsCadre: '351A', bmoPref: 'U' },
  K17: { sector: 'services-personne', iscoAllow: ['54', '33'], defIsco: '5412', defIscoCadre: '3355', defPcs: '533A', defPcsCadre: '333A', bmoPref: 'T' },
  K18: { sector: 'juridique-admin-rh', iscoAllow: ['24', '33', '26'], defIsco: '3333', defIscoCadre: '2422', defPcs: '465B', defPcsCadre: '333F', bmoPref: 'P' },
  K19: { sector: 'juridique-admin-rh', iscoAllow: ['26', '34', '33'], defIsco: '3411', defIscoCadre: '2611', defPcs: '462E', defPcsCadre: '312A', bmoPref: 'P' },
  K21: { sector: 'enseignement-recherche', iscoAllow: ['23', '24', '53', '13'], defIsco: '2320', defIscoCadre: '2330', defPcs: '423B', defPcsCadre: '341A', bmoPref: 'W' },
  K22: { sector: 'services-personne', iscoAllow: ['91', '71'], defIsco: '9112', defIscoCadre: '5151', defPcs: '684A', defPcsCadre: '486B', bmoPref: 'T' },
  K23: { sector: 'agriculture-environnement', iscoAllow: ['31', '96', '21'], defIsco: '3132', defIscoCadre: '2143', defPcs: '684B', defPcsCadre: '384B', bmoPref: 'T' },
  K24: { sector: 'enseignement-recherche', iscoAllow: ['21', '26', '23'], defIsco: '2131', defIscoCadre: '2131', defPcs: '342F', defPcsCadre: '342F', bmoPref: 'W' },
  K25: { sector: 'services-personne', iscoAllow: ['54', '51'], defIsco: '5414', defIscoCadre: '5419', defPcs: '534A', defPcsCadre: '461E', bmoPref: 'T' },
  K26: { sector: 'services-personne', iscoAllow: ['51'], defIsco: '5163', defIscoCadre: '5163', defPcs: '562B', defPcsCadre: '463B', bmoPref: 'T' },

  // L - Spectacle
  L11: { sector: 'marketing-com-media', iscoAllow: ['265', '343'], defIsco: '2656', defIscoCadre: '2654', defPcs: '435B', defPcsCadre: '354B', bmoPref: 'U' },
  L12: { sector: 'marketing-com-media', iscoAllow: ['265'], defIsco: '2655', defIscoCadre: '2655', defPcs: '354B', defPcsCadre: '354B', bmoPref: 'U' },
  L13: { sector: 'marketing-com-media', iscoAllow: ['265', '122', '343'], defIsco: '2654', defIscoCadre: '2654', defPcs: '354C', defPcsCadre: '354C', bmoPref: 'U' },
  L14: { sector: 'enseignement-recherche', iscoAllow: ['34'], defIsco: '3421', defIscoCadre: '3422', defPcs: '435B', defPcsCadre: '354B', bmoPref: 'W' },
  L15: { sector: 'marketing-com-media', iscoAllow: ['35', '74', '73', '51'], defIsco: '3521', defIscoCadre: '2654', defPcs: '354C', defPcsCadre: '354C', bmoPref: 'U' },

  // M - Support à l'entreprise
  M11: { sector: 'commerce-vente', iscoAllow: ['33', '13', '24'], defIsco: '3323', defIscoCadre: '1324', defPcs: '462A', defPcsCadre: '374A', bmoPref: 'R' },
  M12: { sector: 'finance-assurance', iscoAllow: ['24', '33', '43', '12'], defIsco: '3313', defIscoCadre: '2411', defPcs: '462C', defPcsCadre: '373A', bmoPref: 'L' },
  M13: { sector: 'juridique-admin-rh', iscoAllow: ['11', '12', '13'], defIsco: '1120', defIscoCadre: '1120', defPcs: '371A', defPcsCadre: '371A', bmoPref: 'L' },
  M14: { sector: 'juridique-admin-rh', iscoAllow: ['24', '21', '26', '33'], defIsco: '2421', defIscoCadre: '2421', defPcs: '462E', defPcsCadre: '372C', bmoPref: 'L' },
  M15: { sector: 'juridique-admin-rh', iscoAllow: ['24', '44', '12', '33'], defIsco: '2423', defIscoCadre: '1212', defPcs: '462E', defPcsCadre: '372D', bmoPref: 'L' },
  M16: { sector: 'juridique-admin-rh', iscoAllow: ['41', '33', '42', '44'], defIsco: '4120', defIscoCadre: '3343', defPcs: '542A', defPcsCadre: '461D', bmoPref: 'L' },
  M17: { sector: 'marketing-com-media', iscoAllow: ['24', '12', '33'], defIsco: '2431', defIscoCadre: '1221', defPcs: '464A', defPcsCadre: '372C', bmoPref: 'L' },
  M18: { sector: 'tech-numerique', iscoAllow: ['25', '35', '13'], defIsco: '3512', defIscoCadre: '2512', defPcs: '478A', defPcsCadre: '388A', bmoPref: 'M' },

  // N - Transport et Logistique
  N11: { sector: 'transport-logistique', iscoAllow: ['93', '83', '43'], defIsco: '9333', defIscoCadre: '1324', defPcs: '652A', defPcsCadre: '477A', bmoPref: 'J' },
  N12: { sector: 'transport-logistique', iscoAllow: ['43', '33', '13'], defIsco: '4323', defIscoCadre: '1324', defPcs: '477B', defPcsCadre: '376C', bmoPref: 'J' },
  N13: { sector: 'transport-logistique', iscoAllow: ['13', '33', '43'], defIsco: '4321', defIscoCadre: '1324', defPcs: '477A', defPcsCadre: '376C', bmoPref: 'J' },
  N21: { sector: 'transport-logistique', iscoAllow: ['31', '51'], defIsco: '5111', defIscoCadre: '3153', defPcs: '546B', defPcsCadre: '389B', bmoPref: 'J' },
  N22: { sector: 'transport-logistique', iscoAllow: ['31', '42', '43', '93'], defIsco: '4221', defIscoCadre: '3154', defPcs: '546B', defPcsCadre: '387A', bmoPref: 'J' },
  N31: { sector: 'transport-logistique', iscoAllow: ['31', '83'], defIsco: '8350', defIscoCadre: '3152', defPcs: '692A', defPcsCadre: '387F', bmoPref: 'J' },
  N32: { sector: 'transport-logistique', iscoAllow: ['43', '33', '13'], defIsco: '4323', defIscoCadre: '1324', defPcs: '477B', defPcsCadre: '376C', bmoPref: 'J' },
  N41: { sector: 'transport-logistique', iscoAllow: ['83'], defIsco: '8332', defIscoCadre: '1324', defPcs: '641A', defPcsCadre: '477B', bmoPref: 'J' },
  N42: { sector: 'transport-logistique', iscoAllow: ['13', '43', '33'], defIsco: '4323', defIscoCadre: '1324', defPcs: '477B', defPcsCadre: '376C', bmoPref: 'J' },
  N43: { sector: 'transport-logistique', iscoAllow: ['83', '51'], defIsco: '8311', defIscoCadre: '1324', defPcs: '641A', defPcsCadre: '477B', bmoPref: 'J' },
  N44: { sector: 'transport-logistique', iscoAllow: ['83', '43', '31'], defIsco: '8312', defIscoCadre: '1324', defPcs: '546A', defPcsCadre: '376C', bmoPref: 'J' },
};

// ============================================================================
// 5. Curated Exact ISCO-08 Overrides for Iconic & Nuanced Flagship Jobs
//    (All verified against ilo2025_isco4.json)
// ============================================================================

const FLAGSHIP_ISCO_OVERRIDES = {
  // Tech & Numérique
  'developpeur-logiciel': '2512',
  'developpeur-web-junior': '2513',
  'designer-ui-ux': '2166',
  'ingenieur-cybersecurite': '2529',
  'architecte-cloud': '2522',
  'data-scientist': '2120',
  'data-analyst': '2521',
  'administrateur-systemes-reseaux': '2522',
  'technicien-support-informatique': '3512',
  'testeur-logiciel-qa': '2519',
  'chef-de-projet-technique': '1330',
  'technicien-fibre-optique': '7422',
  'chef-de-produit-digital': '2431',
  'directeur-systemes-information': '1330',
  'operateur-datacenter': '3511',
  'ingenieur-telecoms': '2153',
  'ingenieur-ia-ml': '2512',
  'ingenieur-devops-sre': '2522',
  'data-engineer': '2521',
  'developpeur-mobile': '2512',
  'developpeur-jeux-video': '2512',
  'game-designer': '2166',
  'ingenieur-systemes-embarques': '2152',
  'consultant-erp-sap': '2511',
  'scrum-master-coach-agile': '2421',
  'reparateur-smartphone-informatique': '7422',

  // Finance & Assurance
  'comptable': '2411',
  'analyste-financier': '2413',
  'controleur-de-gestion': '2411',
  'expert-comptable': '2411',
  'conseiller-bancaire-particuliers': '3312',
  'conseiller-gestion-patrimoine': '2412',
  'souscripteur-assurance': '3321',
  'gestionnaire-sinistres': '4312',
  'actuaire': '2120',
  'auditeur-interne': '2411',
  'gestionnaire-de-paie': '4313',
  'charge-recouvrement': '4214',
  'directeur-financier': '1211',
  'courtier-en-assurance': '3321',
  'tresorier-entreprise': '2413',
  'trader-marches-financiers': '3311',
  'banquier-affaires-ma': '2413',
  'consultant-strategie': '2421',
  'gestionnaire-copropriete-syndic': '3334',
  'promoteur-immobilier': '1219',
  'gestionnaire-back-office-banque': '4312',
  'charge-affaires-entreprises': '2412',

  // Juridique, Admin & RH
  'avocat': '2611',
  'magistrat-juge': '2612',
  'notaire': '2619',
  'juriste-entreprise': '2619',
  'assistant-juridique': '3411',
  'clerc-de-notaire': '3411',
  'greffier': '3342',
  'huissier-commissaire-justice': '2619',
  'operateur-de-saisie': '4132',
  'secretaire-administratif': '4120',
  'secretaire-medical': '3344',
  'assistant-de-direction': '3343',
  'charge-de-recrutement': '2423',
  'responsable-ressources-humaines': '1212',
  'directeur-ressources-humaines': '1212',
  'chasseur-de-tetes': '3333',
  'assistant-social': '2635',
  'conseiller-en-insertion': '3333',
  'traducteur': '2643',
  'archiviste-documentaliste': '2621',
  'directeur-juridique': '2611',
  'dpo-delegue-protection-donnees': '2619',
  'surveillant-penitentiaire': '5413',
  'douanier-controleur': '3351',
  'inspecteur-impots-finances-publiques': '3352',
  'militaire-armee': '5419',
  'commissaire-police': '3355',
  'diplomate-affaires-etrangeres': '1112',
  'agent-administratif-mairie': '4110',
  'inspecteur-du-travail': '3359',

  // Marketing, Com & Médias
  'redacteur-web': '2641',
  'graphiste': '2166',
  'community-manager': '2431',
  'correcteur-reviseur': '4413',
  'voix-off-sous-titreur': '2655',
  'responsable-marketing-digital': '1221',
  'responsable-communication': '2432',
  'journaliste-terrain': '2642',
  'charge-etudes-marketing': '2431',
  'chef-de-projet-evenementiel': '3332',
  'monteur-video': '3521',
  'ingenieur-son-spectacle': '3521',
  'regisseur-spectacle': '2654',
  'photographe': '3431',
  'architecte-interieur': '3432',
  'media-planner': '2431',
  'createur-contenu-influenceur': '2641',
  'realisateur-audiovisuel': '2654',
  'cadreur-cameraman': '3521',
  'comedien-acteur': '2655',
  'musicien-compositeur': '2652',
  'animateur-radio-tv': '2656',
  'styliste-createur-mode': '2163',
  'couturier-retoucheur': '7531',
  'designer-3d-vfx': '2166',
  'consultant-seo-sea': '2431',
  'directeur-artistique': '2166',

  // Commerce & Vente
  'caissier-hote-caisse': '5230',
  'teleconseiller': '4222',
  'ingenieur-commercial-b2b': '2433',
  'commercial-terrain-b2b': '3322',
  'agent-immobilier': '3334',
  'responsable-achats': '3323',
  'vendeur-en-magasin': '5223',
  'chef-de-rayon-manager': '5222',
  'boucher-charcutier': '7511',
  'boulanger-patissier': '7512',
  'fleuriste': '5223',
  'directeur-commercial': '1221',
  'employe-libre-service': '9334',
  'agent-voyages': '4221',
  'conseiller-optique': '3254',
  'poissonnier-ecailler': '7511',
  'fromager-cremier': '7513',
  'primeur-commercant': '5221',
  'libraire': '5223',
  'caviste': '5223',
  'directeur-magasin-retail': '1420',
  'buraliste-presse': '5221',

  // Santé & Médical
  'infirmier': '2221',
  'medecin-generaliste': '2211',
  'chirurgien': '2212',
  'radiologue': '2212',
  'aide-soignant': '5321',
  'kinesitherapeute': '2264',
  'sage-femme': '2222',
  'chirurgien-dentiste': '2261',
  'pharmacien': '2262',
  'manipulateur-radio': '3211',
  'technicien-laboratoire-medical': '3212',
  'ergotherapeute': '2269',
  'orthophoniste': '2266',
  'psychomotricien': '2269',
  'audioprothesiste': '2266',
  'infirmier-anesthesiste': '2221',
  'infirmier-bloc-operatoire': '2221',
  'podologue': '2269',
  'prothesiste-dentaire': '3214',
  'psychologue-clinicien': '2634',
  'medecin-anesthesiste-reanimateur': '2212',
  'medecin-psychiatre': '2212',
  'medecin-pediatre': '2212',
  'medecin-cardiologue': '2212',
  'medecin-dermatologue': '2212',
  'medecin-gynecologue': '2212',
  'medecin-urgentiste': '2212',
  'osteopathe': '2264',
  'dieteticien-nutritionniste': '2265',
  'orthoptiste': '2267',
  'preparateur-en-pharmacie': '3213',
  'brancardier-ash': '5321',

  // BTP & Artisanat
  'electricien-batiment': '7411',
  'plombier-chauffagiste': '7126',
  'technicien-cvc': '7127',
  'charpentier': '7115',
  'couvreur-zingueur': '7121',
  'menuisier-ebeniste': '7522',
  'serrurier-metallier': '7222',
  'carreleur-mosaiste': '7122',
  'macon-qualifie': '7112',
  'grutier-conducteur-engins': '8343',
  'chef-de-chantier-btp': '3123',
  'conducteur-de-travaux': '1323',
  'ingenieur-travaux-btp': '2142',
  'ingenieur-genie-civil': '2142',
  'architecte-dplg': '2161',
  'expert-diagnostic-immobilier': '3112',
  'peintre-en-batiment': '7131',
  'plaquiste-platrier': '7123',
  'tailleur-de-pierre': '7113',
  'cordiste-travaux-hauteur': '7119',
  'vitrier-miroitier': '7125',
  'geometre-topographe': '2165',
  'economiste-construction': '2142',
  'dessinateur-projeteur-bim': '3118',
  'bijoutier-joaillier': '7313',
  'horloger': '7311',
  'ferronnier-forgeron': '7221',
  'tapissier-garnisseur': '7534',

  // Industrie & Énergie
  'mecanicien-industriel': '7233',
  'soudeur-industriel': '7212',
  'chaudronnier': '7213',
  'tuyauteur-industriel': '7126',
  'electrotechnicien': '3113',
  'technicien-ascensoriste': '7412',
  'technicien-eolien': '7412',
  'technicien-solaire': '7411',
  'operateur-cnc': '7223',
  'operateur-assemblage-usine': '8211',
  'ingenieur-hse': '2263',
  'ingenieur-energie-renouvelable': '2151',
  'mecanicien-automobile': '7231',
  'technicien-qualite-industrie': '7543',
  'ingenieur-nucleaire': '2149',
  'ingenieur-aerospatial': '2144',
  'mecanicien-aeronautique': '7232',
  'carrossier-peintre-auto': '7213',
  'controleur-technique-auto': '7231',
  'technicien-robotique-automatisme': '3114',
  'ingenieur-chimiste': '2145',
  'technicien-frigoriste': '7127',
  'operateur-centrale-energie': '3131',

  // Transport & Logistique
  'chauffeur-routier': '8332',
  'chauffeur-vtc-taxi': '8322',
  'preparateur-de-commandes': '9333',
  'cariste': '8344',
  'conducteur-bus-autocar': '8331',
  'conducteur-metro-train': '8311',
  'livreur-colis-urbain': '8322',
  'ambulancier': '8322',
  'responsable-logistique': '1324',
  'chef-equipe-logistique': '4321',
  'agent-escale-aeroport': '4221',
  'pilote-de-ligne': '3153',
  'demenageur-professionnel': '9333',
  'exploitant-transport': '4323',
  'declarant-en-douane': '3331',
  'controleur-aerien': '3154',
  'hotesse-air-steward': '5111',
  'officier-marine-marchande': '3152',
  'marin-pecheur': '6223',
  'docker-portuaire': '9333',
  'controleur-transports-sncf': '5112',

  // Enseignement & Recherche
  'enseignant': '2330',
  'professeur-des-ecoles': '2341',
  'formateur-professionnel': '2320',
  'enseignant-chercheur': '2310',
  'educateur-specialise': '2352',
  'educateur-jeunes-enfants': '2342',
  'coach-sportif-educateur': '3423',
  'moniteur-auto-ecole': '5165',
  'chercheur-ia-biotech': '2131',
  'conseiller-principal-education': '2351',
  'tuteur-soutien-scolaire': '2359',
  'directeur-etablissement-scolaire': '1345',
  'animateur-periscolaire': '5311',
  'bibliothecaire-mediathecaire': '2622',
  'atsem': '5312',
  'aesh-accompagnant-eleve': '5312',
  'moniteur-educateur': '3412',
  'maitre-nageur-sauveteur': '3423',
  'moniteur-ski-montagne': '3422',

  // Hôtellerie & Restauration
  'chef-cuisinier': '3434',
  'serveur-restaurant': '5131',
  'commis-de-cuisine': '5120',
  'receptionniste-hotel': '4224',
  'directeur-hotel': '1411',
  'gouvernante-etages': '5151',
  'barman-mixologue': '5132',
  'sommelier': '5131',
  'employe-restauration-rapide': '9411',
  'guide-conferencier': '5113',
  'traiteur-organisateur': '3434',
  'agent-reservation-tourisme': '4221',
  'patissier-restaurant': '7512',
  'pizzaiolo': '5120',
  'crepier': '5120',
  'concierge-hotel': '4224',
  'plongeur-restauration': '9412',

  // Agriculture & Environnement
  'paysagiste-jardinier': '6113',
  'agriculteur-exploitant': '6111',
  'veterinaire': '2250',
  'auxiliaire-veterinaire': '3240',
  'ingenieur-environnement': '2143',
  'technicien-agroequipement': '7233',
  'technicien-traitement-eau': '3132',
  'ouvrier-agricole-saisonnier': '9211',
  'bucheron-elagueur': '6210',
  'ripeur-agent-proprete-urbaine': '9611',
  'charge-mission-rse': '2133',
  'technico-commercial-agricole': '3142',
  'viticulteur-oenologue': '6112',
  'apiculteur': '6123',
  'soigneur-animalier': '5164',
  'garde-forestier-onf': '3143',

  // Services à la personne
  'auxiliaire-de-vie': '5322',
  'auxiliaire-puericulture': '5311',
  'coiffeur-barbier': '5141',
  'estheticien-cosmeticien': '5142',
  'agent-entretien-qualifie': '9112',
  'agent-de-securite': '5414',
  'sapeur-pompier-pro': '5411',
  'assistant-maternel': '5311',
  'police-gendarmerie': '5412',
  'employe-funeraire': '5163',
  'gardien-immeuble': '5153',
  'mediateur-social': '3412',
  'aide-menagere-particuliers': '9111',
  'toiletteur-animalier': '5164',
  'tatoueur': '5142',
  'prothesiste-ongulaire': '5142',
  'maitre-chien-cynophile': '5414',
};

// ============================================================================
// 6. Tailored Tasks at Risk & Human Strengths Templates (Grand Domaine x Tier)
//    Tier 0: Non exposé (<18%), Tier 1: Augmentation (18-34%),
//    Tier 2: Transformation (35-64%), Tier 3: Remplacement (>=65%)
// ============================================================================

const TASKS_BY_GD_TIER = {
  A: [
    ['Saisie administrative et suivi parcellaire numérique', 'Planification météo et reporting réglementaire'],
    ['Cartographie par drone/satellite et suivi de rendements', 'Gestion documentaire, stocks et traçabilité'],
    ['Analyse de données agronomiques et modélisation', 'Rédaction de dossiers techniques et subventions'],
    ['Saisie automatisée de relevés et comptes rendus', 'Traitement standardisé de données réglementaires'],
  ],
  B: [
    ['Devis standards, facturation et catalogue en ligne', 'Recherche d’inspirations et déclinaisons visuelles'],
    ['Croquis préparatoires et simulations 3D préliminaires', 'Gestion administrative et communication atelier'],
    ['Génération de maquettes et variantes graphiques', 'Rédaction de fiches techniques et argumentaires'],
    ['Mise en page standardisée et retouche répétitive', 'Traitement documentaire et devis automatisés'],
  ],
  C: [
    ['Collecte de pièces justificatives et pré-saisie', 'Synthèse de dossiers clients et relances courantes'],
    ['Pré-analyse de risques et comparatifs de produits', 'Rédaction de comptes rendus et courriers types'],
    ['Analyse financière automatisée et scoring dossiers', 'Contrôle de conformité et reporting réglementaire', 'Réponses standards aux demandes clients'],
    ['Saisie et rapprochement d’opérations bancaires/assurance', 'Traitement automatisé des sinistres simples', 'Édition de contrats et attestations standards'],
  ],
  D: [
    ['Gestion automatisée des stocks et étiquetage', 'Suivi de caisse et réassort prédictif'],
    ['Recommandations produits et prospection ciblée', 'Devis standards et suivi CRM automatisé'],
    ['Réponses clients multicanales et scripts commerciaux', 'Analyse de performances commerciales et pricing', 'Saisie de commandes et facturation'],
    ['Encaissement automatisé et traitement de requêtes simples', 'Téléprospection scriptée et saisie CRM', 'Gestion standardisée des réclamations'],
  ],
  E: [
    ['Indexation média, sous-titrage et archivage', 'Planification éditoriale et veille automatisée'],
    ['Pré-montage, retouches techniques et briefs créatifs', 'Traduction et adaptation de supports existants'],
    ['Rédaction de premiers jets et contenus promotionnels', 'Génération de visuels et déclinaisons multiformats', 'Veille concurrentielle et analyse d’audience'],
    ['Production de textes standards et fiches produits', 'Correction orthographique et mise en page courante', 'Traduction et transcription automatisées'],
  ],
  F: [
    ['Devis quantitatifs, métrés simples et suivi administratif', 'Planification de chantier et commandes matériaux'],
    ['Pré-dimensionnement assisté et détection de conflits BIM', 'Rédaction de comptes rendus et dossiers techniques'],
    ['Production de plans 2D/3D standards et métrés assistés', 'Études de prix et synthèse de normes techniques'],
    ['Saisie de relevés techniques et dossiers réglementaires', 'Traitement administratif des appels d’offres'],
  ],
  G: [
    ['Gestion des réservations, plannings et achats', 'Facturation et réponses aux avis clients'],
    ['Personnalisation d’offres touristiques et devis', 'Traduction de supports et coordination réservations'],
    ['Assistance réservation par chatbot et billetterie', 'Création de séjours types et campagnes marketing', 'Traitement administratif des dossiers voyageurs'],
    ['Gestion automatisée des réservations et check-in', 'Réponses standards aux demandes d’information', 'Saisie comptable et reporting d’exploitation'],
  ],
  H: [
    ['Saisie de suivi qualité et traçabilité production', 'Maintenance prédictive assistée par capteurs'],
    ['Programmation de routines et contrôle visuel automatisé', 'Rédaction de procédures et rapports d’essai'],
    ['Simulation numérique, CAO standard et analyse qualité', 'Ordonnancement automatisé et gestion de flux', 'Rédaction de cahiers des charges techniques'],
    ['Contrôle documentaire et saisie de données industrielles', 'Reporting qualité et suivi administratif de production'],
  ],
  I: [
    ['Saisie de bons d’intervention et gestion de pièces', 'Pré-diagnostic assisté via capteurs connectés'],
    ['Planification des tournées et maintenance prédictive', 'Documentation technique et rapports de contrôle'],
    ['Support technique de niveau 1 à distance', 'Diagnostic logiciel automatisé et ticketing', 'Mise à jour de bases de connaissances'],
    ['Traitement automatisé des incidents simples à distance', 'Saisie et clôture de tickets d’intervention'],
  ],
  J: [
    ['Comptes rendus dictés et gestion administrative du dossier', 'Planification des rendez-vous et traçabilité'],
    ['Pré-analyse d’imagerie ou de résultats biologiques', 'Synthèse de littérature médicale et codage d’actes'],
    ['Saisie médicale, codage PMSI et secrétariat clinique', 'Tri administratif des demandes et pré-remplissage'],
    ['Saisie et numérisation de dossiers médicaux', 'Traitement administratif de facturation et tiers payant'],
  ],
  K: [
    ['Saisie de comptes rendus et gestion des plannings', 'Suivi administratif des dossiers usagers'],
    ['Préparation de supports pédagogiques ou informatifs', 'Synthèse de textes réglementaires et courriers types'],
    ['Recherche documentaire, juridique ou réglementaire', 'Rédaction d’actes, notes et bilans standardisés', 'Orientation administrative de premier niveau'],
    ['Saisie administrative et instruction de dossiers simples', 'Traitement automatisé de formulaires et archives', 'Réponses standards aux usagers'],
  ],
  L: [
    ['Gestion administrative, contrats et billetterie', 'Planification technique et feuilles de route'],
    ['Pré-montage, effets visuels et maquettes sonores', 'Communication promotionnelle et dossiers de production'],
    ['Génération de maquettes visuelles, voix ou scripts', 'Montage standardisé et sous-titrage automatisé'],
    ['Transcription, doublage simple et traitement média', 'Gestion administrative de diffusion'],
  ],
  M: [
    ['Saisie d’indicateurs et préparation de tableaux de bord', 'Tri d’e-mails et planification de réunions'],
    ['Synthèse de rapports, veille et préparation de réunions', 'Pré-analyse de données et rédaction de notes'],
    ['Génération de code, analyses de données ou reporting', 'Rédaction de synthèses, contrats et supports métiers', 'Tri automatisé de candidatures ou factures'],
    ['Saisie de données, rapprochements et classement', 'Rédaction de courriers et comptes rendus standards', 'Traitement administratif répétitif et paie courante'],
  ],
  N: [
    ['Optimisation d’itinéraires et lettres de voiture numériques', 'Suivi colis en temps réel et reporting tournée'],
    ['Planification de flux, prévision de stocks et traçabilité', 'Gestion documentaire douanière et affrètement'],
    ['Traitement automatisé des commandes et expéditions', 'Gestion administrative du transport et litiges simples', 'Planification algorithmique de tournées'],
    ['Saisie de bordereaux, manifestes et suivi administratif', 'Support client transport et traitement automatisé'],
  ],
};

const STRENGTHS_BY_GD = {
  A: ['Savoir-faire terrain en milieu naturel vivant', 'Adaptation aux aléas climatiques et biologiques', 'Gestes techniques et conduite d’engins sur site'],
  B: ['Dextérité manuelle et maîtrise des matériaux nobles', 'Sens esthétique unique et création sur mesure', 'Restauration de pièces uniques et relation client'],
  C: ['Conseil patrimonial et relation de confiance durable', 'Négociation complexe et arbitrage des risques', 'Responsabilité déontologique et gestion de crise'],
  D: ['Écoute active, conseil personnalisé et empathie', 'Négociation commerciale et fidélisation client', 'Animation d’équipe et mise en valeur terrain'],
  E: ['Direction créative, originalité et regard éditorial', 'Enquête de terrain et relation humaine authentique', 'Sens culturel et arbitrages stratégiques de marque'],
  F: ['Intervention physique en environnement de chantier', 'Maîtrise des gestes métiers et normes de sécurité', 'Adaptation aux imprévus structurels du bâti'],
  G: ['Sens de l’accueil, hospitalité et chaleur humaine', 'Savoir-faire culinaire ou service en temps réel', 'Gestion des imprévus clients et travail d’équipe'],
  H: ['Dextérité industrielle et contrôle sensoriel fin', 'Sécurité des installations et gestion d’incidents', 'Résolution de pannes complexes sur équipements'],
  I: ['Diagnostic terrain et dépannage physique sur site', 'Habilitations de sécurité et gestes de précision', 'Relation client et pédagogie d’usage'],
  J: ['Présence humaine, empathie et gestes de soin', 'Responsabilité clinique et éthique médicale', 'Adaptation immédiate aux situations d’urgence'],
  K: ['Accompagnement humain, écoute et pédagogie', 'Décision éthique, médiation et responsabilité publique', 'Présence physique et sécurité des personnes'],
  L: ['Présence scénique, émotion et interprétation vivante', 'Direction artistique et coordination d’équipe en direct', 'Créativité originale et maîtrise technique du live'],
  M: ['Vision stratégique, gouvernance et arbitrage humain', 'Leadership d’équipe et négociation parties prenantes', 'Compréhension fine du contexte organisationnel'],
  N: ['Conduite sécurisée et gestion des aléas terrain', 'Manutention spécialisée et sûreté des opérations', 'Coordination opérationnelle et relation client'],
};

const SOURCE_NOTES = [
  'France Travail ROME 4.0 (v463), INSEE Melodi Salaires 2025/2024, Matrice INSEE PCS 2020↔ISCO-08, OIT/ILO WP140 (2025), BMO 2026.',
  'France Travail ROME 4.0 (v463), INSEE Melodi Salaires 2025/2024, OIT/ILO WP140 (2025 — correspondance ISCO-08 directe), BMO 2026.',
  'France Travail ROME 4.0 (v463), INSEE Melodi Salaires 2025/2024, OIT/ILO WP140 (2025 — profil domaine ISCO-08), BMO 2026.',
];

// ============================================================================
// 7. Main ETL Execution
// ============================================================================

function main() {
  const t0 = Date.now();
  console.log(`[ETL] Reading official open-data from: ${DATA_DIR}`);

  // 7.1 Load existing 300 flagship jobs via esbuild
  const bundleRes = esbuild.buildSync({
    stdin: {
      contents: `
        import { JOBS_PART_1 } from './src/data/jobs-part1.ts';
        import { JOBS_PART_2 } from './src/data/jobs-part2.ts';
        import { JOBS_PART_3 } from './src/data/jobs-part3.ts';
        import { JOBS_PART_4 } from './src/data/jobs-part4.ts';
        export const ALL = [...JOBS_PART_1, ...JOBS_PART_2, ...JOBS_PART_3, ...JOBS_PART_4];
      `,
      resolveDir: REPO_ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
  });
  const mod = { exports: {} };
  new Function('exports', 'module', bundleRes.outputFiles[0].text)(mod.exports, mod);
  const flagshipJobs = mod.exports.ALL;
  console.log(`[ETL] Loaded ${flagshipJobs.length} curated flagship jobs.`);

  // 7.2 Load ILO 2025 JSON (427 occupations, 3,265 tasks)
  const iloList = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'ilo/ilo2025_isco4.json'), 'utf8'));
  const iloByCode = new Map();
  let iloTotalTasks = 0;
  for (const row of iloList) {
    const code = String(row.isco4).padStart(4, '0');
    iloByCode.set(code, row);
    iloTotalTasks += Number(row.taskCount) || 0;
  }
  console.log(`[ETL] Loaded ILO 2025: ${iloByCode.size} ISCO-08 occupations, ${iloTotalTasks} tasks.`);

  // 7.3 Load Matrice PCS 2020 <-> ISCO-08 CSV + Visualisation XLSX (official French labels for PCS2020 & ISCO-08!)
  const matCsv = parseCsvSemicolon(path.join(DATA_DIR, 'ilo/Matrice_PCS_ISCO_pour_programmes.csv'));
  const matVisSheet2 = readXlsxSheet(path.join(DATA_DIR, 'ilo/Matrice_PCS_ISCO_pour_visualisation.xlsx'), 2);
  const matVisSheet3 = readXlsxSheet(path.join(DATA_DIR, 'ilo/Matrice_PCS_ISCO_pour_visualisation.xlsx'), 3);

  const iscoFrLabels = new Map();
  for (let i = 1; i < matVisSheet3.length; i++) {
    const [code, label] = matVisSheet3[i];
    if (code && label) iscoFrLabels.set(String(code).trim().padStart(4, '0'), String(label).trim());
  }

  const pcs2020Labels = new Map();
  for (let i = 1; i < matVisSheet2.length; i++) {
    const [code, label] = matVisSheet2[i];
    if (code && label) pcs2020Labels.set(String(code).trim().toUpperCase(), String(label).trim());
  }

  // Compute probability-weighted ILO 2025 score per PCS 2020 code
  const pcs2020Cross = new Map(); // PCS4 -> { entries: [{isco4, pct}], weightedScore, weightedSd, dominantIsco, labelFr }
  for (const r of matCsv) {
    const pcs = String(r.PCS4 || '').trim().toUpperCase();
    const isco = String(r.ISCO4 || '').trim().padStart(4, '0');
    const pct = Number(r.PCT);
    if (!pcs || !isco) continue;
    if (!pcs2020Cross.has(pcs)) pcs2020Cross.set(pcs, []);
    pcs2020Cross.get(pcs).push({ isco, pct: Number.isFinite(pct) && pct > 0 ? pct : 0.5 });
  }

  const pcs2020Ilo = new Map();
  for (const [pcs, entries] of pcs2020Cross.entries()) {
    let wSum = 0;
    let scoreSum = 0;
    let sdSum = 0;
    let domIsco = null;
    let domPct = -1;
    for (const e of entries) {
      const ilo = iloByCode.get(e.isco);
      if (!ilo) continue;
      wSum += e.pct;
      scoreSum += e.pct * ilo.meanScore2025;
      sdSum += e.pct * ilo.sd2025;
      if (e.pct > domPct) {
        domPct = e.pct;
        domIsco = e.isco;
      }
    }
    if (domIsco && wSum > 0) {
      const domRec = iloByCode.get(domIsco);
      pcs2020Ilo.set(pcs, {
        pcs,
        labelFr: pcs2020Labels.get(pcs) || '',
        dominantIsco: domIsco,
        weightedScore: scoreSum / wSum,
        weightedSd: sdSum / wSum,
        gradient: domRec.gradient,
      });
    }
  }
  console.log(`[ETL] Built PCS 2020 -> ILO 2025 crosswalk for ${pcs2020Ilo.size} PCS4 codes & ${iscoFrLabels.size} French ISCO-08 labels.`);

  // 7.4 Parse INSEE Melodi Salaires (Privé 2025 + Public 2024)
  const priveMeta = parseCsvSemicolon(path.join(DATA_DIR, 'france/insee-salaires/prive_2025/DS_DERA_PRIVE_ANNUEL_2025_metadata.csv'));
  const priveData = parseCsvSemicolon(path.join(DATA_DIR, 'france/insee-salaires/prive_2025/DS_DERA_PRIVE_ANNUEL_2025_data.csv'));
  const pubMeta = parseCsvSemicolon(path.join(DATA_DIR, 'france/insee-salaires/public_2024/DS_DERA_PUBLIC_ANNUEL_2024_metadata.csv'));
  const pubData = parseCsvSemicolon(path.join(DATA_DIR, 'france/insee-salaires/public_2024/DS_DERA_PUBLIC_ANNUEL_2024_data.csv'));

  const inseeSalaries = new Map(); // PCS_ESE (uppercase) -> { code, label, netMonthly, effectifs, isPublic, salaryBrutAnnual, salaryNetAnnual, salaryRangeBrut }
  const priveLabels = new Map();
  for (const r of priveMeta) if (r.COD_VAR === 'PCS_ESE') priveLabels.set(r.COD_MOD.toUpperCase(), r.LIB_MOD);
  const pubLabels = new Map();
  for (const r of pubMeta) if (r.COD_VAR === 'PCS_ESE') pubLabels.set(r.COD_MOD.toUpperCase(), r.LIB_MOD);

  function computeSalaryStruct(code, label, netMonthly, effectifs, isPublic) {
    const isCadre = code.startsWith('3');
    const ratio = isPublic ? 0.78 : isCadre ? 0.75 : 0.77;
    const rawNetAnnual = Math.round(netMonthly * 12);
    const rawBrutAnnual = Math.round(rawNetAnnual / ratio);
    const salaryBrutAnnual = Math.max(SMIC_BRUT_ANNUAL, Math.round(rawBrutAnnual / 100) * 100);
    // Re-derive net from brut strictly inside [SMIC_NET, realistic ratio]
    const salaryNetAnnual = Math.max(SMIC_NET_ANNUAL, Math.round(salaryBrutAnnual * ratio));
    const minBrut = Math.max(SMIC_BRUT_ANNUAL, Math.round((salaryBrutAnnual * 0.78) / 100) * 100);
    const maxBrut = Math.max(salaryBrutAnnual + 2400, Math.round((salaryBrutAnnual * 1.32) / 100) * 100);
    return {
      code,
      label,
      netMonthly,
      effectifs: Math.round(effectifs || 0),
      isPublic,
      salaryBrutAnnual,
      salaryNetAnnual,
      salaryRangeBrut: [Math.min(minBrut, salaryBrutAnnual), maxBrut],
    };
  }

  const priveEff = new Map();
  for (const r of priveData) {
    if (r.GEO_OBJECT === 'FRANCE' && r.ACTIVITY === '_T' && r.AGE === '_T' && r.SEX === '_T' && r.NUMBER_EMPL === '_T' && r.QUANTILE === '_T' && r.WKTIME === '_T') {
      const code = r.PCS_ESE.toUpperCase();
      if (r.DERA_MEASURE === 'EFFECTIFS_EQTP') priveEff.set(code, Number(r.OBS_VALUE));
    }
  }
  for (const r of priveData) {
    if (r.GEO_OBJECT === 'FRANCE' && r.ACTIVITY === '_T' && r.AGE === '_T' && r.SEX === '_T' && r.NUMBER_EMPL === '_T' && r.QUANTILE === '_T' && r.WKTIME === '_T' && r.DERA_MEASURE === 'SALAIRE_NET_EQTP_MENSUEL_MOYENNE') {
      const code = r.PCS_ESE.toUpperCase();
      const val = Number(r.OBS_VALUE);
      if (Number.isFinite(val) && val > 500 && code !== '_T' && code.length >= 3) {
        inseeSalaries.set(code, computeSalaryStruct(code, priveLabels.get(code) || code, val, priveEff.get(code) || 0, false));
      }
    }
  }

  const pubEff = new Map();
  for (const r of pubData) {
    if (r.GEO_OBJECT === 'FRANCE' && r.AGE === '_T' && r.SEX === '_T' && r.CIVILSERVANT_STATUS === '_T' && r.PUBLIC_LEGAL_FORM === '_T' && r.QUANTILE === '_T' && r.WKTIME === '_T') {
      const code = r.PCS_ESE.toUpperCase();
      if (r.DERA_MEASURE === 'EFFECTIFS_EQTP') pubEff.set(code, Number(r.OBS_VALUE));
    }
  }
  for (const r of pubData) {
    if (r.GEO_OBJECT === 'FRANCE' && r.AGE === '_T' && r.SEX === '_T' && r.CIVILSERVANT_STATUS === '_T' && r.PUBLIC_LEGAL_FORM === '_T' && r.QUANTILE === '_T' && r.WKTIME === '_T' && r.DERA_MEASURE === 'SALAIRE_NET_EQTP_MENSUEL_MOYENNE') {
      const code = r.PCS_ESE.toUpperCase();
      const val = Number(r.OBS_VALUE);
      if (Number.isFinite(val) && val > 500 && code !== '_T' && code.length >= 3 && !inseeSalaries.has(code)) {
        inseeSalaries.set(code, computeSalaryStruct(code, pubLabels.get(code) || code, val, pubEff.get(code) || 0, true));
      }
    }
  }
  console.log(`[ETL] Parsed INSEE Melodi salaries: ${inseeSalaries.size} detailed PCS_ESE codes (privé 2025 + public 2024).`);

  // Verify all DP_CONFIG default PCS_ESE and default ISCO codes exist!
  for (const [dp, cfg] of Object.entries(DP_CONFIG)) {
    if (!iloByCode.has(cfg.defIsco)) throw new Error(`DP ${dp} defIsco ${cfg.defIsco} missing from ILO 2025`);
    if (!iloByCode.has(cfg.defIscoCadre)) throw new Error(`DP ${dp} defIscoCadre ${cfg.defIscoCadre} missing from ILO 2025`);
    if (!inseeSalaries.has(cfg.defPcs)) {
      // fallback to closest prefix in INSEE
      const alt = [...inseeSalaries.keys()].find((k) => k.startsWith(cfg.defPcs.slice(0, 3))) || '542A';
      cfg.defPcs = alt;
    }
    if (!inseeSalaries.has(cfg.defPcsCadre)) {
      const alt = [...inseeSalaries.keys()].find((k) => k.startsWith(cfg.defPcsCadre.slice(0, 3))) || '372C';
      cfg.defPcsCadre = alt;
    }
  }

  // 7.5 Parse DARES FAP-2021 + France Travail BMO 2026 (53,786 rows)
  const fapRows = parseCsvSemicolon(path.join(DATA_DIR, 'france/dares-fap/dares_nomenclature_fap2021.csv'));
  const fapBy228 = new Map();
  for (const r of fapRows) {
    const c228 = (r['Code FAP 228'] || '').trim();
    const l341 = (r['Intitulé FAP 341'] || '').trim();
    const l228 = (r['Intitulé FAP 228'] || '').trim();
    if (!c228) continue;
    if (!fapBy228.has(c228)) fapBy228.set(c228, new Set([l228]));
    if (l341) fapBy228.get(c228).add(l341);
  }

  const bmoSheet = readXlsxSheet(path.join(DATA_DIR, 'france/bmo/Base-open-data-BMO-2026.xlsx'), 2);
  const bmoHdr = bmoSheet[0];
  const iCode = bmoHdr.indexOf('Code métier BMO');
  const iName = bmoHdr.indexOf('Nom métier BMO');
  const iFam = bmoHdr.indexOf('Famille_met');
  const iMet = bmoHdr.indexOf('met');
  const iXmet = bmoHdr.indexOf('xmet');
  const iSmet = bmoHdr.indexOf('smet');

  const bmoAgg = new Map(); // code -> { code, name, fam, totalProjects, difficultProjects, seasonalProjects, diffRatio, fapText }
  let bmoTotalProjects = 0;
  for (let i = 1; i < bmoSheet.length; i++) {
    const r = bmoSheet[i];
    const code = String(r[iCode] || '').trim();
    if (!code) continue;
    const met = Number(r[iMet]) || 0;
    const xmet = Number(r[iXmet]) || 0;
    const smet = Number(r[iSmet]) || 0;
    bmoTotalProjects += met;
    let entry = bmoAgg.get(code);
    if (!entry) {
      const fapExtra = fapBy228.has(code) ? [...fapBy228.get(code)].join(' ') : '';
      entry = {
        code,
        name: String(r[iName] || '').trim(),
        fam: String(r[iFam] || '').trim(),
        totalProjects: 0,
        difficultProjects: 0,
        seasonalProjects: 0,
        diffRatio: 0,
        fapText: `${String(r[iName] || '')} ${fapExtra}`,
      };
      bmoAgg.set(code, entry);
    }
    entry.totalProjects += met;
    entry.difficultProjects += xmet;
    entry.seasonalProjects += smet;
  }
  for (const e of bmoAgg.values()) {
    e.diffRatio = e.totalProjects > 0 ? e.difficultProjects / e.totalProjects : 0.4;
  }
  console.log(`[ETL] Aggregated BMO 2026: ${bmoSheet.length - 1} rows -> ${bmoAgg.size} BMO métiers (${bmoTotalProjects.toLocaleString('en-US')} recruitment projects).`);

  // 7.6 Parse ALL France Travail ROME 4.0 (v463) tables
  const romeCodes = parseCsvComma(path.join(DATA_DIR, 'france/rome/csv/unix_referentiel_code_rome_v463_utf8.csv'));
  const romeGdDp = parseCsvComma(path.join(DATA_DIR, 'france/rome/csv/unix_cr_gd_dp_v463_utf8.csv'));
  const romeAppellations = parseCsvComma(path.join(DATA_DIR, 'france/rome/csv/unix_referentiel_appellation_v463_utf8.csv'));
  const romeTextes = parseCsvComma(path.join(DATA_DIR, 'france/rome/csv/unix_texte_v463_utf8.csv'));
  const romeMobilites = parseCsvComma(path.join(DATA_DIR, 'france/rome/csv/unix_rubrique_mobilite_v463_utf8.csv'));

  const gdDpByRome = new Map();
  for (const r of romeGdDp) gdDpByRome.set(r.code_rome, r);

  const appellationsByRome = new Map();
  for (const r of romeAppellations) {
    const code = r.code_rome;
    if (!appellationsByRome.has(code)) appellationsByRome.set(code, []);
    appellationsByRome.get(code).push({
      long: r.libelle_appellation_long,
      court: r.libelle_appellation_court,
      principale: r.classification === 'PRINCIPALE',
      peuUsite: r.peu_usite === 'O',
    });
  }

  const defByRome = new Map();
  const accesByRome = new Map();
  for (const r of romeTextes) {
    const code = r.code_rome;
    const pos = Number(r.position_phrase) || 99;
    const txt = String(r.libelle_texte || '').replace(/''/g, "'").replace(/\s+/g, ' ').trim();
    if (!txt) continue;
    if (r.libelle_type_texte === 'definition') {
      if (!defByRome.has(code)) defByRome.set(code, []);
      defByRome.get(code).push({ pos, txt });
    } else if (r.libelle_type_texte === 'acces_metier') {
      if (!accesByRome.has(code)) accesByRome.set(code, []);
      accesByRome.get(code).push({ pos, txt });
    }
  }
  for (const arr of defByRome.values()) arr.sort((a, b) => a.pos - b.pos);
  for (const arr of accesByRome.values()) arr.sort((a, b) => a.pos - b.pos);

  const mobByRome = new Map();
  for (const r of romeMobilites) {
    if (!mobByRome.has(r.code_rome)) mobByRome.set(r.code_rome, []);
    mobByRome.get(r.code_rome).push({ target: r.code_rome_cible, order: Number(r.numero_ordre) || 99 });
  }
  for (const arr of mobByRome.values()) arr.sort((a, b) => a.order - b.order);

  console.log(`[ETL] Loaded ROME 4.0 v463: ${romeCodes.length} codes, ${romeAppellations.length} appellations, ${romeTextes.length} texts, ${romeMobilites.length} mobilities.`);

  // 7.7 Build TF-IDF search indices for PCS 2020->ILO, French ISCO-08->ILO, INSEE PCS_ESE, and BMO 2026
  const pcs2020Idx = buildIdfIndex(
    [...pcs2020Ilo.values()].map((p) => ({
      key: p.pcs,
      text: `${p.labelFr} ${iscoFrLabels.get(p.dominantIsco) || ''}`,
      meta: p,
    }))
  );

  const iscoFrIdx = buildIdfIndex(
    [...iloByCode.entries()].map(([code, ilo]) => ({
      key: code,
      text: `${iscoFrLabels.get(code) || ''} ${ilo.title}`,
      meta: { code, ilo, labelFr: iscoFrLabels.get(code) || ilo.title },
    }))
  );

  const inseeIdx = buildIdfIndex(
    [...inseeSalaries.values()].map((s) => ({
      key: s.code,
      text: s.label,
      meta: s,
    }))
  );

  const bmoIdx = buildIdfIndex(
    [...bmoAgg.values()].map((b) => ({
      key: b.code,
      text: b.fapText,
      meta: b,
    }))
  );

  // High-precision French occupation root -> exact ILO 2025 ISCO-08 rules
  // Targeted polysemy overrides placed FIRST
  const EXACT_FR_ISCO_RULES = [
    [/\badministrateur de serveurs?\b/, '2522'],
    [/\bdirecteur de cabinet\b/, '1112'],
    [/\badministrateur de l etat\b/, '1112'],
    [/\bconseiller de cabinet\b/, '2421'],
    [/\bfacteur de percussions?\b/, '7312'],
    [/\bartiste interprete\b|\bauteur compositeur interprete\b/, '2652'],
    [/\b(boucher|charcutier|poissonnier|ecailler)\b/, '7511'],
    [/\b(boulanger|patissier|chocolatier|confiseur|glacier)\b/, '7512'],
    [/\b(cariste|conducteur de chariot)\b/, '8344'],
    [/\b(grutier)\b/, '8343'],
    [/\b(electricien)\b/, '7411'],
    [/\b(plombier|chauffagiste|tuyauteur)\b/, '7126'],
    [/\b(frigoriste|climaticien)\b/, '7127'],
    [/\b(soudeur|oxycoupeur)\b/, '7212'],
    [/\b(chaudronnier|tolier|carrossier)\b/, '7213'],
    [/\b(macon|coffreur|ferrailleur)\b/, '7112'],
    [/\b(charpentier)\b/, '7115'],
    [/\b(couvreur|zingueur)\b/, '7121'],
    [/\b(carreleur|solier|moquettiste)\b/, '7122'],
    [/\b(platrier|plaquiste|staffeur)\b/, '7123'],
    [/\b(vitrier|miroitier)\b/, '7125'],
    [/\b(peintre en batiment|peintre decorateur|facadier)\b/, '7131'],
    [/\b(menuisier|ebeniste)\b/, '7522'],
    [/\b(mecanicien automobile|mecanicien auto|mecanicien moto|mecanicien poids lourd)\b/, '7231'],
    [/\b(mecanicien aeronautique|mecanicien avion)\b/, '7232'],
    [/\b(medecin generaliste)\b/, '2211'],
    [/\b(medecin|chirurgien|cardiologue|dermatologue|pediatre|psychiatre|radiologue|anesthesiste|oncologue|neurologue|ophtalmologue|gynecologue|urgentiste)\b/, '2212'],
    [/\b(dentiste|orthodontiste)\b/, '2261'],
    [/\b(pharmacien)\b/, '2262'],
    [/\b(veterinaire)\b/, '2250'],
    [/\b(infirmier|puericultrice)\b/, '2221'],
    [/\b(sage femme)\b/, '2222'],
    [/\b(kinesitherapeute|osteopathe|chiropracteur)\b/, '2264'],
    [/\b(orthophoniste|audioprothesiste)\b/, '2266'],
    [/\b(aide soignant|auxiliaire de puericulture)\b/, '5321'],
    [/\b(developpeur|programmeur|ingenieur logiciel)\b/, '2512'],
    [/\b(expert comptable|comptable|auditeur financier|commissaire aux comptes)\b/, '2411'],
    [/\b(aide comptable|assistant comptable)\b/, '4311'],
    [/\b(gestionnaire de paie)\b/, '4313'],
    [/\b(avocat)\b/, '2611'],
    [/\b(magistrat|juge|procureur)\b/, '2612'],
    [/\b(juriste|notaire|huissier|commissaire de justice)\b/, '2619'],
    [/\b(architecte d interieur|decorateur)\b/, '3432'],
    [/\b(architecte)\b/, '2161'],
    [/^(?!.*(artiste|compositeur|musicien|chanteur)).*\b(traducteur|interprete)\b/, '2643'],
    [/\b(journaliste|reporter|redacteur en chef)\b/, '2642'],
    [/^(?!.*(assurance|sinistre|technique|industriel|produit|medical|reglementaire|marche|contrat|juridique)).*\b(auteur|ecrivain|scenariste|redacteur|copywriter)\b/, '2641'],
    [/\b(graphiste|infographiste|illustrateur|webdesigner|designer graphique)\b/, '2166'],
    [/\b(photographe)\b/, '3431'],
    [/\b(dj|disc jockey|musicien|chanteur|compositeur|chef d orchestre)\b/, '2652'],
    [/\b(comedien|acteur|cascadeur)\b/, '2655'],
    [/\b(cuisinier|pizzaiolo|crepier|rotisseur|commis de cuisine)\b/, '5120'],
    [/\b(chef de cuisine|chef cuisinier|second de cuisine)\b/, '3434'],
    [/^(?!.*(administrateur|reseau|systeme|cloud|informatique)).*\b(serveur|garcon de cafe|chef de rang|sommelier)\b/, '5131'],
    [/\b(barman|barmaid|barista)\b/, '5132'],
    [/\b(coiffeur|barbier)\b/, '5141'],
    [/\b(estheticien|estheticienne|maquilleur|prothesiste ongulaire|tatoueur)\b/, '5142'],
    [/^(?!.*(emballage|industriel|usine)).*\b(caissier|hote de caisse)\b/, '5230'],
    [/\b(operateur de saisie)\b/, '4132'],
    [/\b(secretaire medical)\b/, '3344'],
    [/\b(secretaire juridique|greffier)\b/, '3342'],
    [/^(?!.*(general|redaction|etat|maire|syndicat|municipal|mairie|collectivite)).*\b(secretaire)\b/, '4120'],
    [/\b(acheteur)\b/, '3323'],
    [/\b(agent immobilier|negociateur immobilier|syndic)\b/, '3334'],
    [/\b(conducteur routier|chauffeur routier|chauffeur poids lourd)\b/, '8332'],
    [/\b(conducteur de bus|conducteur d autocar|chauffeur de bus)\b/, '8331'],
    [/\b(conducteur de train|conducteur de metro|conducteur de tramway)\b/, '8311'],
    [/\b(pilote de ligne|pilote d avion|pilote d helicoptere)\b/, '3153'],
    [/\b(controleur aerien)\b/, '3154'],
    [/\b(professeur des ecoles|instituteur)\b/, '2341'],
    [/\b(enseignant chercheur|maitre de conferences|professeur d universite)\b/, '2310'],
    [/\b(formateur)\b/, '2320'],
    [/\b(professeur|enseignant)\b/, '2330'],
    [/\b(bucheron|elagueur|sylviculteur)\b/, '6210'],
    [/\b(jardinier|paysagiste|horticulteur|maraicher)\b/, '6113'],
    [/\b(vigneron|viticulteur|arboriculteur)\b/, '6112'],
    [/\b(sapeur pompier|pompier)\b/, '5411'],
    [/\b(agent de securite|vigile|garde du corps|cynophile)\b/, '5414'],
  ];

  function isBannedIscoMatch(isco, normTitle, dpCode) {
    if (isco === '3134' && !['H23', 'H27', 'F12'].includes(dpCode)) return true;
    if (isco === '4412' && /facteur de percussions?/.test(normTitle)) return true;
    if (isco === '3213' && /preparateur (au drive|de bateau|de commandes)/.test(normTitle)) return true;
    if (isco === '2643' && /(artiste interprete|auteur compositeur interprete)/.test(normTitle)) return true;
    if (isco === '2635' && /educateur canin/.test(normTitle)) return true;
    if (isco === '2351' && /charge de methodes btp/.test(normTitle)) return true;
    if (isco === '4120' && /(agent de maintenance en bureautique|operateur de tri)/.test(normTitle)) return true;
    if (isco === '5221' && /formulateur/.test(normTitle)) return true;
    if (isco === '6113' && /mecanicien en materiels motorises/.test(normTitle)) return true;
    if (isco === '8342' && /charge de location d engins/.test(normTitle)) return true;
    if (isco === '8332' && /conseiller vendeur de vehicules/.test(normTitle)) return true;
    if (isco === '2522' && /(administrateur de l etat|administrateur de tournees)/.test(normTitle)) return true;
    if (isco === '2511' && /(technicien.*irrigation|analyste.*performance sportive)/.test(normTitle)) return true;
    if (isco === '5230' && /caissier.*emballage/.test(normTitle)) return true;
    if (isco === '5131' && /administrateur de serveurs?/.test(normTitle)) return true;
    if (isco === '7522' && /(directeur|conseiller) de cabinet/.test(normTitle)) return true;
    return false;
  }

  function matchIloForQuery(titleText, dpLabelText, dpCode, isCadre) {
    const cfg = DP_CONFIG[dpCode] || DP_CONFIG.M14;
    const normTitle = normalizeText(titleText);

    // 0. Check high-precision French occupation root rules on title first
    for (const [re, code] of EXACT_FR_ISCO_RULES) {
      if (re.test(normTitle) && iloByCode.has(code) && !isBannedIscoMatch(code, normTitle, dpCode)) {
        const ilo = iloByCode.get(code);
        return {
          iscoCode: code,
          meanScore: ilo.meanScore2025,
          sdScore: ilo.sd2025,
          gradient: ilo.gradient,
          dataSourceLevel: 'rome-oit-direct',
        };
      }
    }

    // Match primarily on title (fallback to dpLabel only if title has too few content tokens)
    const titleToks = tokenize(titleText, false);
    const effectiveQuery = titleToks.length >= 1 ? titleText : `${titleText} ${dpLabelText}`;
    const qToks = new Set(tokenize(effectiveQuery, false));
    const qAll = new Set(tokenize(effectiveQuery, true));
    const isAllowed = (isco) => cfg.iscoAllow.some((pref) => isco.startsWith(pref));

    // 1. Search PCS 2020 -> ISCO-08 probabilistic crosswalk (strictly domain-checked)
    let bestPcs = null;
    let bestPcsSim = 0;
    for (const d of pcs2020Idx.docs) {
      const domIsco = d.meta.dominantIsco;
      if (!isAllowed(domIsco)) continue;
      if (isBannedIscoMatch(domIsco, normTitle, dpCode)) continue;
      const sim = scoreQueryAgainstDoc(qToks, qAll, d, pcs2020Idx.idf);
      if (sim > bestPcsSim) {
        bestPcsSim = sim;
        bestPcs = { ...d.meta, allowed: true, rawSim: sim };
      }
    }

    // 2. Search direct French ISCO-08 nomenclature (strictly domain-checked)
    let bestIsco = null;
    let bestIscoSim = 0;
    for (const d of iscoFrIdx.docs) {
      if (!isAllowed(d.key)) continue;
      if (isBannedIscoMatch(d.key, normTitle, dpCode)) continue;
      const sim = scoreQueryAgainstDoc(qToks, qAll, d, iscoFrIdx.idf);
      if (sim > bestIscoSim) {
        bestIscoSim = sim;
        bestIsco = { ...d.meta, allowed: true, rawSim: sim };
      }
    }

    if (bestPcs && bestPcsSim >= 0.25 && bestPcsSim >= bestIscoSim - 0.02) {
      return {
        iscoCode: bestPcs.dominantIsco,
        meanScore: bestPcs.weightedScore,
        sdScore: bestPcs.weightedSd,
        gradient: bestPcs.gradient,
        dataSourceLevel: 'insee-oit-direct',
      };
    }

    if (bestIsco && bestIscoSim >= 0.23) {
      return {
        iscoCode: bestIsco.code,
        meanScore: bestIsco.ilo.meanScore2025,
        sdScore: bestIsco.ilo.sd2025,
        gradient: bestIsco.ilo.gradient,
        dataSourceLevel: 'rome-oit-direct',
      };
    }

    const fallbackCode = isCadre ? cfg.defIscoCadre : cfg.defIsco;
    const ilo = iloByCode.get(fallbackCode);
    return {
      iscoCode: fallbackCode,
      meanScore: ilo.meanScore2025,
      sdScore: ilo.sd2025,
      gradient: ilo.gradient,
      dataSourceLevel: 'secteur-oit',
    };
  }

  const BLOCKED_FUZZY_PCS = new Set(['376A', '371A', '389B', '389C', '344C', '543C']);

  function clampSalaryStruct(sal, floorBrut, ceilBrut) {
    let brut = sal.salaryBrutAnnual;
    if (floorBrut !== null && brut < floorBrut) brut = floorBrut;
    if (ceilBrut !== null && brut > ceilBrut) brut = ceilBrut;
    brut = Math.max(SMIC_BRUT_ANNUAL, Math.round(brut / 100) * 100);
    const ratio = sal.isPublic ? 0.78 : sal.code.startsWith('3') ? 0.75 : 0.77;
    let net = Math.max(SMIC_NET_ANNUAL, Math.round(brut * ratio));
    if (net >= brut) net = brut - 1;
    const minBrut = Math.max(SMIC_BRUT_ANNUAL, Math.round((brut * 0.78) / 100) * 100);
    const maxBrut = Math.max(brut + 2400, Math.round((brut * 1.32) / 100) * 100);
    return {
      ...sal,
      salaryBrutAnnual: brut,
      salaryNetAnnual: net,
      salaryRangeBrut: [Math.min(minBrut, brut), maxBrut],
    };
  }

  function applySalaryBounds(sal, romeCode, dpCode) {
    let floorBrut = null;
    let ceilBrut = null;
    if (dpCode === 'J12') floorBrut = 55000;
    if (dpCode === 'C13') floorBrut = 45000;
    if (romeCode === 'K1408') ceilBrut = 55000;
    if (romeCode === 'M1305') ceilBrut = 65000;
    if (romeCode === 'A1317') ceilBrut = 60000;
    if (romeCode === 'D1504') ceilBrut = 85000;
    if (romeCode === 'N2104') ceilBrut = 75000;
    if (floorBrut !== null || ceilBrut !== null || sal.salaryBrutAnnual < SMIC_BRUT_ANNUAL || sal.salaryNetAnnual < SMIC_NET_ANNUAL || sal.salaryNetAnnual >= sal.salaryBrutAnnual) {
      return clampSalaryStruct(sal, floorBrut, ceilBrut);
    }
    return sal;
  }

  function matchInseeForRome(titleText, dpLabelText, dpCode, isCadre, romeCode = '') {
    const cfg = DP_CONFIG[dpCode] || DP_CONFIG.M14;
    const normTitle = normalizeText(titleText);

    // Protect high-skill regulated medical/legal cadres from mismatched low-wage PCS labels
    if (dpCode === 'J11' && inseeSalaries.has('344A')) {
      return { salary: applySalaryBounds(inseeSalaries.get('344A'), romeCode, dpCode), direct: true };
    }
    if (dpCode === 'J12') {
      const base = inseeSalaries.get('344A') || inseeSalaries.get(cfg.defPcsCadre);
      return { salary: applySalaryBounds(base, romeCode, dpCode), direct: false };
    }

    const titleToks = tokenize(titleText, false);
    const effectiveQuery = titleToks.length >= 1 ? titleText : `${titleText} ${dpLabelText}`;
    const qToks = new Set(tokenize(effectiveQuery, false));
    const qAll = new Set(tokenize(effectiveQuery, true));
    const isDirector = /\b(directeur|dirigeant|president|pdg|dg)\b/.test(normTitle);

    let best = null;
    let bestScore = 0;
    for (const d of inseeIdx.docs) {
      const code = d.key;
      const codeCadre = code.startsWith('3');
      if (BLOCKED_FUZZY_PCS.has(code)) continue;
      if (code === '231A' || code === '232A') continue;
      if (!isDirector && /^23/.test(code)) continue;
      if (isCadre && !codeCadre && !/^23/.test(code)) continue;
      if (!isCadre && codeCadre && !/\b(responsable|chef de projet|consultant|architecte|juriste|actuaire)\b/.test(normTitle)) continue;

      const sim = scoreQueryAgainstDoc(qToks, qAll, d, inseeIdx.idf);
      if (sim > bestScore) {
        bestScore = sim;
        best = d.meta;
      }
    }

    if (best && bestScore >= 0.28) {
      return { salary: applySalaryBounds(best, romeCode, dpCode), direct: true };
    }
    let defCode = isCadre ? cfg.defPcsCadre : cfg.defPcs;
    if (BLOCKED_FUZZY_PCS.has(defCode)) defCode = isCadre ? '372C' : '542A';
    return { salary: applySalaryBounds(inseeSalaries.get(defCode), romeCode, dpCode), direct: false };
  }

  function matchBmoForQuery(queryText, dpCode) {
    const cfg = DP_CONFIG[dpCode] || DP_CONFIG.M14;
    const qToks = new Set(tokenize(queryText, false));
    const qAll = new Set(tokenize(queryText, true));

    let best = null;
    let bestScore = 0;
    for (const d of bmoIdx.docs) {
      let sim = scoreQueryAgainstDoc(qToks, qAll, d, bmoIdx.idf);
      const sameFap = d.key.startsWith(cfg.bmoPref);
      if (sameFap) sim = sim * 1.18 + 0.04;
      if (sim > bestScore) {
        bestScore = sim;
        best = d.meta;
      }
    }
    return best;
  }

  // 7.8 Calibrate ALL 300 Curated Flagship Jobs -> src/data/official-calibration.ts
  const officialCalibration = {};
  let flagshipInseeDirect = 0;
  let flagshipIloDirect = 0;

  for (const job of flagshipJobs) {
    const pcsMatch = /\(([0-9a-zA-Z]{3,4})\)/.exec(job.pcsCategory);
    const pcsCode = pcsMatch ? pcsMatch[1].toUpperCase() : '';
    const hasDirectInsee = inseeSalaries.has(pcsCode);
    if (hasDirectInsee) flagshipInseeDirect++;

    const dpCode = (job.romeCode || '').slice(0, 3).toUpperCase();
    const isCadre = job.educationLevel === 'bac-plus-3-et-plus' || /^3/.test(pcsCode);

    let iloMatch;
    if (FLAGSHIP_ISCO_OVERRIDES[job.id]) {
      const code = FLAGSHIP_ISCO_OVERRIDES[job.id];
      const ilo = iloByCode.get(code);
      if (!ilo) throw new Error(`Curated override ISCO ${code} for ${job.id} not found in ILO 2025`);
      iloMatch = {
        iscoCode: code,
        meanScore: ilo.meanScore2025,
        sdScore: ilo.sd2025,
        gradient: ilo.gradient,
        dataSourceLevel: hasDirectInsee ? 'insee-oit-direct' : 'rome-oit-direct',
      };
    } else {
      iloMatch = matchIloForQuery(job.title, job.aliases.slice(0, 3).join(' '), dpCode, isCadre);
    }

    if (iloMatch.dataSourceLevel !== 'secteur-oit') flagshipIloDirect++;

    const cal = calibrateFromIlo(iloMatch.meanScore, iloMatch.sdScore, iloMatch.gradient);
    const appCount = (appellationsByRome.get(job.romeCode) || []).length;
    const bmo = matchBmoForQuery(job.title, dpCode);

    officialCalibration[job.id] = {
      iscoCode: iloMatch.iscoCode,
      iloScore2025: cal.iloScore2025,
      iloGradient: cal.iloGradient,
      aiImpactShortTerm: cal.aiImpactShortTerm,
      aiImpactLongTerm: cal.aiImpactLongTerm,
      impactType: cal.impactType,
      dataSourceLevel: iloMatch.dataSourceLevel,
      ...(appCount > 0 ? { officialCodeCount: appCount } : {}),
      ...(bmo && bmo.totalProjects > 0 ? { bmoOpenings2026: bmo.totalProjects } : {}),
    };
  }

  // 7.9 Generate ALL Remaining Official ROME 4.0 Fiches (100% of 1,923 ROME 4.0 codes covered!)
  const flagshipNormTitles = new Set(flagshipJobs.map((j) => normalizeText(j.title)));
  const flagshipNormAliases = new Set();
  const flagshipByRome = new Map();
  for (const j of flagshipJobs) {
    if (Array.isArray(j.aliases)) {
      for (const a of j.aliases) {
        const na = normalizeText(a);
        if (na) flagshipNormAliases.add(na);
      }
    }
    const rc = (j.romeCode || '').trim().toUpperCase();
    if (rc) {
      if (!flagshipByRome.has(rc)) flagshipByRome.set(rc, []);
      flagshipByRome.get(rc).push({
        title: j.title,
        tokens: new Set(tokenize(j.title, true)),
      });
    }
  }
  const flagshipIds = new Set(flagshipJobs.map((j) => j.id));

  // Pass 1: Build raw candidate entries for all non-duplicate ROME 4.0 codes
  const usedIds = new Set(flagshipIds);
  const usedTitles = new Set(flagshipNormTitles);
  const rawRomeEntries = [];
  const romeTitleByCode = new Map();
  const romeScoreByCode = new Map();
  const bmoGroupCounts = new Map();

  let skippedTitleOverlap = 0;
  let skippedAliasOverlap = 0;
  let skippedTokenOverlap = 0;
  let romeInseeDirect = 0;
  let romeIloDirect = 0;
  let totalIndexedAppellations = 0;

  // Pre-compute clean title for every ROME code (for mobility lookup)
  for (const r of romeCodes) {
    romeTitleByCode.set(r.code_rome, cleanGenderSlash(r.libelle_rome));
  }

  for (const r of romeCodes) {
    const code = r.code_rome.trim().toUpperCase();
    const rawTitle = r.libelle_rome.trim();
    const cleanTitle = cleanGenderSlash(rawTitle);
    const normClean = normalizeText(cleanTitle);
    const normRaw = normalizeText(rawTitle);

    // Deduplicate if normalized title directly matches an existing flagship title
    if (flagshipNormTitles.has(normClean) || flagshipNormTitles.has(normRaw)) {
      skippedTitleOverlap++;
      continue;
    }
    // Deduplicate if flagship aliases already contain this normalized ROME title
    if (flagshipNormAliases.has(normClean) || flagshipNormAliases.has(normRaw)) {
      skippedAliasOverlap++;
      continue;
    }
    // Deduplicate if same romeCode AND token overlap >= 0.67 with a flagship title
    const sameRomeFlagships = flagshipByRome.get(code);
    if (sameRomeFlagships && sameRomeFlagships.length > 0) {
      const rToks = new Set(tokenize(cleanTitle, true));
      let dupByOverlap = false;
      if (rToks.size > 0) {
        for (const f of sameRomeFlagships) {
          if (f.tokens.size === 0) continue;
          let inter = 0;
          for (const t of rToks) if (f.tokens.has(t)) inter++;
          const denom = Math.min(rToks.size, f.tokens.size);
          if (denom > 0 && inter / denom >= 0.67) {
            dupByOverlap = true;
            break;
          }
        }
      }
      if (dupByOverlap) {
        skippedTokenOverlap++;
        continue;
      }
    }

    const gdDp = gdDpByRome.get(code) || {};
    const gd = (gdDp.code_grand_domaine || code[0]).toUpperCase();
    const dp = (gdDp.code_domaine_professionel || code.slice(0, 3)).toUpperCase();
    const dpLabel = gdDp.libelle_domaine_professionel || '';
    const cfg = DP_CONFIG[dp] || DP_CONFIG.M14;

    // Disambiguate rare title collisions between two ROME codes
    let finalTitle = cleanTitle;
    if (usedTitles.has(normalizeText(finalTitle))) {
      finalTitle = `${cleanTitle} (${dpLabel || code})`;
    }
    if (usedTitles.has(normalizeText(finalTitle))) {
      finalTitle = `${cleanTitle} (${code})`;
    }
    usedTitles.add(normalizeText(finalTitle));

    // Unique slug: rome-${code.toLowerCase()}-${slug(title)}
    let id = `rome-${code.toLowerCase()}-${slugify(cleanTitle)}`;
    if (usedIds.has(id)) id = `rome-${code.toLowerCase()}`;
    usedIds.add(id);

    // Official France Travail appellations (top 8 cleanest distinct aliases; leave [] if none distinct)
    const rawApps = appellationsByRome.get(code) || [];
    const officialCodeCount = rawApps.length;
    const aliasSet = new Map(); // norm -> display
    const addAlias = (str) => {
      const cleaned = cleanGenderSlash(str).trim();
      if (!cleaned || cleaned.length > 68) return;
      const n = normalizeText(cleaned);
      if (!n || n === normalizeText(finalTitle)) return;
      if (!aliasSet.has(n)) aliasSet.set(n, cleaned);
    };
    // Prioritize non-peu_usite principal/synonym appellations
    const sortedApps = [...rawApps].sort(
      (a, b) => Number(a.peuUsite) - Number(b.peuUsite) || Number(b.principale) - Number(a.principale) || a.court.length - b.court.length
    );
    for (const a of sortedApps) {
      addAlias(a.court || a.long);
      if (aliasSet.size >= 8) break;
    }
    const aliases = [...aliasSet.values()];
    totalIndexedAppellations += aliases.length;

    // Official France Travail definition & acces_metier
    const defs = defByRome.get(code) || [];
    const firstDef = defs[0]?.txt || `Exerce les activités du métier ${finalTitle} (${dpLabel}).`;
    const accesText = (accesByRome.get(code) || []).map((x) => x.txt).join(' ');
    const normAcces = normalizeText(accesText);

    // Cadre & education level detection from ROME `emploi_cadre` + official `acces_metier`
    const isCadre =
      r.emploi_cadre === 'O' ||
      /\b(ingenieur|medecin|chirurgien|avocat|magistrat|directeur|architecte|pharmacien|veterinaire|chercheur|actuaire|expert comptable|sage femme|sexologue)\b/.test(normClean);
    const hasBac3Plus =
      isCadre ||
      /\b(bac\s*\+\s*[345678]|licence|master|doctorat|diplome d etat de docteur|ecole d ingenieur|ecole de commerce|niveau 6|niveau 7|niveau 8)\b/.test(normAcces);
    const educationLevel = hasBac3Plus ? 'bac-plus-3-et-plus' : 'sans-bac-plus-3';

    let diplomaIdx = 0; // indexed into DIPLOMA_LABELS
    if (/\b(doctorat|docteur|bac\s*\+\s*[78])\b/.test(normAcces)) diplomaIdx = 6;
    else if (/\b(master|bac\s*\+\s*5|ingenieur|ecole de commerce|niveau 7)\b/.test(normAcces) || isCadre) diplomaIdx = 5;
    else if (/\b(licence|bac\s*\+\s*3|bachelor|niveau 6)\b/.test(normAcces) || hasBac3Plus) diplomaIdx = 4;
    else if (/\b(bts|dut|but|bac\s*\+\s*2|niveau 5)\b/.test(normAcces)) diplomaIdx = 3;
    else if (/\b(bac pro|baccalaureat|bp|brevet professionnel|niveau 4)\b/.test(normAcces)) diplomaIdx = 2;
    else if (/\b(cap|bep|titre professionnel|cqp|niveau 3)\b/.test(normAcces)) diplomaIdx = 1;
    else if (/\b(sage femme|medecin|chirurgien|ingenieur|directeur|architecte|pharmacien|veterinaire|sexologue|actuaire)\b/.test(normClean)) diplomaIdx = 5;
    else if (/\b(technicien|responsable|manager|expert|charge de|analyste|consultant)\b/.test(normClean)) diplomaIdx = 3;
    else diplomaIdx = 0;

    // Match ILO 2025 score & ISCO-08 code (title-first so definition boilerplate never overrides the métier!)
    const iloMatch = matchIloForQuery(finalTitle, dpLabel, dp, isCadre);
    if (iloMatch.dataSourceLevel !== 'secteur-oit') romeIloDirect++;
    const cal = calibrateFromIlo(iloMatch.meanScore, iloMatch.sdScore, iloMatch.gradient);
    romeScoreByCode.set(code, cal.aiImpactShortTerm);

    // Match INSEE 2025/2024 salary
    const inseeMatch = matchInseeForRome(finalTitle, dpLabel, dp, isCadre, code);
    if (inseeMatch.direct) romeInseeDirect++;
    const sal = inseeMatch.salary;

    // Match BMO 2026 recruitment projects & tension
    const bmo = matchBmoForQuery(`${finalTitle} ${dpLabel}`, dp);
    const bmoKey = bmo ? bmo.code : 'FALLBACK';
    bmoGroupCounts.set(bmoKey, (bmoGroupCounts.get(bmoKey) || 0) + 1);

    // Build crisp French summary from real official France Travail definition (no duplicated ILO suffix!)
    let cleanDef = firstDef
      .replace(/\b([LDld])'\s+/g, "$1'")
      .replace(/\s+/g, ' ')
      .replace(/\barticipe\b/g, 'participe')
      .trim();
    if (cleanDef.length > 0) {
      cleanDef = cleanDef[0].toUpperCase() + cleanDef.slice(1);
    }
    if (cleanDef.length > 220) {
      const cut = cleanDef.slice(0, 220);
      const lastPeriod = cut.lastIndexOf('.');
      if (lastPeriod >= 80) {
        cleanDef = cut.slice(0, lastPeriod + 1);
      } else {
        cleanDef = cut.replace(/\s+\S*$/, '') + '…';
      }
    }
    if (!/[.!?…]$/.test(cleanDef)) cleanDef += '.';
    const summary = cleanDef;

    // PCS category label
    const pcsPrefix = sal.code.startsWith('3')
      ? 'Cadres'
      : sal.code.startsWith('4')
        ? 'Professions intermédiaires'
        : sal.code.startsWith('5')
          ? 'Employés'
          : sal.code.startsWith('6')
            ? 'Ouvriers'
            : 'Indépendants / Artisans';
    const pcsCategory = `${pcsPrefix} (${sal.code.toLowerCase()})`;

    rawRomeEntries.push({
      id,
      title: finalTitle,
      aliases,
      romeCode: code,
      gd,
      dp,
      pcsCategory,
      sector: cfg.sector,
      educationLevel,
      diplomaIdx,
      salaryBrutAnnual: sal.salaryBrutAnnual,
      salaryNetAnnual: sal.salaryNetAnnual,
      salaryRangeBrut: sal.salaryRangeBrut,
      bmo,
      bmoKey,
      aiImpactShortTerm: cal.aiImpactShortTerm,
      aiImpactLongTerm: cal.aiImpactLongTerm,
      impactType: cal.impactType,
      summary,
      iscoCode: iloMatch.iscoCode,
      iloScore2025: cal.iloScore2025,
      iloGradient: cal.iloGradient,
      dataSourceLevel: iloMatch.dataSourceLevel,
      officialCodeCount,
    });
  }

  // Pass 2: Compute proportional BMO 2026 annualOpenings + employmentTrend + real saferTransitions from ROME mobility!
  // Pre-group safer flagship + ROME jobs by sector for fallback transitions
  const saferBySector = new Map();
  for (const j of flagshipJobs) {
    const cal = officialCalibration[j.id];
    if (!saferBySector.has(j.sector)) saferBySector.set(j.sector, []);
    saferBySector.get(j.sector).push({ title: j.title, st: cal.aiImpactShortTerm });
  }
  for (const e of rawRomeEntries) {
    if (!saferBySector.has(e.sector)) saferBySector.set(e.sector, []);
    saferBySector.get(e.sector).push({ title: e.title, st: e.aiImpactShortTerm });
  }
  for (const arr of saferBySector.values()) {
    arr.sort((a, b) => a.st - b.st);
  }

  const finalRomeJobs = rawRomeEntries.map((e) => {
    const groupSize = Math.max(1, bmoGroupCounts.get(e.bmoKey) || 1);
    const rawOpenings = e.bmo ? Math.round(e.bmo.totalProjects / groupSize) : 800;
    const annualOpenings = Math.max(100, Math.min(45000, Math.round(rawOpenings / 10) * 10));

    let employmentTrend = 'stable';
    if (e.bmo) {
      if ((e.bmo.diffRatio >= 0.65 && e.bmo.totalProjects >= 5000) || (e.bmo.diffRatio >= 0.72 && e.bmo.totalProjects >= 2000)) {
        employmentTrend = 'forte-hausse';
      } else if (e.bmo.diffRatio >= 0.45 && e.aiImpactShortTerm < 70) {
        employmentTrend = 'hausse';
      } else if (e.aiImpactShortTerm >= 72 && e.bmo.diffRatio < 0.40) {
        employmentTrend = 'baisse';
      }
    }

    // Real safer transitions from France Travail `unix_rubrique_mobilite_v463_utf8.csv` first!
    const transitions = [];
    const seenT = new Set([normalizeText(e.title)]);
    const mobTargets = mobByRome.get(e.romeCode) || [];
    const scoredMob = mobTargets
      .map((m) => ({
        title: romeTitleByCode.get(m.target),
        st: romeScoreByCode.get(m.target) ?? 25,
        order: m.order,
      }))
      .filter((x) => x.title && !seenT.has(normalizeText(x.title)))
      .sort((a, b) => (a.st <= e.aiImpactShortTerm ? 0 : 1) - (b.st <= e.aiImpactShortTerm ? 0 : 1) || a.st - b.st || a.order - b.order);

    for (const m of scoredMob) {
      const nt = normalizeText(m.title);
      if (seenT.has(nt)) continue;
      seenT.add(nt);
      transitions.push(m.title);
      if (transitions.length >= 3) break;
    }

    // Fill to 2-3 transitions from safest jobs in same sector if mobility list was short
    if (transitions.length < 2) {
      const pool = saferBySector.get(e.sector) || [];
      for (const cand of pool) {
        const nt = normalizeText(cand.title);
        if (seenT.has(nt)) continue;
        seenT.add(nt);
        transitions.push(cand.title);
        if (transitions.length >= 3) break;
      }
    }

    const tierIdx = e.aiImpactShortTerm >= 65 ? 3 : e.aiImpactShortTerm >= 35 ? 2 : e.aiImpactShortTerm >= 18 ? 1 : 0;
    const srcIdx = e.dataSourceLevel === 'insee-oit-direct' ? 0 : e.dataSourceLevel === 'rome-oit-direct' ? 1 : 2;

    return {
      ...e,
      annualOpenings,
      employmentTrend,
      saferTransitions: transitions,
      tierIdx,
      srcIdx,
    };
  });

  // 7.10 Compute Dataset Stats
  const totalJobs = flagshipJobs.length + finalRomeJobs.length;
  const inseeDirectTotal = flagshipInseeDirect + romeInseeDirect;
  const iloDirectTotal = flagshipIloDirect + romeIloDirect;
  const stats = {
    romeVersion: '4.0 (v463, déc. 2026)',
    romeTotalCodes: romeCodes.length,
    flagshipCount: flagshipJobs.length,
    romeAdditionalCount: finalRomeJobs.length,
    totalJobs,
    totalOfficialAppellations: romeAppellations.length,
    indexedAppellations:
      flagshipJobs.reduce((acc, j) => acc + j.aliases.length, 0) + totalIndexedAppellations,
    inseeDirectMatchPct: Math.round((inseeDirectTotal / totalJobs) * 1000) / 10,
    iloDirectMatchPct: Math.round((iloDirectTotal / totalJobs) * 1000) / 10,
    iloOccupationsCount: iloByCode.size,
    iloTasksCount: iloTotalTasks,
    bmoYear: 2026,
    bmoTotalProjects,
  };

  // 7.11 Write src/data/official-calibration.ts
  const calFilePath = path.join(REPO_ROOT, 'src/data/official-calibration.ts');
  const calContent = `// AUTO-GENERATED by scripts/build-official-dataset.mjs — DO NOT EDIT MANUALLY.
// Sources: OIT/ILO Working Paper 140 (Gmyrek et al. 2025), INSEE PCS 2020 ↔ ISCO-08,
// INSEE Melodi Salaires 2025/2024, France Travail ROME 4.0 (v463) & BMO 2026.

import type { JobEntry, JobOfficialCalibration } from '../types/job';

export const OFFICIAL_CALIBRATION: Record<string, JobOfficialCalibration> = ${JSON.stringify(officialCalibration, null, 2)};

export function applyOfficialCalibration(job: JobEntry): JobEntry {
  const cal = OFFICIAL_CALIBRATION[job.id];
  if (!cal) return job;
  return {
    ...job,
    iscoCode: cal.iscoCode,
    iloScore2025: cal.iloScore2025,
    iloGradient: cal.iloGradient,
    aiImpactShortTerm: cal.aiImpactShortTerm,
    aiImpactLongTerm: cal.aiImpactLongTerm,
    impactType: cal.impactType,
    dataSourceLevel: cal.dataSourceLevel,
    ...(cal.officialCodeCount !== undefined ? { officialCodeCount: cal.officialCodeCount } : {}),
  };
}
`;
  fs.writeFileSync(calFilePath, calContent, 'utf8');

  // 7.12 Write lean, fast src/data/jobs-rome-official.ts using deduplicated lookup tables
  const DIPLOMA_LABELS = [
    'Sans diplôme requis / Formation terrain (ROME 4.0)',
    'CAP / BEP / Titre professionnel (Niveau 3)',
    'Bac pro / Brevet professionnel (Niveau 4)',
    'BTS / BUT / Bac+2 technique (Niveau 5)',
    'Bac+3 / Licence professionnelle (Niveau 6)',
    'Bac+5 / Master / Ingénieur (Niveau 7)',
    'Doctorat / Bac+7 et plus (Niveau 8)',
  ];

  const SECTOR_LIST = [
    'tech-numerique',
    'finance-assurance',
    'juridique-admin-rh',
    'marketing-com-media',
    'commerce-vente',
    'sante-medical',
    'btp-artisanat',
    'industrie-energie',
    'transport-logistique',
    'enseignement-recherche',
    'hotellerie-restauration',
    'agriculture-environnement',
    'services-personne',
  ];
  const TREND_LIST = ['forte-hausse', 'hausse', 'stable', 'baisse'];
  const IMPACT_LIST = ['remplacement', 'transformation', 'augmentation', 'protege'];
  const SOURCE_LEVEL_LIST = ['insee-oit-direct', 'rome-oit-direct', 'secteur-oit'];

  const sectorIdx = new Map(SECTOR_LIST.map((s, i) => [s, i]));
  const trendIdx = new Map(TREND_LIST.map((s, i) => [s, i]));
  const impactIdx = new Map(IMPACT_LIST.map((s, i) => [s, i]));
  const srcLvlIdx = new Map(SOURCE_LEVEL_LIST.map((s, i) => [s, i]));

  // Compact tuple format (21 fields -> decoded once into full JobEntry[])
  // [id, title, aliases, romeCode, pcsCategory, sectorI, eduBit, dipI, brut, net, minB, maxB, openings, trendI, st, lt, impI, summary, transitions, isco, iloScore, iloGrad, srcLvlI, appCount, gd, tierI, srcNoteI]
  const tuples = finalRomeJobs.map((j) => [
    j.id,
    j.title,
    j.aliases,
    j.romeCode,
    j.pcsCategory,
    sectorIdx.get(j.sector),
    j.educationLevel === 'bac-plus-3-et-plus' ? 1 : 0,
    j.diplomaIdx,
    j.salaryBrutAnnual,
    j.salaryNetAnnual,
    j.salaryRangeBrut[0],
    j.salaryRangeBrut[1],
    j.annualOpenings,
    trendIdx.get(j.employmentTrend),
    j.aiImpactShortTerm,
    j.aiImpactLongTerm,
    impactIdx.get(j.impactType),
    j.summary,
    j.saferTransitions,
    j.iscoCode,
    j.iloScore2025,
    j.iloGradient,
    srcLvlIdx.get(j.dataSourceLevel),
    j.officialCodeCount,
    j.gd,
    j.tierIdx,
    j.srcIdx,
  ]);

  const romeFilePath = path.join(REPO_ROOT, 'src/data/jobs-rome-official.ts');
  const romeContent = `// AUTO-GENERATED by scripts/build-official-dataset.mjs — DO NOT EDIT MANUALLY.
// Complete France Travail ROME 4.0 (v463, déc. 2026) expansion calibrated with
// INSEE Melodi Salaires 2025/2024, OIT/ILO Working Paper 140 (2025) & BMO 2026.

import type {
  EmploymentTrend,
  ImpactType,
  JobEntry,
  OfficialDatasetStats,
  SectorId,
} from '../types/job';

export const OFFICIAL_DATASET_STATS: OfficialDatasetStats = ${JSON.stringify(stats, null, 2)};

const SECTORS_TBL: SectorId[] = ${JSON.stringify(SECTOR_LIST)};
const TRENDS_TBL: EmploymentTrend[] = ${JSON.stringify(TREND_LIST)};
const IMPACTS_TBL: ImpactType[] = ${JSON.stringify(IMPACT_LIST)};
const SOURCE_LEVELS_TBL: Array<'insee-oit-direct' | 'rome-oit-direct' | 'secteur-oit'> = ${JSON.stringify(SOURCE_LEVEL_LIST)};
const DIPLOMAS_TBL: string[] = ${JSON.stringify(DIPLOMA_LABELS)};
const SOURCE_NOTES_TBL: string[] = ${JSON.stringify(SOURCE_NOTES)};
const TASKS_TBL: Record<string, string[][]> = ${JSON.stringify(TASKS_BY_GD_TIER)};
const STRENGTHS_TBL: Record<string, string[]> = ${JSON.stringify(STRENGTHS_BY_GD)};

type CompactRomeRow = [
  string, // 0 id
  string, // 1 title
  string[], // 2 aliases
  string, // 3 romeCode
  string, // 4 pcsCategory
  number, // 5 sectorIdx
  number, // 6 eduBit (1 = bac+3+)
  number, // 7 diplomaIdx
  number, // 8 salaryBrutAnnual
  number, // 9 salaryNetAnnual
  number, // 10 minBrut
  number, // 11 maxBrut
  number, // 12 annualOpenings
  number, // 13 trendIdx
  number, // 14 aiImpactShortTerm
  number, // 15 aiImpactLongTerm
  number, // 16 impactIdx
  string, // 17 summary
  string[], // 18 saferTransitions
  string, // 19 iscoCode
  number, // 20 iloScore2025
  string, // 21 iloGradient
  number, // 22 dataSourceLevelIdx
  number, // 23 officialCodeCount
  string, // 24 grandDomaine
  number, // 25 tierIdx
  number, // 26 sourceNoteIdx
];

const RAW_ROME_ROWS: CompactRomeRow[] = [
${tuples.map((t) => JSON.stringify(t)).join(',\n')}
];

export const ROME_OFFICIAL_JOBS: JobEntry[] = RAW_ROME_ROWS.map((r) => ({
  id: r[0],
  title: r[1],
  aliases: r[2],
  romeCode: r[3],
  pcsCategory: r[4],
  sector: SECTORS_TBL[r[5]],
  educationLevel: r[6] === 1 ? 'bac-plus-3-et-plus' : 'sans-bac-plus-3',
  diplomaLabel: DIPLOMAS_TBL[r[7]],
  salaryBrutAnnual: r[8],
  salaryNetAnnual: r[9],
  salaryRangeBrut: [r[10], r[11]],
  annualOpenings: r[12],
  employmentTrend: TRENDS_TBL[r[13]],
  aiImpactShortTerm: r[14],
  aiImpactLongTerm: r[15],
  impactType: IMPACTS_TBL[r[16]],
  summary: r[17],
  tasksAtRisk: TASKS_TBL[r[24]][r[25]],
  humanStrengths: STRENGTHS_TBL[r[24]],
  saferTransitions: r[18],
  sourceNote: SOURCE_NOTES_TBL[r[26]],
  iscoCode: r[19],
  iloScore2025: r[20],
  iloGradient: r[21],
  dataSourceLevel: SOURCE_LEVELS_TBL[r[22]],
  officialCodeCount: r[23],
}));
`;
  fs.writeFileSync(romeFilePath, romeContent, 'utf8');

  const calSize = fs.statSync(calFilePath).size;
  const calGz = zlib.gzipSync(fs.readFileSync(calFilePath)).length;
  const romeSize = fs.statSync(romeFilePath).size;
  const romeGz = zlib.gzipSync(fs.readFileSync(romeFilePath)).length;
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`[ETL] Wrote ${path.relative(REPO_ROOT, calFilePath)} (${(calSize / 1024).toFixed(1)} KB raw / ${(calGz / 1024).toFixed(1)} KB gzip)`);
  console.log(`[ETL] Wrote ${path.relative(REPO_ROOT, romeFilePath)} (${(romeSize / 1024).toFixed(1)} KB raw / ${(romeGz / 1024).toFixed(1)} KB gzip)`);
  console.log(`[ETL] Skipped ${skippedTitleOverlap} (title) + ${skippedAliasOverlap} (alias) + ${skippedTokenOverlap} (same-ROME token>=0.67) = ${skippedTitleOverlap + skippedAliasOverlap + skippedTokenOverlap} ROME codes already covered by flagship jobs.`);
  console.log(`[ETL] Stats:`, JSON.stringify(stats, null, 2));
  console.log(`[ETL] Build finished in ${elapsed}s. Running strict validation suite...`);

  // ============================================================================
  // 8. Strict Scientific & Integrity Validation Suite
  // ============================================================================
  validateGeneratedDataset();
}

function validateGeneratedDataset() {
  const valBundle = esbuild.buildSync({
    stdin: {
      contents: `
        import { JOBS_PART_1 } from './src/data/jobs-part1.ts';
        import { JOBS_PART_2 } from './src/data/jobs-part2.ts';
        import { JOBS_PART_3 } from './src/data/jobs-part3.ts';
        import { JOBS_PART_4 } from './src/data/jobs-part4.ts';
        import { applyOfficialCalibration } from './src/data/official-calibration.ts';
        import { ROME_OFFICIAL_JOBS, OFFICIAL_DATASET_STATS } from './src/data/jobs-rome-official.ts';
        import { getVoxelJobProfile } from './src/utils/voxelJobProfiles.ts';
        export const FLAGSHIP = [...JOBS_PART_1, ...JOBS_PART_2, ...JOBS_PART_3, ...JOBS_PART_4].map(applyOfficialCalibration);
        export const ROME = ROME_OFFICIAL_JOBS;
        export const ALL = [...FLAGSHIP, ...ROME];
        export const STATS = OFFICIAL_DATASET_STATS;
        export { getVoxelJobProfile };
      `,
      resolveDir: REPO_ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
  });
  const mod = { exports: {} };
  new Function('exports', 'module', valBundle.outputFiles[0].text)(mod.exports, mod);
  const { ALL, FLAGSHIP, ROME, getVoxelJobProfile } = mod.exports;

  const errors = [];
  const seenIds = new Set();
  const seenTitles = new Set();
  let dupIds = 0;
  let dupTitles = 0;
  let smicViolations = 0;
  let netBrutOutliers = 0;
  let rangeErrors = 0;
  let stGtLt = 0;
  let invalidRome = 0;
  let emptyFields = 0;
  const chefToqueFalsePositives = [];

  const CULINARY_ALLOW_RE =
    /(cuisinier|chef de cuisine|second de cuisine|chef de partie|commis de cuisine|patissier|boulanger|boucher|charcutier|pizzaiolo|crepier|traiteur|chocolatier|confiseur|glacier|rotisseur|plongeur|culinaire|restauration rapide|preparation culinaire|cuisine collective|cr[eê]p|p[aâ]tiss|boulanger|bouch|charcut|pizza|cuisine)/i;
  const NON_CULINARY_DENY_RE = /(cuisiniste|poseur|vendeur|installateur|concepteur|agenceur|commercial|equipement|materiel|meuble|electromenager)/i;

  for (const j of ALL) {
    if (seenIds.has(j.id)) dupIds++;
    seenIds.add(j.id);

    const nt = normalizeText(j.title);
    if (seenTitles.has(nt)) dupTitles++;
    seenTitles.add(nt);

    if (j.salaryBrutAnnual < SMIC_BRUT_ANNUAL || j.salaryNetAnnual < SMIC_NET_ANNUAL || j.salaryRangeBrut[0] < SMIC_BRUT_ANNUAL) {
      smicViolations++;
      if (errors.length < 15) errors.push(`SMIC violation: ${j.id} brut=${j.salaryBrutAnnual} net=${j.salaryNetAnnual} min=${j.salaryRangeBrut[0]}`);
    }

    const ratio = j.salaryNetAnnual / j.salaryBrutAnnual;
    if (ratio < 0.68 || ratio > 0.85) {
      netBrutOutliers++;
      if (errors.length < 15) errors.push(`Net/Brut outlier: ${j.id} ratio=${ratio.toFixed(3)}`);
    }

    if (
      j.salaryRangeBrut[0] > j.salaryBrutAnnual ||
      j.salaryRangeBrut[1] < j.salaryBrutAnnual ||
      j.salaryRangeBrut[0] >= j.salaryRangeBrut[1]
    ) {
      rangeErrors++;
      if (errors.length < 15) errors.push(`Range error: ${j.id} [${j.salaryRangeBrut}] vs ${j.salaryBrutAnnual}`);
    }

    if (j.aiImpactShortTerm > j.aiImpactLongTerm || j.aiImpactShortTerm < 0 || j.aiImpactLongTerm > 98) {
      stGtLt++;
      if (errors.length < 15) errors.push(`ST>LT error: ${j.id} ST=${j.aiImpactShortTerm} LT=${j.aiImpactLongTerm}`);
    }

    if (!/^[A-N]\d{4}$/.test(j.romeCode)) {
      invalidRome++;
      if (errors.length < 15) errors.push(`Invalid ROME: ${j.id} ${j.romeCode}`);
    }

    if (
      !j.title ||
      !j.summary ||
      !j.diplomaLabel ||
      !j.sourceNote ||
      !Array.isArray(j.aliases) ||
      !Array.isArray(j.tasksAtRisk) ||
      j.tasksAtRisk.length === 0 ||
      !Array.isArray(j.humanStrengths) ||
      j.humanStrengths.length === 0 ||
      !Array.isArray(j.saferTransitions) ||
      j.saferTransitions.length === 0
    ) {
      emptyFields++;
      if (errors.length < 15) errors.push(`Empty field/array: ${j.id}`);
    }

    // Check 3D Voxel profile chef-toque strictness
    const voxel = getVoxelJobProfile(j);
    if (voxel.headgear === 'chef-toque') {
      const isCulinaryRome = j.romeCode.startsWith('G16') || ['D1101', 'D1102', 'D1103', 'D1104'].includes(j.romeCode);
      const isCulinaryTitle = CULINARY_ALLOW_RE.test(j.title) && !NON_CULINARY_DENY_RE.test(j.title);
      if (!isCulinaryRome && !isCulinaryTitle) {
        chefToqueFalsePositives.push(`${j.id} (${j.romeCode}): ${j.title}`);
      }
      if (NON_CULINARY_DENY_RE.test(j.title)) {
        chefToqueFalsePositives.push(`${j.id} (${j.romeCode}): ${j.title}`);
      }
    }
  }

  console.log('\n=== VALIDATION REPORT ===');
  console.log(`Total jobs validated: ${ALL.length} (${FLAGSHIP.length} flagship + ${ROME.length} ROME 4.0)`);
  console.log(`- Duplicate IDs:             ${dupIds}`);
  console.log(`- Duplicate titles:          ${dupTitles}`);
  console.log(`- SMIC 2027 violations:      ${smicViolations}`);
  console.log(`- Net/Brut ratio outliers:   ${netBrutOutliers}`);
  console.log(`- Salary range errors:       ${rangeErrors}`);
  console.log(`- ST > LT violations:        ${stGtLt}`);
  console.log(`- Invalid ROME codes:        ${invalidRome}`);
  console.log(`- Empty arrays / fields:     ${emptyFields}`);
  console.log(`- chef-toque false positives:${chefToqueFalsePositives.length}`);
  if (chefToqueFalsePositives.length) {
    console.log('  False positives:', chefToqueFalsePositives.slice(0, 20));
  }
  if (errors.length) {
    console.log('Sample errors:', errors);
  }

  // Print sample scores for the 10 iconic jobs
  const iconicIds = [
    'operateur-de-saisie',
    'comptable',
    'developpeur-logiciel',
    'avocat',
    'magistrat-juge',
    'medecin-generaliste',
    'chirurgien',
    'infirmier',
    'electricien-batiment',
    'chauffeur-routier',
  ];
  const byId = new Map(ALL.map((j) => [j.id, j]));
  console.log('\n=== 10 ICONIC JOBS (CALIBRATED ILO 2025) ===');
  for (const id of iconicIds) {
    const j = byId.get(id);
    if (!j) continue;
    console.log(
      `${j.id.padEnd(22)} | ISCO ${j.iscoCode} | ILO=${j.iloScore2025?.toFixed(2)} (${j.iloGradient?.padEnd(19)}) | ST=${String(j.aiImpactShortTerm).padStart(2)}% LT=${String(j.aiImpactLongTerm).padStart(2)}% | ${j.impactType.padEnd(14)} | ${j.dataSourceLevel}`
    );
  }

  const totalFailures =
    dupIds +
    dupTitles +
    smicViolations +
    netBrutOutliers +
    rangeErrors +
    stGtLt +
    invalidRome +
    emptyFields +
    chefToqueFalsePositives.length;

  if (totalFailures > 0) {
    console.error(`\n[ETL] VALIDATION FAILED with ${totalFailures} violation(s)!`);
    process.exit(1);
  }
  console.log('\n[ETL] ALL VALIDATION CHECKS PASSED (0 violations)!');
}

main();
