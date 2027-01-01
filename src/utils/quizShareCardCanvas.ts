import { getSectorLabel } from '../data';
import type { QuizArchetypeTone, QuizResult } from './quizEngine';

const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
const FONT_BODY = '"Inter", system-ui, -apple-system, sans-serif';

const DARK_PALETTE = {
  bg: '#0B0D14',
  bgElevated: '#121624',
  cardBg: '#151A2B',
  cardBorder: 'rgba(255, 255, 255, 0.10)',
  gridLine: 'rgba(255, 255, 255, 0.042)',
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  inkMuted: '#94A3B8',
  royal: '#2563EB',
  royalGlow: 'rgba(37, 99, 235, 0.32)',
  emerald: '#22C55E',
  emeraldSoft: 'rgba(34, 197, 94, 0.14)',
  emeraldBorder: 'rgba(34, 197, 94, 0.36)',
} as const;

interface AccentStyle {
  primary: string;
  glow: string;
  pillBg: string;
  pillBorder: string;
  label: string;
}

function getToneAccent(score: number, tone: QuizArchetypeTone): AccentStyle {
  if (score >= 65 || tone === 'critical') {
    return {
      primary: '#F87171',
      glow: 'rgba(239, 68, 68, 0.38)',
      pillBg: 'rgba(239, 68, 68, 0.16)',
      pillBorder: 'rgba(248, 113, 113, 0.45)',
      label: 'Exposition élevée',
    };
  }
  if (score >= 45 || tone === 'warn') {
    return {
      primary: '#FBBF24',
      glow: 'rgba(245, 158, 11, 0.36)',
      pillBg: 'rgba(245, 158, 11, 0.16)',
      pillBorder: 'rgba(251, 191, 36, 0.45)',
      label: 'Zone de pivot',
    };
  }
  if (score >= 25 || tone === 'moderate') {
    return {
      primary: '#38BDF8',
      glow: 'rgba(56, 189, 248, 0.34)',
      pillBg: 'rgba(56, 189, 248, 0.15)',
      pillBorder: 'rgba(56, 189, 248, 0.42)',
      label: 'Hybride résilient',
    };
  }
  return {
    primary: '#34D399',
    glow: 'rgba(16, 185, 129, 0.36)',
    pillBg: 'rgba(16, 185, 129, 0.16)',
    pillBorder: 'rgba(52, 211, 153, 0.45)',
    label: 'Profil protégé',
  };
}

