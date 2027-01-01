import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const SITE_URL = 'https://demainmonmetier.vercel.app';
const LASTMOD = new Date().toISOString().slice(0, 10);
const NBSP = '\u00a0';

const frNumber = new Intl.NumberFormat('fr-FR');

function formatNumber(value) {
  return frNumber.format(value).replace(/\u202f/g, NBSP);
}

function formatEuro(value) {
  return `${formatNumber(value)}${NBSP}€`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeJsonLd(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function truncateAtWord(text, maxLen) {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,;:.\-–—\s]+$/, '')}…`;
}

function formatImpactType(impactType) {
  switch (impactType) {
    case 'remplacement':
      return 'Risque élevé de remplacement de tâches';
    case 'transformation':
      return 'Transformation forte du métier';
    case 'augmentation':
      return 'Augmentation par l’IA';
    case 'protege':
      return 'Métier fortement protégé';
    default:
      return impactType;
  }
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildJobsLookup(jobs) {
  const exactMap = new Map();
  const aliasMap = new Map();
  const entries = [];

  for (const job of jobs) {
    const normTitle = normalizeText(job.title);
    const normId = normalizeText(job.id);
    if (normTitle && !exactMap.has(normTitle)) exactMap.set(normTitle, job);
    if (normId && !exactMap.has(normId)) exactMap.set(normId, job);
    const aliases = Array.isArray(job.aliases) ? job.aliases : [];
    for (const alias of aliases) {
      const normAlias = normalizeText(alias);
      if (normAlias && !aliasMap.has(normAlias)) aliasMap.set(normAlias, job);
    }
    entries.push({ job, normTitle });
  }

  return { exactMap, aliasMap, entries };
}

function getValidSaferTransitions(job, lookup) {
  if (!Array.isArray(job.saferTransitions) || job.saferTransitions.length === 0) {
    return [];
  }

  const seen = new Set([job.id]);
  const valid = [];

  for (const label of job.saferTransitions) {
    const targetNorm = normalizeText(label);
    if (!targetNorm) continue;

    let match = lookup.exactMap.get(targetNorm);
    if (!match || match.id === job.id) {
      match = lookup.aliasMap.get(targetNorm);
    }
    if (!match || match.id === job.id) {
      match = lookup.entries.find(
        (entry) =>
          !seen.has(entry.job.id) &&
          entry.normTitle &&
          (entry.normTitle.includes(targetNorm) || targetNorm.includes(entry.normTitle))
      )?.job;
    }

    if (match && !seen.has(match.id) && match.aiImpactShortTerm < job.aiImpactShortTerm) {
      seen.add(match.id);
      valid.push(match.title);
    }
  }

  return valid;
}

function formatListSentence(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} et ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

async function loadJobsData() {
  const result = await build({
    entryPoints: [path.join(ROOT_DIR, 'src/data/index.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    logLevel: 'silent',
  });

  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const mod = await import(dataUrl);

  if (!Array.isArray(mod.JOBS) || mod.JOBS.length === 0) {
    throw new Error('Aucun métier chargé depuis src/data/index.ts');
  }

  return {
    jobs: mod.JOBS,
    getSectorLabel: typeof mod.getSectorLabel === 'function' ? mod.getSectorLabel : (s) => s,
  };
}

function buildJsonLd(job, canonicalUrl) {
  const brut = formatEuro(job.salaryBrutAnnual);
  const net = formatEuro(job.salaryNetAnnual);
  const rangeMin = formatEuro(job.salaryRangeBrut[0]);
  const rangeMax = formatEuro(job.salaryRangeBrut[1]);
  const openings = formatNumber(job.annualOpenings);

  const tasksRiskText = formatListSentence(job.tasksAtRisk);
  const strengthsText = formatListSentence(job.humanStrengths);

  const identifiers = [
    {
      '@type': 'PropertyValue',
      propertyID: 'ROME 4.0',
      value: job.romeCode,
    },
  ];
  if (job.iscoCode) {
    identifiers.push({
      '@type': 'PropertyValue',
      propertyID: 'ISCO-08',
      value: job.iscoCode,
    });
  }
  if (typeof job.iloScore2025 === 'number') {
    identifiers.push({
      '@type': 'PropertyValue',
      propertyID: 'OIT/ILO WP140 (2025)',
      value: Number(job.iloScore2025.toFixed(2)),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Occupation',
        name: job.title,
        description: job.summary,
        url: canonicalUrl,
        occupationalCategory: `ROME ${job.romeCode}`,
        identifier: identifiers,
        occupationLocation: {
          '@type': 'Country',
          name: 'France',
        },
        estimatedSalary: {
          '@type': 'MonetaryAmountDistribution',
          name: 'base',
          currency: 'EUR',
          median: job.salaryBrutAnnual,
          percentile10: job.salaryRangeBrut[0],
          percentile90: job.salaryRangeBrut[1],
          duration: 'P1Y',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Quel est l’impact de l’IA sur le métier de ${job.title} en 2027 et en 2035 ?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `En France, ${job.aiImpactShortTerm}${NBSP}% des tâches du métier de ${job.title} sont exposées à l’IA sur la période 2026–2028, et ${job.aiImpactLongTerm}${NBSP}% à l’horizon 2035 (${formatImpactType(job.impactType).toLowerCase()}). ${job.summary}`,
            },
          },
          {
            '@type': 'Question',
            name: `Quel est le salaire moyen pour le métier de ${job.title} en France ?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Le salaire moyen officiel pour le métier de ${job.title} en France est de ${brut} brut/an (environ ${net} net/an), avec une fourchette indicative comprise entre ${rangeMin} et ${rangeMax} brut/an. On compte environ ${openings} recrutements par an.`,
            },
          },
          {
            '@type': 'Question',
            name: `Quelles tâches sont exposées à l’IA et quels sont les atouts humains pour ${job.title} ?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Les tâches les plus exposées à l’automatisation sont : ${tasksRiskText}. Les principaux atouts humains qui protègent le métier sont : ${strengthsText}.`,
            },
          },
        ],
      },
    ],
  };
}

function buildNoscriptHtml(job, sectorLabel, validTransitions) {
  const brut = formatEuro(job.salaryBrutAnnual);
  const net = formatEuro(job.salaryNetAnnual);
  const rangeMin = formatEuro(job.salaryRangeBrut[0]);
  const rangeMax = formatEuro(job.salaryRangeBrut[1]);
  const openings = formatNumber(job.annualOpenings);

  const tasksHtml = job.tasksAtRisk.map((task) => `<li>${escapeHtml(task)}</li>`).join('\n            ');
  const strengthsHtml = job.humanStrengths.map((strength) => `<li>${escapeHtml(strength)}</li>`).join('\n            ');
  const transitionsHtml = Array.isArray(validTransitions) && validTransitions.length > 0
    ? `\n        <section>\n          <h2>Pistes de transition</h2>\n          <ul>\n            ${validTransitions.map((t) => `<li>${escapeHtml(t)}</li>`).join('\n            ')}\n          </ul>\n        </section>`
    : '';

  return `<noscript>
      <main>
        <h1>${escapeHtml(job.title)} — Impact de l’IA en France (2027–2035)</h1>
        <p>${escapeHtml(job.summary)}</p>
        <section>
          <h2>Chiffres clés</h2>
          <ul>
            <li>Secteur${NBSP}: ${escapeHtml(sectorLabel)}</li>
            <li>Code ROME${NBSP}: ${escapeHtml(job.romeCode)}</li>
            ${job.iscoCode ? `<li>Code ISCO-08${NBSP}: ${escapeHtml(job.iscoCode)}</li>\n            ` : ''}${typeof job.iloScore2025 === 'number' ? `<li>Indice OIT/ILO 2025${NBSP}: ${job.iloScore2025.toFixed(2)}${job.iloGradient ? ` (${escapeHtml(job.iloGradient)})` : ''}</li>\n            ` : ''}<li>Exposition à l’IA (2026–2028)${NBSP}: ${job.aiImpactShortTerm}${NBSP}%</li>
            <li>Exposition à l’IA (2035)${NBSP}: ${job.aiImpactLongTerm}${NBSP}%</li>
            <li>Profil d’impact${NBSP}: ${escapeHtml(formatImpactType(job.impactType))}</li>
            <li>Salaire moyen officiel${NBSP}: ${escapeHtml(brut)} brut/an (${escapeHtml(net)} net/an)</li>
            <li>Fourchette salariale${NBSP}: de ${escapeHtml(rangeMin)} à ${escapeHtml(rangeMax)} brut/an</li>
            <li>Recrutements estimés${NBSP}: ${escapeHtml(openings)} par an</li>
          </ul>
        </section>
        <section>
          <h2>Tâches les plus exposées à l’IA</h2>
          <ul>
            ${tasksHtml}
          </ul>
        </section>
        <section>
          <h2>Atouts humains clés</h2>
          <ul>
            ${strengthsHtml}
          </ul>
        </section>${transitionsHtml}
        <p><a href="/">Retour à l’accueil DemainMonMétier</a></p>
      </main>
    </noscript>`;
}

function renderJobHtml(template, job, sectorLabel, validTransitions) {
  const canonicalUrl = `${SITE_URL}/metier/${job.id}`;
  const brut = formatEuro(job.salaryBrutAnnual);
  const net = formatEuro(job.salaryNetAnnual);
  const openings = formatNumber(job.annualOpenings);

  const shortTitle = job.title.split(' / ')[0].trim();
  const titleSuffix = `${NBSP}: ${job.aiImpactShortTerm}${NBSP}% IA | DemainMonMétier`;
  const maxJobTitleLen = Math.max(12, 65 - titleSuffix.length);
  const title = `${truncateAtWord(shortTitle, maxJobTitleLen)}${titleSuffix}`;

  const rawDescription = `${shortTitle} (${job.aiImpactShortTerm}${NBSP}% IA en 2027, ${job.aiImpactLongTerm}${NBSP}% en 2035). Salaire${NBSP}: ${brut} brut/an (${net} net/an), ${openings} recrutements/an en France.`;
  const description = truncateAtWord(rawDescription, 155);

  const escapedTitle = escapeHtml(title);
  const escapedDescription = escapeHtml(description);
  const escapedCanonical = escapeHtml(canonicalUrl);

  const jsonLdScript = `    <script type="application/ld+json">${safeJsonLd(buildJsonLd(job, canonicalUrl))}</script>`;
  const noscriptBlock = buildNoscriptHtml(job, sectorLabel, validTransitions);

  let html = template;

  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    () => `<link rel="canonical" href="${escapedCanonical}" />`
  );
  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    () => `<title>${escapedTitle}</title>`
  );
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="description" content="${escapedDescription}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:title" content="${escapedTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:description" content="${escapedDescription}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:url" content="${escapedCanonical}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:title" content="${escapedTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:description" content="${escapedDescription}" />`
  );
  html = html.replace(
    /<\/head>/i,
    () => `${jsonLdScript}\n  </head>`
  );
  html = html.replace(
    /<div\s+id="root">\s*<\/div>/i,
    () => `<div id="root">\n    ${noscriptBlock}\n  </div>`
  );

  return html;
}

