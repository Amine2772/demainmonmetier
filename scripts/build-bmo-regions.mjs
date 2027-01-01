#!/usr/bin/env node
/**
 * Build compact regional BMO 2026 dataset for DemainMonMétier.
 *
 * Official read-only inputs (OUTSIDE repo, never committed):
 *  - Base-open-data-BMO-2026.xlsx (sheet 2, 53,786 rows)
 *  - dares_nomenclature_fap2021.csv (FAP-2021 labels)
 *
 * Output:
 *  - src/data/bmo-regions-2026.ts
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

const BMO_XLSX_PATH = path.join(DATA_DIR, 'france/bmo/Base-open-data-BMO-2026.xlsx');
const FAP_CSV_PATH = path.join(DATA_DIR, 'france/dares-fap/dares_nomenclature_fap2021.csv');
const OUT_TS_PATH = path.join(REPO_ROOT, 'src/data/bmo-regions-2026.ts');

const METRO_REGION_CODES = ['11', '24', '27', '28', '32', '44', '52', '53', '75', '76', '84', '93', '94'];
const DROM_CODES = new Set(['01', '02', '03', '04', '06']);
const REGION_ORDER = [...METRO_REGION_CODES, 'DROM'];

const FRANCE_REGIONS = [
  { code: '11', name: 'Île-de-France', shortName: 'IDF' },
  { code: '24', name: 'Centre-Val de Loire', shortName: 'Centre' },
  { code: '27', name: 'Bourgogne-Franche-Comté', shortName: 'BFC' },
  { code: '28', name: 'Normandie', shortName: 'Normandie' },
  { code: '32', name: 'Hauts-de-France', shortName: 'HDF' },
  { code: '44', name: 'Grand Est', shortName: 'Grand Est' },
  { code: '52', name: 'Pays de la Loire', shortName: 'PDL' },
  { code: '53', name: 'Bretagne', shortName: 'Bretagne' },
  { code: '75', name: 'Nouvelle-Aquitaine', shortName: 'N.-Aquitaine' },
  { code: '76', name: 'Occitanie', shortName: 'Occitanie' },
  { code: '84', name: 'Auvergne-Rhône-Alpes', shortName: 'ARA' },
  { code: '93', name: "Provence-Alpes-Côte d'Azur", shortName: 'PACA' },
  { code: '94', name: 'Corse', shortName: 'Corse' },
  { code: 'DROM', name: 'Outre-mer (DROM)', shortName: 'Outre-mer' },
];

// ============================================================================
// 1. Zero-dependency CSV & XLSX readers (reused from build-official-dataset.mjs)
// ============================================================================

function parseCsvSemicolon(filePath) {
  const lines = fs
    .readFileSync(filePath, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(Boolean);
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

function readXlsxSheet(filePath, sheetIndex = 2) {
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
// 2. French normalization, stemming & TF-IDF matcher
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
  'agent', 'agente', 'employe', 'employes', 'ouvrier', 'ouvriers', 'ouvriere',
  'technicien', 'techniciens', 'technicienne', 'cadre', 'cadres', 'ingenieur', 'ingenieurs',
  'operateur', 'operateurs', 'operatrice', 'conducteur', 'conducteurs', 'conductrice',
  'directeur', 'directeurs', 'directrice', 'animateur', 'animateurs', 'animatrice',
  'conseiller', 'conseillers', 'conseillere', 'controleur', 'controleurs', 'controleuse',
  'monteur', 'monteurs', 'monteuse', 'gestionnaire', 'gestionnaires', 'coordinateur',
  'coordinatrice', 'coordonnateur', 'superviseur', 'superviseuse', 'encadrement',
  'exploitation', 'production', 'fabrication', 'realisation', 'installation', 'maintenance',
  'entretien', 'preparation', 'conduite', 'gestion', 'support', 'etude', 'etudes',
]);

const ROME_DP_TO_BMO_PREF = {
  A11: 'A', A12: 'A', A13: 'A', A14: 'A', A15: 'A',
  B11: 'U', B12: 'B', B13: 'B', B14: 'E', B15: 'E', B16: 'E', B17: 'E', B18: 'F',
  C11: 'Q', C12: 'Q', C13: 'Q', C14: 'Q', C15: 'R',
  D11: 'R', D12: 'R', D13: 'R', D14: 'R', D15: 'R',
  E11: 'U', E12: 'U', E13: 'E', E14: 'U',
  F11: 'B', F12: 'B', F13: 'B', F14: 'B', F15: 'B', F16: 'B', F17: 'B',
  G11: 'S', G12: 'S', G13: 'S', G14: 'S', G15: 'S', G16: 'S', G17: 'S', G18: 'S',
  H11: 'H', H12: 'H', H13: 'H', H14: 'H', H15: 'H',
  H21: 'E', H22: 'F', H23: 'E', H24: 'F', H25: 'H', H26: 'C', H27: 'E', H28: 'E', H29: 'D',
  H31: 'E', H32: 'E', H33: 'E', H34: 'D',
  I11: 'G', I12: 'G', I13: 'G', I14: 'G', I15: 'B', I16: 'G',
  J11: 'V', J12: 'V', J13: 'V', J14: 'V', J15: 'V',
  K11: 'T', K12: 'V', K13: 'T', K14: 'P', K15: 'P', K16: 'U', K17: 'T', K18: 'P', K19: 'P',
  K21: 'W', K22: 'T', K23: 'T', K24: 'W', K25: 'T', K26: 'T',
  L11: 'U', L12: 'U', L13: 'U', L14: 'W', L15: 'U',
  M11: 'R', M12: 'L', M13: 'L', M14: 'L', M15: 'L', M16: 'L', M17: 'L', M18: 'M',
  N11: 'J', N12: 'J', N13: 'J', N21: 'J', N22: 'J', N31: 'J', N32: 'J',
  N41: 'J', N42: 'J', N43: 'J', N44: 'J',
};

const SECTOR_FALLBACK_BMO_PREF = {
  'tech-numerique': 'M',
  'finance-assurance': 'Q',
  'juridique-admin-rh': 'L',
  'marketing-com-media': 'U',
  'commerce-vente': 'R',
  'sante-medical': 'V',
  'btp-artisanat': 'B',
  'industrie-energie': 'H',
  'transport-logistique': 'J',
  'enseignement-recherche': 'W',
  'hotellerie-restauration': 'S',
  'agriculture-environnement': 'A',
  'services-personne': 'T',
};

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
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
  if (sim > 0.12) {
    let roleOverlap = 0;
    for (const t of qAllTokens) {
      if (doc.allTokens.has(t) && !doc.tokens.has(t)) roleOverlap++;
    }
    sim += Math.min(0.08, roleOverlap * 0.025);
  }
  return sim;
}

// ============================================================================
// 3. Load all jobs from src/data/index.ts via esbuild
// ============================================================================

async function loadAllJobs() {
  const result = await esbuild.build({
    entryPoints: [path.join(REPO_ROOT, 'src/data/index.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'silent',
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports.JOBS;
}

// ============================================================================
// 4. Main ETL
// ============================================================================

async function main() {
  console.log('[BMO-REG] Loading DARES FAP-2021 nomenclature...');
  const fapRows = parseCsvSemicolon(FAP_CSV_PATH);
  const fapBy228 = new Map();
  for (const r of fapRows) {
    const c228 = (r['Code FAP 228'] || '').trim();
    const l341 = (r['Intitulé FAP 341'] || '').trim();
    const l228 = (r['Intitulé FAP 228'] || '').trim();
    if (!c228) continue;
    if (!fapBy228.has(c228)) fapBy228.set(c228, new Set([l228]));
    if (l341) fapBy228.get(c228).add(l341);
  }

  console.log('[BMO-REG] Reading BMO 2026 XLSX sheet 2...');
  const sheet = readXlsxSheet(BMO_XLSX_PATH, 2);
  const hdr = sheet[0];
  const iCode = hdr.indexOf('Code métier BMO');
  const iName = hdr.indexOf('Nom métier BMO');
  const iReg = hdr.indexOf('REG');
  const iMet = hdr.indexOf('met');
  const iXmet = hdr.indexOf('xmet');

  if (iCode < 0 || iName < 0 || iReg < 0 || iMet < 0 || iXmet < 0) {
    throw new Error(`Missing expected columns in BMO 2026 sheet 2: ${JSON.stringify(hdr)}`);
  }

  // code -> { code, name, fapText, totalMet, totalXmet, byReg: Map<regKey, { met, xmet }> }
  const bmoAgg = new Map();
  let totalRows = 0;

  for (let i = 1; i < sheet.length; i++) {
    const r = sheet[i];
    const code = String(r[iCode] || '').trim();
    if (!code) continue;
    totalRows++;

    const rawReg = String(r[iReg] || '').trim().padStart(2, '0');
    const regKey = DROM_CODES.has(rawReg)
      ? 'DROM'
      : METRO_REGION_CODES.includes(rawReg)
        ? rawReg
        : null;
    if (!regKey) continue;

    const met = Number(r[iMet]) || 0;
    const xmet = Number(r[iXmet]) || 0;

    let entry = bmoAgg.get(code);
    if (!entry) {
      const fapExtra = fapBy228.has(code) ? [...fapBy228.get(code)].join(' ') : '';
      const name = String(r[iName] || '').trim();
      entry = {
        code,
        name,
        fapText: `${name} ${fapExtra}`,
        totalMet: 0,
        totalXmet: 0,
        byReg: new Map(),
      };
      for (const rk of REGION_ORDER) entry.byReg.set(rk, { met: 0, xmet: 0 });
      bmoAgg.set(code, entry);
    }
    entry.totalMet += met;
    entry.totalXmet += xmet;
    const bucket = entry.byReg.get(regKey);
    bucket.met += met;
    bucket.xmet += xmet;
  }

  console.log(`[BMO-REG] Aggregated ${totalRows.toLocaleString('en-US')} rows -> ${bmoAgg.size} BMO métiers.`);

  // Build TF-IDF index over BMO métiers
  const bmoIdx = buildIdfIndex(
    [...bmoAgg.values()].map((b) => ({
      key: b.code,
      text: b.fapText,
      meta: b,
    }))
  );

  // Fallback BMO code per prefix (highest volume BMO code with that prefix)
  const fallbackByPrefix = new Map();
  for (const b of bmoAgg.values()) {
    const pref = b.code[0];
    const prev = fallbackByPrefix.get(pref);
    if (!prev || b.totalMet > prev.totalMet) fallbackByPrefix.set(pref, b);
  }
  const globalFallback = [...bmoAgg.values()].sort((a, b) => b.totalMet - a.totalMet)[0];

  // Curated exact overrides only where needed (TF-IDF already maps avocat, infirmier, electricien-batiment accurately)
  const EXACT_BMO_OVERRIDES = new Map([]);

  console.log('[BMO-REG] Loading all jobs from src/data/index.ts...');
  const jobs = await loadAllJobs();
  console.log(`[BMO-REG] Loaded ${jobs.length} jobs.`);

  const jobToBmo = {};
  const usedBmoCodes = new Set();
  let missing = 0;

  for (const job of jobs) {
    const override = EXACT_BMO_OVERRIDES.get(job.id);
    if (override) {
      jobToBmo[job.id] = override;
      usedBmoCodes.add(override);
      continue;
    }

    const dpCode = String(job.romeCode || '').slice(0, 3).toUpperCase();
    const bmoPref = ROME_DP_TO_BMO_PREF[dpCode] || SECTOR_FALLBACK_BMO_PREF[job.sector] || '';

    const queryText = [job.title, ...(job.aliases || []).slice(0, 3)].join(' ');
    const qToks = new Set(tokenize(queryText, false));
    const qAll = new Set(tokenize(queryText, true));

    let best = null;
    let bestScore = 0;
    for (const d of bmoIdx.docs) {
      let sim = scoreQueryAgainstDoc(qToks, qAll, d, bmoIdx.idf);
      const sameFap = bmoPref && d.key.startsWith(bmoPref);
      if (sameFap) sim = sim * 1.18 + 0.04;
      if (sim > bestScore) {
        bestScore = sim;
        best = d.meta;
      }
    }

    if (!best || bestScore < 0.05) {
      best = fallbackByPrefix.get(bmoPref) || globalFallback;
    }

    if (!best) {
      missing++;
      continue;
    }
    jobToBmo[job.id] = best.code;
    usedBmoCodes.add(best.code);
  }

  console.log(`[BMO-REG] Mapped ${Object.keys(jobToBmo).length}/${jobs.length} jobs (missing=${missing}, unique BMO used=${usedBmoCodes.size}).`);
  if (missing > 0) {
    throw new Error(`Incomplete BMO mapping: ${missing} jobs missing!`);
  }

  // Build compact profiles dictionary (only used BMO codes)
  const sortedCodes = [...usedBmoCodes].sort();
  const profiles = {};
  for (const code of sortedCodes) {
    const b = bmoAgg.get(code);
    const totalProjects = Math.round(b.totalMet);
    const nationalDiffPct = b.totalMet > 0 ? Math.round((b.totalXmet / b.totalMet) * 100) : 0;
    const regions = REGION_ORDER.map((rk) => {
      const bucket = b.byReg.get(rk);
      const p = Math.round(bucket.met);
      const d = bucket.met > 0 ? Math.round((bucket.xmet / bucket.met) * 100) : 0;
      return [p, d];
    });
    profiles[code] = {
      n: b.name,
      t: totalProjects,
      d: nationalDiffPct,
      r: regions,
    };
  }

  // Emit compact TypeScript module
  const profileLines = sortedCodes.map((code) => {
    const p = profiles[code];
    return `${JSON.stringify(code)}:{n:${JSON.stringify(p.n)},t:${p.t},d:${p.d},r:${JSON.stringify(p.r)}},`;
  });

  // Pack jobId -> bmoCode compactly (valid JS string map)
  const jobIdsSorted = Object.keys(jobToBmo).sort();
  const jobLines = [];
  for (let i = 0; i < jobIdsSorted.length; i += 8) {
    const chunk = jobIdsSorted
      .slice(i, i + 8)
      .map((id) => `${JSON.stringify(id)}:${JSON.stringify(jobToBmo[id])}`)
      .join(',');
    jobLines.push(`${chunk},`);
  }

  const tsContent = `// Auto-generated by scripts/build-bmo-regions.mjs — DO NOT EDIT MANUALLY.
// Source: France Travail · Enquête BMO 2026 (53 786 lignes) + DARES Nomenclature FAP-2021.

import type { JobEntry } from '../types/job';

export interface FranceRegionMeta {
  code: string;
  name: string;
  shortName: string;
}

export interface BmoRegionProfile {
  /** Libellé officiel du métier BMO 2026 */
  n: string;
  /** Projets de recrutement France entière (met) */
  t: number;
  /** Taux national de projets jugés difficiles en % (xmet/met) */
  d: number;
  /** Par région (même ordre que FRANCE_REGIONS) : [projets, diffPct] */
  r: ReadonlyArray<readonly [number, number]>;
}