function formatEuroThin(value: number): string {
  const digits = String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${digits}\u202F€`;
}

function shortenDiplomaLabel(label: string): string {
  return label
    .replace(/\s*\/\s*Formation terrain/i, '')
    .replace(/\s*\/\s*Titre pro/i, '')
    .replace(/Sans diplôme requis/i, 'Sans diplôme')
    .trim();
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

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1).trimEnd();
  }
  return `${clipped}…`;
}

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

function drawObsidianGrid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const step = 64;
  ctx.save();
  ctx.strokeStyle = DARK_PALETTE.gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle intersection dots for editorial precision
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let x = step; x < width; x += step * 2) {
    for (let y = step; y < height; y += step * 2) {
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }
  ctx.restore();
}

function drawBrandMarkDark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 16);
  ctx.fillStyle = DARK_PALETTE.royal;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(size * 0.44)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DM', x + size / 2, y + size / 2 + 2);
  ctx.restore();
}

function drawQuizStoryCanvas(result: QuizResult, horizon: 'short' | 'long'): HTMLCanvasElement {
  const width = 1080;
  const height = 1920;
  const padX = 72;
  const innerW = width - padX * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible d’initialiser le contexte Canvas 2D.');
  }

  const isShort = horizon === 'short';
  const primaryScore = isShort ? result.personalScore2027 : result.personalScore2035;
  const secondaryScore = isShort ? result.personalScore2035 : result.personalScore2027;
  const accent = getToneAccent(primaryScore, result.tone);

  // 1. Dark Obsidian Background + ambient radial glows + editorial grid
  ctx.fillStyle = DARK_PALETTE.bg;
  ctx.fillRect(0, 0, width, height);

  const ringCenterX = width / 2;
  const ringCenterY = 560;

  const heroGlow = ctx.createRadialGradient(
    ringCenterX,
    ringCenterY,
    40,
    ringCenterX,
    ringCenterY,
    560
  );
  heroGlow.addColorStop(0, accent.glow);
  heroGlow.addColorStop(0.52, 'rgba(15, 23, 42, 0.22)');
  heroGlow.addColorStop(1, 'rgba(11, 13, 20, 0)');
  ctx.fillStyle = heroGlow;
  ctx.fillRect(0, 0, width, 1180);

  const bottomGlow = ctx.createRadialGradient(
    width * 0.82,
    height - 260,
    20,
    width * 0.82,
    height - 260,
    520
  );
  bottomGlow.addColorStop(0, DARK_PALETTE.royalGlow);
  bottomGlow.addColorStop(1, 'rgba(11, 13, 20, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 1100, width, 820);

  drawObsidianGrid(ctx, width, height);

  // 2. Top gradient accent bar
  const barGrad = ctx.createLinearGradient(0, 0, width, 0);
  barGrad.addColorStop(0, DARK_PALETTE.royal);
  barGrad.addColorStop(0.5, accent.primary);
  barGrad.addColorStop(1, DARK_PALETTE.emerald);
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, width, 12);

  // 3. Header : Brand mark + wordmark + horizon pill
  const headerY = 66;
  const logoSize = 62;
  drawBrandMarkDark(ctx, padX, headerY, logoSize);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = DARK_PALETTE.ink;
  ctx.font = `800 32px ${FONT_DISPLAY}`;
  ctx.fillText('DemainMonMétier', padX + logoSize + 18, headerY + logoSize / 2 + 1);

  const horizonPill = isShort ? 'HORIZON 2027' : 'HORIZON 2035';
  ctx.font = `700 20px ${FONT_BODY}`;
  const pillW = ctx.measureText(horizonPill).width + 38;
  const pillH = 46;
  const pillX = width - padX - pillW;
  const pillY = headerY + (logoSize - pillH) / 2;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = DARK_PALETTE.ink;
  ctx.fillText(horizonPill, pillX + pillW / 2, pillY + pillH / 2 + 1);

  // Eyebrow title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = DARK_PALETTE.inkMuted;
  ctx.font = `700 24px ${FONT_BODY}`;
  ctx.fillText('MON SCORE D’EXPOSITION À L’IA', width / 2, 232);

  // 4. Glowing Radial Gauge Ring
  const ringRadius = 216;
  const ringStroke = 26;
  const startAngle = -Math.PI / 2;
  const progress = Math.max(0.05, Math.min(1, primaryScore / 100));
  const endAngle = startAngle + Math.PI * 2 * progress;

  // Outer subtle halo ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(ringCenterX, ringCenterY, ringRadius + 24, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Track ring
  ctx.beginPath();
  ctx.arc(ringCenterX, ringCenterY, ringRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = ringStroke;
  ctx.stroke();

  // Active glowing arc
  ctx.beginPath();
  ctx.arc(ringCenterX, ringCenterY, ringRadius, startAngle, endAngle);
  ctx.strokeStyle = accent.primary;
  ctx.lineWidth = ringStroke;
  ctx.lineCap = 'round';
  ctx.shadowColor = accent.primary;
  ctx.shadowBlur = 32;
  ctx.stroke();
  ctx.restore();

  // Inner circle plate
  ctx.save();
  ctx.beginPath();
  ctx.arc(ringCenterX, ringCenterY, ringRadius - 30, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 22, 36, 0.72)';
  ctx.fill();
  ctx.restore();

  // Score number inside ring
  const scoreDigits = `${Math.round(primaryScore)}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = DARK_PALETTE.ink;
  ctx.font = `800 132px ${FONT_DISPLAY}`;
  const digitsW = ctx.measureText(scoreDigits).width;
  ctx.font = `700 62px ${FONT_DISPLAY}`;
  const pctW = ctx.measureText('\u202F%').width;
  const totalScoreW = digitsW + pctW;
  const scoreStartX = ringCenterX - totalScoreW / 2;

  ctx.textAlign = 'left';
  ctx.font = `800 132px ${FONT_DISPLAY}`;
  ctx.fillStyle = DARK_PALETTE.ink;
  ctx.fillText(scoreDigits, scoreStartX, ringCenterY - 12);

  ctx.font = `700 62px ${FONT_DISPLAY}`;
  ctx.fillStyle = accent.primary;
  ctx.fillText('\u202F%', scoreStartX + digitsW, ringCenterY + 6);

  // Horizon sublabel inside ring
  ctx.textAlign = 'center';
  ctx.fillStyle = DARK_PALETTE.inkSecondary;
  ctx.font = `600 24px ${FONT_BODY}`;
  ctx.fillText(
    isShort ? 'exposé en 2026–2028' : 'exposé en 2030–2035',
    ringCenterX,
    ringCenterY + 86
  );

  // Secondary horizon chip below ring
  const compareText = isShort
    ? `Projection 2030–2035 : ${secondaryScore}\u202F%`
    : `Court terme 2026–2028 : ${secondaryScore}\u202F%`;
  ctx.font = `600 22px ${FONT_BODY}`;
  const cmpW = ctx.measureText(compareText).width + 38;
  const cmpH = 44;
  const cmpX = ringCenterX - cmpW / 2;
  const cmpY = ringCenterY + ringRadius + 30;
  drawRoundedRect(ctx, cmpX, cmpY, cmpW, cmpH, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = DARK_PALETTE.inkSecondary;
  ctx.fillText(compareText, ringCenterX, cmpY + cmpH / 2 + 1);

  // 5. Archetype Pill + Tagline
  const archY = cmpY + cmpH + 34;
  const archLabel = result.archetype.toUpperCase();
  ctx.font = `800 30px ${FONT_DISPLAY}`;
  const archW = ctx.measureText(archLabel).width + 72;
  const archH = 66;
  const archX = ringCenterX - archW / 2;

  drawRoundedRect(ctx, archX, archY, archW, archH, 33);
  ctx.fillStyle = accent.pillBg;
  ctx.fill();
  ctx.strokeStyle = accent.pillBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent.primary;
  ctx.fillText(archLabel, ringCenterX, archY + archH / 2 + 1);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = DARK_PALETTE.inkSecondary;
  ctx.font = `500 27px ${FONT_BODY}`;
  const taglineLines = wrapText(ctx, result.tagline, innerW - 40, 2);
  taglineLines.forEach((line, idx) => {
    ctx.fillText(line, ringCenterX, archY + archH + 46 + idx * 38);
  });

  // 6. Top 3 Recommended Protected Jobs
  const listHeaderY = 1096;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = DARK_PALETTE.emerald;
  ctx.font = `800 22px ${FONT_DISPLAY}`;
  ctx.fillText('TOP 3 MÉTIERS PROTÉGÉS POUR MON PROFIL', padX, listHeaderY);

  // Thin divider next to header
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, listHeaderY + 18);
  ctx.lineTo(width - padX, listHeaderY + 18);
  ctx.stroke();

  const cardStartY = listHeaderY + 42;
  const cardH = 186;
  const cardGap = 24;

  result.recommendedJobs.slice(0, 3).forEach((rec, idx) => {
    const cy = cardStartY + idx * (cardH + cardGap);
    const { job } = rec;

    drawRoundedRect(ctx, padX, cy, innerW, cardH, 20);
    ctx.fillStyle = DARK_PALETTE.cardBg;
    ctx.fill();
    ctx.strokeStyle = DARK_PALETTE.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Left emerald accent bar
    ctx.save();
    drawRoundedRect(ctx, padX, cy, innerW, cardH, 20);
    ctx.clip();
    ctx.fillStyle = DARK_PALETTE.emerald;
    ctx.fillRect(padX, cy, 10, cardH);
    ctx.restore();

    // Rank circle
    const badgeX = padX + 34;
    const badgeY = cy + 32;
    const badgeSize = 48;
    drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 14);
    ctx.fillStyle = DARK_PALETTE.emeraldSoft;
    ctx.fill();
    ctx.strokeStyle = DARK_PALETTE.emeraldBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DARK_PALETTE.emerald;
    ctx.font = `800 24px ${FONT_DISPLAY}`;
    ctx.fillText(`#${idx + 1}`, badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 1);

    // Right-side stats block (Salary + % IA)
    const rightX = width - padX - 32;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = DARK_PALETTE.ink;
    ctx.font = `800 34px ${FONT_DISPLAY}`;
    const salaryText = `${formatEuroThin(job.salaryBrutAnnual)} / an`;
    ctx.fillText(salaryText, rightX, cy + 62);
    const salaryW = ctx.measureText(salaryText).width;

    // % IA pill below salary
    const aiPillText = `IA 2035 : ${job.aiImpactLongTerm}\u202F%`;
    ctx.font = `700 22px ${FONT_BODY}`;
    const aiPillW = ctx.measureText(aiPillText).width + 28;
    const aiPillH = 40;
    const aiPillX = rightX - aiPillW;
    const aiPillY = cy + 84;
    drawRoundedRect(ctx, aiPillX, aiPillY, aiPillW, aiPillH, 20);
    ctx.fillStyle = DARK_PALETTE.emeraldSoft;
    ctx.fill();
    ctx.strokeStyle = DARK_PALETTE.emeraldBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4ADE80';
    ctx.fillText(aiPillText, aiPillX + aiPillW / 2, aiPillY + aiPillH / 2 + 1);

    // Title & meta on left
    const textX = badgeX + badgeSize + 22;
    const maxTitleW = rightX - Math.max(salaryW, aiPillW) - textX - 24;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = DARK_PALETTE.ink;
    const isLongRecTitle = job.title.length > 48;
    const recTitleSize = isLongRecTitle ? 25 : 31;
    const recTitleLineH = isLongRecTitle ? 31 : 38;
    ctx.font = `800 ${recTitleSize}px ${FONT_DISPLAY}`;
    const titleLines = wrapText(ctx, job.title, Math.max(240, maxTitleW), 2);
    titleLines.forEach((line, lIdx) => {
      ctx.fillText(line, textX, cy + 58 + lIdx * recTitleLineH);
    });

    const metaY = cy + (titleLines.length > 1 ? 132 : 106);
    ctx.fillStyle = DARK_PALETTE.inkMuted;
    ctx.font = `500 22px ${FONT_BODY}`;
    const maxMetaW = rec.salaryDeltaAnnual > 0
      ? Math.max(220, Math.min(maxTitleW, rightX - textX - 270))
      : Math.max(240, maxTitleW);
    const shortDiploma = shortenDiplomaLabel(job.diplomaLabel);
    const metaStr = truncateToWidth(
      ctx,
      `${getSectorLabel(job.sector)} · ${shortDiploma}`,
      maxMetaW
    );
    ctx.fillText(metaStr, textX, metaY);

    if (rec.salaryDeltaAnnual > 0) {
      const deltaStr = `+${formatEuroThin(rec.salaryDeltaAnnual)} vs votre tranche`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#4ADE80';
      ctx.font = `700 20px ${FONT_BODY}`;
      ctx.fillText(deltaStr, rightX, cy + 160);
    }
  });

  // 7. Footer bar
  const footerH = 118;
  const footerY = height - footerH;
  ctx.fillStyle = '#111522';
  ctx.fillRect(0, footerY, width, footerH);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(width, footerY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK_PALETTE.ink;
  ctx.font = `700 30px ${FONT_DISPLAY}`;
  ctx.fillText('demainmonmetier.vercel.app · Quiz 30s', width / 2, footerY + footerH / 2 + 1);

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
      // Fallback safely to system fonts
    }
  }
}

export async function renderQuizShareCardBlob(
  result: QuizResult,
  horizon: 'short' | 'long'
): Promise<Blob> {
  await ensureFontsReady();
  const canvas = drawQuizStoryCanvas(result, horizon);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Échec de la génération de la carte Quiz PNG.'));
        }
      },
      'image/png',
      1
    );
  });
}
