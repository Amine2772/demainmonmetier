import {
  formatRoundMetricValue,
  getModeLabel,
  getRoundMetricValue,
  type GameMode,
  type GameRank,
  type GameRound,
} from './higherLowerEngine';

const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
const FONT_BODY = '"Inter", system-ui, -apple-system, sans-serif';

const PALETTE = {
  bg: '#0B0D14',
  bgElevated: '#121624',
  cardBg: '#161B2E',
  cardBorder: 'rgba(255, 255, 255, 0.11)',
  gridLine: 'rgba(255, 255, 255, 0.04)',
  cream: '#FAF6EE',
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  inkMuted: '#94A3B8',
  royal: '#2563EB',
  royalSoft: 'rgba(37, 99, 235, 0.22)',
  royalBorder: 'rgba(96, 165, 250, 0.45)',
  emerald: '#22C55E',
  emeraldSoft: 'rgba(34, 197, 94, 0.16)',
  emeraldBorder: 'rgba(74, 222, 128, 0.45)',
  amber: '#FBBF24',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  amberBorder: 'rgba(251, 191, 36, 0.45)',
  purple: '#A78BFA',
  purpleSoft: 'rgba(139, 92, 246, 0.18)',
  purpleBorder: 'rgba(167, 139, 250, 0.45)',
  rose: '#FB7185',
  roseSoft: 'rgba(244, 63, 94, 0.16)',
  roseBorder: 'rgba(251, 113, 133, 0.42)',
} as const;

export interface GameShareCardPayload {
  mode: GameMode;
  score: number;
  totalRounds: number;
  bestStreak: number;
  rank: GameRank;
  craziestDuel: GameRound | null;
}

function getRankPalette(tone: GameRank['tone']) {
  switch (tone) {
    case 'legend':
      return { color: PALETTE.purple, bg: PALETTE.purpleSoft, border: PALETTE.purpleBorder };
    case 'strong':
      return { color: '#60A5FA', bg: PALETTE.royalSoft, border: PALETTE.royalBorder };
    case 'solid':
      return { color: '#4ADE80', bg: PALETTE.emeraldSoft, border: PALETTE.emeraldBorder };
    case 'learning':
      return { color: PALETTE.amber, bg: PALETTE.amberSoft, border: PALETTE.amberBorder };
    case 'rookie':
      return { color: PALETTE.rose, bg: PALETTE.roseSoft, border: PALETTE.roseBorder };
  }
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
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateToWidth(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateToWidth(ctx, current, maxWidth));
  return lines;
}