export interface RegionalBmoDatum {
  code: string;
  name: string;
  shortName: string;
  projects: number;
  sharePct: number;
  diffPct: number;
}

export interface JobRegionalBmo {
  bmoCode: string;
  bmoName: string;
  totalProjects: number;
  nationalDiffPct: number;
  regions: RegionalBmoDatum[];
}

export const FRANCE_REGIONS: ReadonlyArray<FranceRegionMeta> = ${JSON.stringify(FRANCE_REGIONS, null, 2)};

export const BMO_REGIONS_2026 = {
  year: 2026,
  profiles: {
${profileLines.join('\n')}
  } as Record<string, BmoRegionProfile>,
  jobToBmo: {
${jobLines.join('\n')}
  } as Record<string, string>,
};

const FALLBACK_BMO_CODE = ${JSON.stringify(globalFallback.code)};

export function getRegionalBmoForJob(job: Pick<JobEntry, 'id'>): JobRegionalBmo {
  const bmoCode = BMO_REGIONS_2026.jobToBmo[job.id] ?? FALLBACK_BMO_CODE;
  const profile = BMO_REGIONS_2026.profiles[bmoCode] ?? BMO_REGIONS_2026.profiles[FALLBACK_BMO_CODE];
  const total = profile.t;

  const regions: RegionalBmoDatum[] = FRANCE_REGIONS.map((meta, idx) => {
    const [projects, diffPct] = profile.r[idx] ?? [0, 0];
    const sharePct = total > 0 ? Math.round((projects / total) * 1000) / 10 : 0;
    return {
      code: meta.code,
      name: meta.name,
      shortName: meta.shortName,
      projects,
      sharePct,
      diffPct,
    };
  });

  return {
    bmoCode,
    bmoName: profile.n,
    totalProjects: total,
    nationalDiffPct: profile.d,
    regions,
  };
}
`;

  fs.writeFileSync(OUT_TS_PATH, tsContent, 'utf8');
  const rawBuf = Buffer.from(tsContent, 'utf8');
  const gzBuf = zlib.gzipSync(rawBuf);
  console.log(`[BMO-REG] Wrote ${path.relative(REPO_ROOT, OUT_TS_PATH)}`);
  console.log(`[BMO-REG] Size: ${(rawBuf.length / 1024).toFixed(1)} KB raw | ${(gzBuf.length / 1024).toFixed(1)} KB gzip`);

  // Sample verification for key jobs
  for (const sampleId of ['avocat', 'infirmier', 'electricien-batiment']) {
    const code = jobToBmo[sampleId];
    if (!code) {
      console.warn(`[BMO-REG] Sample job "${sampleId}" NOT FOUND in dataset!`);
      continue;
    }
    const p = profiles[code];
    const top = REGION_ORDER
      .map((rk, i) => ({
        reg: FRANCE_REGIONS[i].shortName,
        projects: p.r[i][0],
        diff: p.r[i][1],
      }))
      .sort((a, b) => b.projects - a.projects)
      .slice(0, 5);
    console.log(
      `[BMO-REG] Sample "${sampleId}" -> ${code} ("${p.n}") | ${p.t.toLocaleString('fr-FR')} projets | diff nat ${p.d}% | Top 5: ${top.map((t) => `${t.reg} ${t.projects} (${t.diff}%)`).join(', ')}`
    );
  }
}

main().catch((err) => {
  console.error('[BMO-REG] ERROR:', err);
  process.exit(1);
});