function buildSitemapXml(jobs) {
  const entries = [
    `  <url>\n    <loc>${SITE_URL}/</loc>\n    <lastmod>${LASTMOD}</lastmod>\n  </url>`,
    ...jobs.map(
      (job) =>
        `  <url>\n    <loc>${escapeHtml(`${SITE_URL}/metier/${job.id}`)}</loc>\n    <lastmod>${LASTMOD}</lastmod>\n  </url>`
    ),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

async function main() {
  const startMs = Date.now();
  const [{ jobs, getSectorLabel }, template] = await Promise.all([
    loadJobsData(),
    readFile(path.join(DIST_DIR, 'index.html'), 'utf8'),
  ]);

  const lookup = buildJobsLookup(jobs);
  const seenIds = new Set();
  for (const job of jobs) {
    if (!job.id || seenIds.has(job.id)) {
      throw new Error(`Identifiant de métier invalide ou dupliqué : ${job.id}`);
    }
    seenIds.add(job.id);

    const outDir = path.join(DIST_DIR, 'metier', job.id);
    await mkdir(outDir, { recursive: true });
    const validTransitions = getValidSaferTransitions(job, lookup);
    const html = renderJobHtml(template, job, getSectorLabel(job.sector), validTransitions);
    await writeFile(path.join(outDir, 'index.html'), html, 'utf8');
  }

  const sitemapXml = buildSitemapXml(jobs);
  await Promise.all([
    mkdir(PUBLIC_DIR, { recursive: true }).then(() =>
      writeFile(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf8')
    ),
    writeFile(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8'),
  ]);

  const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);
  console.log(`[prerender-seo] ${jobs.length} pages métier générées dans dist/metier/*/index.html en ${elapsedSec}s`);
  console.log(`[prerender-seo] sitemap.xml mis à jour (${jobs.length + 1} URLs, lastmod ${LASTMOD})`);
}

main().catch((err) => {
  console.error('[prerender-seo] Erreur :', err);
  process.exit(1);
});