function drawGameStoryCanvas(payload: GameShareCardPayload): HTMLCanvasElement {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte Canvas 2D indisponible.');
  }

  const rankColors = getRankPalette(payload.rank.tone);

  // 1. Background + radial glows + subtle editorial grid
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, width, height);

  const glowTop = ctx.createRadialGradient(width * 0.5, 220, 40, width * 0.5, 220, 680);
  glowTop.addColorStop(0, 'rgba(37, 99, 235, 0.34)');
  glowTop.addColorStop(1, 'rgba(11, 13, 20, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, width, 960);

  const glowMid = ctx.createRadialGradient(width * 0.5, 920, 30, width * 0.5, 920, 560);
  glowMid.addColorStop(0, rankColors.bg);
  glowMid.addColorStop(1, 'rgba(11, 13, 20, 0)');
  ctx.fillStyle = glowMid;
  ctx.fillRect(0, 400, width, 1000);

  ctx.strokeStyle = PALETTE.gridLine;
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 2. Top brand bar
  const padX = 76;
  ctx.textBaseline = 'middle';

  // Royal blue square emblem
  drawRoundedRect(ctx, padX, 86, 56, 56, 16);
  ctx.fillStyle = PALETTE.royal;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 28px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('↕', padX + 28, 115);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `800 32px ${FONT_DISPLAY}`;
  ctx.fillText('DemainMonMétier', padX + 74, 114);

  // Mode pill on top right
  const modeText = `MODE ${getModeLabel(payload.mode).toUpperCase()}`;
  ctx.font = `700 22px ${FONT_BODY}`;
  const modePillW = ctx.measureText(modeText).width + 44;
  drawRoundedRect(ctx, width - padX - modePillW, 88, modePillW, 52, 26);
  ctx.fillStyle = PALETTE.royalSoft;
  ctx.fill();
  ctx.strokeStyle = PALETTE.royalBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#93C5FD';
  ctx.textAlign = 'center';
  ctx.fillText(modeText, width - padX - modePillW / 2, 115);

  // 3. Headline
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.inkMuted;
  ctx.font = `700 26px ${FONT_BODY}`;
  ctx.fillText('LE JEU IA & SALAIRES FRANCE', width / 2, 240);

  ctx.fillStyle = PALETTE.cream;
  ctx.font = `800 76px ${FONT_DISPLAY}`;
  ctx.fillText('Plus ou Moins ?', width / 2, 326);

  // 4. Score Hero Card
  const heroX = padX;
  const heroY = 420;
  const heroW = width - padX * 2;
  const heroH = 510;

  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 36);
  ctx.fillStyle = PALETTE.cardBg;
  ctx.fill();
  ctx.strokeStyle = PALETTE.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rank badge
  const rankBadgeText = `${payload.rank.emoji}  ${payload.rank.label.toUpperCase()}`;
  ctx.font = `800 26px ${FONT_DISPLAY}`;
  const rankBadgeW = Math.min(heroW - 80, ctx.measureText(rankBadgeText).width + 64);
  const rankBadgeH = 64;
  const rankBadgeX = width / 2 - rankBadgeW / 2;
  const rankBadgeY = heroY + 46;

  drawRoundedRect(ctx, rankBadgeX, rankBadgeY, rankBadgeW, rankBadgeH, 32);
  ctx.fillStyle = rankColors.bg;
  ctx.fill();
  ctx.strokeStyle = rankColors.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = rankColors.color;
  ctx.textAlign = 'center';
  ctx.fillText(rankBadgeText, width / 2, rankBadgeY + rankBadgeH / 2 + 1);

  // Big Score
  const scoreStr = String(payload.score);
  const totalStr = ` / ${payload.totalRounds}`;
  ctx.font = `800 184px ${FONT_DISPLAY}`;
  const scoreW = ctx.measureText(scoreStr).width;
  ctx.font = `700 74px ${FONT_DISPLAY}`;
  const totalW = ctx.measureText(totalStr).width;
  const startX = width / 2 - (scoreW + totalW) / 2;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 184px ${FONT_DISPLAY}`;
  ctx.fillText(scoreStr, startX, heroY + 318);

  ctx.fillStyle = PALETTE.inkMuted;
  ctx.font = `700 74px ${FONT_DISPLAY}`;
  ctx.fillText(totalStr, startX + scoreW, heroY + 318);

  // Rank subtitle
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.inkSecondary;
  ctx.font = `500 28px ${FONT_BODY}`;
  ctx.fillText(truncateToWidth(ctx, payload.rank.subtitle, heroW - 88), width / 2, heroY + 378);

  // Streak stat strip
  const pillW = 360;
  const pillH = 68;
  const pillX = width / 2 - pillW / 2;
  const pillY = heroY + 416;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#FCD34D';
  ctx.font = `700 26px ${FONT_DISPLAY}`;
  ctx.fillText(`🔥 Meilleure série : ${payload.bestStreak}`, width / 2, pillY + pillH / 2 + 1);

  // 5. Craziest duel recap card
  if (payload.craziestDuel) {
    const duel = payload.craziestDuel;
    const cardX = padX;
    const cardY = 995;
    const cardW = width - padX * 2;
    const cardH = 540;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
    ctx.fillStyle = PALETTE.cream;
    ctx.fill();

    // Top eyebrow
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1D4ED8';
    ctx.font = `800 24px ${FONT_DISPLAY}`;
    ctx.fillText('⚡ LE DUEL LE PLUS FOU', cardX + 46, cardY + 58);

    // Delta pill on right
    ctx.font = `800 24px ${FONT_DISPLAY}`;
    const deltaW = ctx.measureText(duel.deltaLabel).width + 40;
    drawRoundedRect(ctx, cardX + cardW - 46 - deltaW, cardY + 34, deltaW, 48, 24);
    ctx.fillStyle = '#DBEAFE';
    ctx.fill();
    ctx.fillStyle = '#1E40AF';
    ctx.textAlign = 'center';
    ctx.fillText(duel.deltaLabel, cardX + cardW - 46 - deltaW / 2, cardY + 59);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525B';
    ctx.font = `600 26px ${FONT_BODY}`;
    ctx.fillText(truncateToWidth(ctx, duel.metricLabel, cardW - 92), cardX + 46, cardY + 114);

    // Two job mini-cards inside the cream card
    const innerPad = 42;
    const colGap = 24;
    const colW = (cardW - innerPad * 2 - colGap) / 2;
    const colY = cardY + 162;
    const colH = 330;

    const jobs: Array<{ key: 'a' | 'b'; job: typeof duel.jobA }> = [
      { key: 'a', job: duel.jobA },
      { key: 'b', job: duel.jobB },
    ];

    jobs.forEach((item, idx) => {
      const cx = cardX + innerPad + idx * (colW + colGap);
      const isWinner = duel.winner === item.key;
      const val = getRoundMetricValue(item.job, duel.mode);

      drawRoundedRect(ctx, cx, colY, colW, colH, 24);
      ctx.fillStyle = isWinner ? '#ECFDF5' : '#F4EFE6';
      ctx.fill();
      ctx.strokeStyle = isWinner ? '#16A34A' : '#E2D9C8';
      ctx.lineWidth = isWinner ? 3 : 2;
      ctx.stroke();

      // Winner / challenger tag
      ctx.textAlign = 'left';
      ctx.fillStyle = isWinner ? '#15803D' : '#71717A';
      ctx.font = `800 20px ${FONT_DISPLAY}`;
      ctx.fillText(isWinner ? '✓ GAGNANT' : 'OUTSIDER', cx + 26, colY + 42);

      // Job title (up to 3 lines)
      ctx.fillStyle = '#18181B';
      ctx.font = `800 30px ${FONT_DISPLAY}`;
      const lines = wrapText(ctx, item.job.title, colW - 52, 3);
      lines.forEach((line, lineIdx) => {
        ctx.fillText(line, cx + 26, colY + 104 + lineIdx * 40);
      });

      // Metric value at bottom
      ctx.fillStyle = isWinner ? '#15803D' : '#3F3F46';
      ctx.font = `800 40px ${FONT_DISPLAY}`;
      ctx.fillText(formatRoundMetricValue(val, duel.mode), cx + 26, colY + colH - 48);
    });
  }

  // 6. CTA bar
  const ctaY = 1618;
  const ctaW = width - padX * 2;
  const ctaH = 112;
  drawRoundedRect(ctx, padX, ctaY, ctaW, ctaH, 28);
  ctx.fillStyle = PALETTE.royal;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.fillText('Tu peux battre mon score ?', width / 2, ctaY + 42);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = `600 25px ${FONT_BODY}`;
  ctx.fillText('demainmonmetier.vercel.app/?jeu=1', width / 2, ctaY + 80);

  // 7. Subtle footer disclaimer
  ctx.fillStyle = PALETTE.inkMuted;
  ctx.font = `500 22px ${FONT_BODY}`;
  ctx.fillText('Données officielles France Travail · Dares · Insee · OIT 2025', width / 2, 1810);

  return canvas;
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts) {
    try {
      const tasks: Array<Promise<unknown>> = [document.fonts.ready];
      if (typeof document.fonts.load === 'function') {
        tasks.push(
          document.fonts.load('800 72px "Plus Jakarta Sans"'),
          document.fonts.load('700 28px "Inter"')
        );
      }
      await Promise.race([
        Promise.allSettled(tasks),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    } catch {
      // System font fallback
    }
  }
}

export async function renderGameShareCardBlob(
  payload: GameShareCardPayload
): Promise<Blob> {
  await ensureFontsReady();
  const canvas = drawGameStoryCanvas(payload);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Échec de la génération de la Story PNG.'));
        }
      },
      'image/png',
      1
    );
  });
}

export async function renderGameShareCardDataUrl(
  payload: GameShareCardPayload
): Promise<string> {
  await ensureFontsReady();
  const canvas = drawGameStoryCanvas(payload);
  return canvas.toDataURL('image/png', 1);
}
