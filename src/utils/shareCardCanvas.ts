import { getSectorLabel } from '../data';
import type { JobEntry } from '../types/job';

export type ShareCardFormat = 'story' | 'square';
export type ShareCardHorizon = 'short' | 'long';

export interface ShareCardOptions {
  format: ShareCardFormat;
  horizon: ShareCardHorizon;
}

const PALETTE = {
  bg: '#FBF7EF',
  surface: '#FFFFFF',
  stone: '#F2ECE0',
  border: '#D8D1C4',
  ink: '#18181B',
  inkMuted: '#52525B',
  inkSubtle: '#71717A',
  royal: '#1D4ED8',
  royalSoft: '#DBEAFE',
  red: '#DC2626',
  redSoft: '#FEE2E2',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#15803D',
  emeraldSoft: '#DCFCE7',
} as const;

const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
const FONT_BODY = '"Inter", system-ui, -apple-system, sans-serif';

function getRiskMeta(pct: number): { color: string; softBg: string; label: string } {
  if (pct >= 55) {
    return {
      color: PALETTE.red,
      softBg: PALETTE.redSoft,
      label: 'Exposition élevée',
    };
  }
  if (pct >= 30) {
    return {
      color: PALETTE.amber,
      softBg: PALETTE.amberSoft,
      label: 'Exposition modérée',
    };
  }
  return {
    color: PALETTE.emerald,
    softBg: PALETTE.emeraldSoft,
    label: 'Exposition faible',
  };
}

/**
 * Formate un montant entier en euros avec espaces fines insécables (\u202F).
 */
function formatEuroThin(value: number): string {
  const digits = String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${digits}\u202F€`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Grille isométrique très subtile sur fond crème.
 */
function drawIsometricGrid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const step = 64;
  const slope = Math.tan(Math.PI / 6); // 30°

  ctx.save();
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.042)';
  ctx.lineWidth = 1;

  // Lignes descendantes (+30°)
  const offsetRange = height + Math.ceil(width * slope) + step * 2;
  ctx.beginPath();
  for (let y = -Math.ceil(width * slope) - step; y < offsetRange; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + width * slope);
  }
  // Lignes montantes (-30°)
  for (let y = -step; y < offsetRange; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y - width * slope);
  }
  // Lignes verticales très discrètes
  for (let x = step; x < width; x += step * 1.732) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Logo vectoriel Concept A (« Le Cube & le Passage vers Demain »)
 * Fidèle à BrandLogo.tsx : hexagone #18181B, rabat + panneau intérieur #1D4ED8,
 * découpe et silhouette humaine en espace négatif (#FBF7EF via destination-out).
 */
function drawConceptALogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  const scale = size / 64;
  const off = document.createElement('canvas');
  off.width = Math.ceil(size * 2);
  off.height = Math.ceil(size * 2);
  const octx = off.getContext('2d');
  if (!octx) return;

  octx.scale(scale * 2, scale * 2);

  // 1. Hexagone principal (#18181B)
  octx.fillStyle = PALETTE.ink;
  octx.beginPath();
  octx.moveTo(32, 3);
  octx.lineTo(57, 17.5);
  octx.lineTo(57, 46.5);
  octx.lineTo(32, 61);
  octx.lineTo(7, 46.5);
  octx.lineTo(7, 17.5);
  octx.closePath();
  octx.fill();

  // 2. Rabat supérieur (#1D4ED8)
  octx.fillStyle = PALETTE.royal;
  octx.beginPath();
  octx.moveTo(32, 3);
  octx.lineTo(44, 10);
  octx.lineTo(20.6, 23.6);
  octx.lineTo(7, 15.8);
  octx.lineTo(7, 17.5);
  octx.lineTo(20.6, 25.4);
  octx.lineTo(44, 11.8);
  octx.lineTo(44, 9.8);
  octx.closePath();
  octx.fill();

  // 3. Panneau intérieur (#1D4ED8)
  octx.beginPath();
  octx.moveTo(20.6, 25.4);
  octx.lineTo(44, 11.8);
  octx.lineTo(44, 41.2);
  octx.lineTo(20.6, 54.8);
  octx.closePath();
  octx.fill();

  // 4. Découpe en espace négatif (arêtes + tête + silhouette)
  octx.globalCompositeOperation = 'destination-out';
  octx.strokeStyle = '#000';
  octx.lineWidth = 2.2;
  octx.lineCap = 'butt';

  octx.beginPath();
  octx.moveTo(7, 17.5);
  octx.lineTo(20.6, 25.4);
  octx.moveTo(20.6, 25.4);
  octx.lineTo(20.6, 55);
  octx.moveTo(20.6, 25.4);
  octx.lineTo(44, 11.8);
  octx.moveTo(44, 11.8);
  octx.lineTo(44, 41.2);
  octx.stroke();

  // Tête
  octx.fillStyle = '#000';
  octx.beginPath();
  octx.arc(32.2, 24.6, 4, 0, Math.PI * 2);
  octx.fill();

  // Silhouette en mouvement
  octx.beginPath();
  octx.moveTo(27.6, 30.8);
  octx.bezierCurveTo(29.4, 29.5, 32.8, 29.5, 34.4, 30.8);
  octx.lineTo(38.6, 34.8);
  octx.lineTo(42.6, 36.8);
  octx.lineTo(41.2, 40.2);
  octx.lineTo(35.8, 37.8);
  octx.lineTo(33.6, 35.6);
  octx.lineTo(33.6, 41.6);
  octx.lineTo(39.8, 49.6);
  octx.lineTo(42.4, 58.6);
  octx.lineTo(37.6, 59.8);
  octx.lineTo(35.2, 51.6);
  octx.lineTo(31.2, 46.2);
  octx.lineTo(28.4, 51.4);
  octx.lineTo(24.8, 59.4);
  octx.lineTo(20.2, 57.6);
  octx.lineTo(24.2, 49.2);
  octx.lineTo(28.2, 42);
  octx.lineTo(28.2, 35.8);
  octx.lineTo(24.6, 38.6);
  octx.lineTo(23, 44.6);
  octx.lineTo(19.4, 43.8);
  octx.lineTo(21.4, 36.2);
  octx.closePath();
  octx.fill();

  ctx.drawImage(off, x, y, size, size);
}

/**
 * Découpe un texte en lignes avec ellipse si maxLines est dépassé.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remaining = [current, ...words.slice(i + 1)].join(' ');
        lines.push(truncateToWidth(ctx, remaining, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateToWidth(ctx, current, maxWidth));
  return lines;
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1).trimEnd();
  }
  return `${clipped}…`;
}

function drawComparisonBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  pct: number,
  label: string,
  isSelected: boolean,
  isStory: boolean
): void {
  const risk = getRiskMeta(pct);
  const labelFontSize = isStory ? 26 : 21;
  const pctFontSize = isStory ? 28 : 22;

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = isSelected ? PALETTE.ink : PALETTE.inkSubtle;
  ctx.font = `${isSelected ? 700 : 500} ${labelFontSize}px ${FONT_BODY}`;
  ctx.fillText(label, x, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = isSelected ? risk.color : PALETTE.inkMuted;
  ctx.font = `${isSelected ? 800 : 600} ${pctFontSize}px ${FONT_DISPLAY}`;
  ctx.fillText(`${Math.round(pct)}\u202F%`, x + width, y);

  const trackY = y + (isStory ? 16 : 12);
  drawRoundedRect(ctx, x, trackY, width, height, height / 2);
  ctx.fillStyle = PALETTE.stone;
  ctx.fill();

  const fillW = Math.max(height, Math.min(width, (width * Math.max(0, Math.min(100, pct))) / 100));
  drawRoundedRect(ctx, x, trackY, fillW, height, height / 2);
  ctx.fillStyle = isSelected ? risk.color : '#A1A1AA';
  ctx.fill();
}

function drawShareCardToCanvas(job: JobEntry, options: ShareCardOptions): HTMLCanvasElement {
  const isStory = options.format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible d’initialiser le contexte Canvas 2D.');
  }

  const padX = isStory ? 72 : 56;
  const innerW = width - padX * 2;
  const accentH = isStory ? 16 : 14;
  const footerH = isStory ? 124 : 88;

  const isShort = options.horizon === 'short';
  const primaryPct = isShort ? job.aiImpactShortTerm : job.aiImpactLongTerm;
  const risk = getRiskMeta(primaryPct);
  const sectorLabel = getSectorLabel(job.sector);

  // 1. Fond crème + grille isométrique subtile
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, width, height);
  drawIsometricGrid(ctx, width, height);

  // 2. Barre d'accent bleu roi en haut
  ctx.fillStyle = PALETTE.royal;
  ctx.fillRect(0, 0, width, accentH);

  // 3. En-tête : Logo Concept A + wordmark + badge horizon
  const headerY = isStory ? 72 : 44;
  const logoSize = isStory ? 68 : 52;
  drawConceptALogo(ctx, padX, headerY, logoSize);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `800 ${isStory ? 34 : 27}px ${FONT_DISPLAY}`;
  ctx.fillText('DemainMonMétier', padX + logoSize + 18, headerY + logoSize / 2 + 1);

  // Pill de format / année en haut à droite
  const pillText = isShort ? 'HORIZON 2027' : 'HORIZON 2035';
  ctx.font = `700 ${isStory ? 22 : 18}px ${FONT_BODY}`;
  const pillW = ctx.measureText(pillText).width + (isStory ? 40 : 32);
  const pillH = isStory ? 48 : 38;
  const pillX = width - padX - pillW;
  const pillY = headerY + (logoSize - pillH) / 2;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = PALETTE.royalSoft;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.royal;
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 1);

  // Filet séparateur fin sous l'en-tête
  const headerLineY = headerY + logoSize + (isStory ? 34 : 20);
  ctx.strokeStyle = PALETTE.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, headerLineY);
  ctx.lineTo(width - padX, headerLineY);
  ctx.stroke();

  // 4. Secteur + Titre métier + Code ROME
  let cursorY = headerLineY + (isStory ? 54 : 28);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.royal;
  ctx.font = `700 ${isStory ? 22 : 17}px ${FONT_BODY}`;
  ctx.fillText(sectorLabel.toUpperCase(), padX, cursorY);

  cursorY += isStory ? 24 : 12;
  const isLongTitle = job.title.length > 55;
  let titleSize = isLongTitle ? (isStory ? 50 : 34) : isStory ? 74 : 50;
  const maxTitleLines = isLongTitle ? 3 : 2;
  ctx.font = `800 ${titleSize}px ${FONT_DISPLAY}`;
  let titleLines = wrapText(ctx, job.title, innerW, maxTitleLines);
  if (!isLongTitle && titleLines.length > 1 && job.title.length > 26) {
    titleSize = isStory ? 62 : 42;
    ctx.font = `800 ${titleSize}px ${FONT_DISPLAY}`;
    titleLines = wrapText(ctx, job.title, innerW, 2);
  }
  const hasTwoLineTitle = titleLines.length > 1;
  const hasThreeLineTitle = titleLines.length > 2;
  const titleLineH = Math.round(titleSize * 1.12);
  ctx.fillStyle = PALETTE.ink;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, padX, cursorY + titleSize + idx * titleLineH);
  });
  cursorY +=
    titleLines.length * titleLineH +
    (isStory ? (hasThreeLineTitle ? 20 : 28) : hasTwoLineTitle ? 12 : 16);

  // Badge Code ROME + Diplôme
  const romeLabel = `CODE ROME : ${job.romeCode}`;
  ctx.font = `700 ${isStory ? 22 : 17}px ${FONT_BODY}`;
  const romeW = ctx.measureText(romeLabel).width + (isStory ? 34 : 26);
  const romeH = isStory ? 44 : 34;
  drawRoundedRect(ctx, padX, cursorY, romeW, romeH, 8);
  ctx.fillStyle = PALETTE.ink;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.bg;
  ctx.fillText(romeLabel, padX + romeW / 2, cursorY + romeH / 2 + 1);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.inkMuted;
  ctx.font = `500 ${isStory ? 24 : 18}px ${FONT_BODY}`;
  const diplomaText = truncateToWidth(ctx, job.diplomaLabel, innerW - romeW - 22);
  ctx.fillText(diplomaText, padX + romeW + 20, cursorY + romeH / 2 + 1);

  cursorY += romeH + (isStory ? (hasThreeLineTitle ? 32 : 46) : hasTwoLineTitle ? 18 : 26);

  // 5. Carte centrale : Pourcentage principal + comparaison 2027 vs 2035
  const heroCardH = isStory ? (hasThreeLineTitle ? 496 : 530) : hasThreeLineTitle ? 236 : hasTwoLineTitle ? 256 : 284;
  drawRoundedRect(ctx, padX, cursorY, innerW, heroCardH, 18);
  ctx.fillStyle = PALETTE.surface;
  ctx.fill();
  ctx.strokeStyle = PALETTE.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Petite barre colorée de risque sur le bord supérieur de la carte
  ctx.save();
  drawRoundedRect(ctx, padX, cursorY, innerW, heroCardH, 18);
  ctx.clip();
  ctx.fillStyle = risk.color;
  ctx.fillRect(padX, cursorY, innerW, isStory ? 10 : 8);
  ctx.restore();

  if (isStory) {
    // Story : layout vertical généreux et ultra-lisible
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.font = `600 26px ${FONT_BODY}`;
    ctx.fillText(
      `Part de tâches exposées à l’IA (${isShort ? '2027' : '2035'})`,
      padX + 48,
      cursorY + 66
    );

    // Gros pourcentage
    const pctStr = `${Math.round(primaryPct)}`;
    ctx.fillStyle = risk.color;
    ctx.font = `800 184px ${FONT_DISPLAY}`;
    ctx.fillText(pctStr, padX + 44, cursorY + 238);
    const pctWidth = ctx.measureText(pctStr).width;
    ctx.font = `700 84px ${FONT_DISPLAY}`;
    ctx.fillText('\u202F%', padX + 44 + pctWidth, cursorY + 206);

    // Badge risque à droite du %
    ctx.font = `700 24px ${FONT_BODY}`;
    const riskPillW = ctx.measureText(risk.label).width + 44;
    const riskPillH = 54;
    const riskPillX = width - padX - 48 - riskPillW;
    const riskPillY = cursorY + 136;
    drawRoundedRect(ctx, riskPillX, riskPillY, riskPillW, riskPillH, 27);
    ctx.fillStyle = risk.softBg;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = risk.color;
    ctx.fillText(risk.label, riskPillX + riskPillW / 2, riskPillY + riskPillH / 2 + 1);

    // Séparateur interne
    const sepY = cursorY + 286;
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + 48, sepY);
    ctx.lineTo(width - padX - 48, sepY);
    ctx.stroke();

    // Comparaison 2027 vs 2035
    drawComparisonBar(
      ctx,
      padX + 48,
      sepY + 52,
      innerW - 96,
      20,
      job.aiImpactShortTerm,
      '2027 · Court terme',
      isShort,
      true
    );
    drawComparisonBar(
      ctx,
      padX + 48,
      sepY + 150,
      innerW - 96,
      20,
      job.aiImpactLongTerm,
      '2035 · Long terme',
      !isShort,
      true
    );
  } else {
    // Carré : 2 colonnes (gros % à gauche, barres 2027 vs 2035 à droite)
    const leftW = Math.round(innerW * 0.44);
    const leftX = padX + 36;
    const compactSq = hasTwoLineTitle;

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.font = `600 20px ${FONT_BODY}`;
    ctx.fillText(`Impact IA (${isShort ? '2027' : '2035'})`, leftX, cursorY + (compactSq ? 46 : 54));

    const pctStr = `${Math.round(primaryPct)}`;
    ctx.fillStyle = risk.color;
    ctx.font = `800 ${compactSq ? 112 : 124}px ${FONT_DISPLAY}`;
    ctx.fillText(pctStr, leftX - 4, cursorY + (compactSq ? 158 : 178));
    const pctWidth = ctx.measureText(pctStr).width;
    ctx.font = `700 ${compactSq ? 52 : 58}px ${FONT_DISPLAY}`;
    ctx.fillText('\u202F%', leftX - 4 + pctWidth, cursorY + (compactSq ? 138 : 156));

    ctx.font = `700 18px ${FONT_BODY}`;
    const riskPillW = ctx.measureText(risk.label).width + 32;
    const riskPillH = 38;
    drawRoundedRect(ctx, leftX, cursorY + (compactSq ? 186 : 206), riskPillW, riskPillH, 19);
    ctx.fillStyle = risk.softBg;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = risk.color;
    ctx.fillText(risk.label, leftX + riskPillW / 2, cursorY + (compactSq ? 186 : 206) + riskPillH / 2 + 1);

    // Séparateur vertical
    const divX = padX + leftW;
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(divX, cursorY + 30);
    ctx.lineTo(divX, cursorY + heroCardH - 30);
    ctx.stroke();

    const rightX = divX + 36;
    const rightW = padX + innerW - 36 - rightX;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSubtle;
    ctx.font = `700 16px ${FONT_BODY}`;
    ctx.fillText('COMPARAISON 2027 VS 2035', rightX, cursorY + (compactSq ? 46 : 54));

    drawComparisonBar(
      ctx,
      rightX,
      cursorY + (compactSq ? 96 : 106),
      rightW,
      16,
      job.aiImpactShortTerm,
      '2027 · Court terme',
      isShort,
      false
    );
    drawComparisonBar(
      ctx,
      rightX,
      cursorY + (compactSq ? 178 : 194),
      rightW,
      16,
      job.aiImpactLongTerm,
      '2035 · Long terme',
      !isShort,
      false
    );
  }

  cursorY += heroCardH + (isStory ? 34 : hasTwoLineTitle ? 16 : 22);

  // 6. Bloc Salaires (Brut / Net)
  const salaryGap = 20;
  const salaryW = (innerW - salaryGap) / 2;
  const salaryH = isStory ? 168 : hasTwoLineTitle ? 102 : 112;

  const salaryItems = [
    {
      label: 'SALAIRE BRUT ANNUEL MOYEN',
      value: formatEuroThin(job.salaryBrutAnnual),
      sub: `${formatEuroThin(job.salaryBrutAnnual / 12)} / mois`,
    },
    {
      label: 'SALAIRE NET ANNUEL MOYEN',
      value: formatEuroThin(job.salaryNetAnnual),
      sub: `${formatEuroThin(job.salaryNetAnnual / 12)} / mois`,
    },
  ];

  salaryItems.forEach((item, idx) => {
    const sx = padX + idx * (salaryW + salaryGap);
    drawRoundedRect(ctx, sx, cursorY, salaryW, salaryH, 14);
    ctx.fillStyle = PALETTE.stone;
    ctx.fill();
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.inkSubtle;
    ctx.font = `700 ${isStory ? 18 : 14}px ${FONT_BODY}`;
    ctx.fillText(item.label, sx + (isStory ? 30 : 24), cursorY + (isStory ? 44 : hasTwoLineTitle ? 26 : 30));

    ctx.fillStyle = PALETTE.ink;
    ctx.font = `800 ${isStory ? 48 : 34}px ${FONT_DISPLAY}`;
    ctx.fillText(item.value, sx + (isStory ? 30 : 24), cursorY + (isStory ? 104 : hasTwoLineTitle ? 64 : 72));

    ctx.fillStyle = PALETTE.inkMuted;
    ctx.font = `500 ${isStory ? 22 : 16}px ${FONT_BODY}`;
    ctx.fillText(item.sub, sx + (isStory ? 30 : 24), cursorY + (isStory ? 140 : hasTwoLineTitle ? 88 : 96));
  });

  cursorY += salaryH + (isStory ? 42 : hasTwoLineTitle ? 16 : 24);

  // 7. 2 points clés courts : Ce que l'IA fait déjà / Ce qui reste humain
  const riskText = job.tasksAtRisk[0] ?? 'Automatisation partielle des tâches répétitives et structurées.';
  const humanText = job.humanStrengths[0] ?? 'Jugement contextuel, responsabilité et relation humaine directe.';

  const insightGap = isStory ? 24 : 20;
  const insightItems = [
    {
      heading: 'Ce que l’IA fait déjà',
      body: riskText,
      accent: PALETTE.red,
    },
    {
      heading: 'Ce qui reste humain',
      body: humanText,
      accent: PALETTE.emerald,
    },
  ];

  if (isStory) {
    let storyCursor = cursorY;
    const bodyLineH = 36;
    insightItems.forEach((item, idx) => {
      ctx.font = `500 28px ${FONT_BODY}`;
      const lines = wrapText(ctx, item.body, innerW - 76, 3);
      const cardH = Math.max(138, 100 + lines.length * bodyLineH + 22);
      const iy = storyCursor;
      drawRoundedRect(ctx, padX, iy, innerW, cardH, 14);
      ctx.fillStyle = PALETTE.surface;
      ctx.fill();
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = item.accent;
      drawRoundedRect(ctx, padX, iy, 10, cardH, 5);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = item.accent;
      ctx.font = `800 24px ${FONT_DISPLAY}`;
      ctx.fillText(item.heading, padX + 38, iy + 48);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = `500 28px ${FONT_BODY}`;
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, padX + 38, iy + 92 + lIdx * bodyLineH);
      });
      storyCursor += cardH + (idx < insightItems.length - 1 ? 20 : 0);
    });
    cursorY = storyCursor;
  } else {
    const cardW = (innerW - insightGap) / 2;
    const cardH = hasTwoLineTitle ? 152 : 166;
    insightItems.forEach((item, idx) => {
      const ix = padX + idx * (cardW + insightGap);
      drawRoundedRect(ctx, ix, cursorY, cardW, cardH, 14);
      ctx.fillStyle = PALETTE.surface;
      ctx.fill();
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = item.accent;
      drawRoundedRect(ctx, ix, cursorY, 8, cardH, 4);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = item.accent;
      ctx.font = `800 19px ${FONT_DISPLAY}`;
      ctx.fillText(item.heading, ix + 28, cursorY + (hasTwoLineTitle ? 36 : 42));

      ctx.fillStyle = PALETTE.ink;
      ctx.font = `500 20px ${FONT_BODY}`;
      const lines = wrapText(ctx, item.body, cardW - 50, 3);
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, ix + 28, cursorY + (hasTwoLineTitle ? 70 : 78) + lIdx * 26);
      });
    });
    cursorY += cardH;
  }

  // Note de sources discrète juste au-dessus du bandeau
  const noteY = height - footerH - (isStory ? 34 : 20);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.inkSubtle;
  ctx.font = `500 ${isStory ? 20 : 14}px ${FONT_BODY}`;
  ctx.fillText(
    'Sources : France Travail, Dares, Insee, OCDE, OIT · Estimation indicative',
    width / 2,
    noteY
  );

  // 8. Bandeau bleu roi en bas
  const footerY = height - footerH;
  ctx.fillStyle = PALETTE.royal;
  ctx.fillRect(0, footerY, width, footerH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isStory ? 34 : 26}px ${FONT_DISPLAY}`;
  ctx.fillText('Teste ton métier  →  demainmonmetier.vercel.app', width / 2, footerY + footerH / 2 + 1);

  return canvas;
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts) {
    try {
      const loadTasks: Array<Promise<unknown>> = [document.fonts.ready];
      if (typeof document.fonts.load === 'function') {
        loadTasks.push(
          document.fonts.load('800 64px "Plus Jakarta Sans"'),
          document.fonts.load('700 28px "Inter"')
        );
      }
      await Promise.race([
        Promise.allSettled(loadTasks),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Fall back silently to system fonts if Font Loading API fails
    }
  }
}

export async function renderShareCardBlob(
  job: JobEntry,
  options: ShareCardOptions
): Promise<Blob> {
  await ensureFontsReady();
  const canvas = drawShareCardToCanvas(job, options);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Échec de la génération du fichier PNG.'));
        }
      },
      'image/png',
      1
    );
  });
}
