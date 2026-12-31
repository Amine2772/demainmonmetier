import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobEntry } from '../types/job';
import {
  renderShareCardBlob,
  renderShareCardDataUrl,
  type ShareCardFormat,
  type ShareCardHorizon,
} from '../utils/shareCardCanvas';
import '../styles/share-card.css';

export interface ShareCardModalProps {
  job: JobEntry;
  initialHorizon: 'short' | 'long';
  isOpen: boolean;
  onClose: () => void;
}

const SITE_ORIGIN = 'https://demainmonmetier.vercel.app';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ShareCardModal({
  job,
  initialHorizon,
  isOpen,
  onClose,
}: ShareCardModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [horizon, setHorizon] = useState<ShareCardHorizon>(initialHorizon);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isBusyAction, setIsBusyAction] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const shareUrl = `${SITE_ORIGIN}/metier/${job.id}`;
  const filename = `demainmonmetier-${job.id}-${format}.png`;

  const flashFeedback = useCallback((message: string) => {
    setFeedback(message);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setFeedback(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setHorizon(initialHorizon);
      setCopied(false);
      setFeedback(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, initialHorizon]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);

    renderShareCardDataUrl(job, { format, horizon })
      .then((dataUrl) => {
        if (!cancelled) {
          setPreviewUrl(dataUrl);
          setIsRendering(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderError('Impossible de générer l’aperçu de la carte pour le moment.');
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, job, format, horizon]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } else {
      flashFeedback('Impossible de copier automatiquement le lien.');
    }
  };

  const handleDownload = async () => {
    setIsBusyAction(true);
    try {
      const blob = await renderShareCardBlob(job, { format, horizon });
      triggerBlobDownload(blob, filename);
      flashFeedback('Image PNG téléchargée.');
    } catch {
      flashFeedback('Échec du téléchargement de l’image.');
    } finally {
      setIsBusyAction(false);
    }
  };

  const handleShare = async () => {
    setIsBusyAction(true);
    try {
      const blob = await renderShareCardBlob(job, { format, horizon });
      const file = new File([blob], filename, { type: 'image/png' });
      const yearLabel = horizon === 'short' ? '2027' : '2035';
      const pct = horizon === 'short' ? job.aiImpactShortTerm : job.aiImpactLongTerm;

      const canShareFiles =
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `${job.title} — DemainMonMétier`,
          text: `${job.title} : ${pct} % de tâches exposées à l’IA à l’horizon ${yearLabel}. Teste ton métier sur DemainMonMétier.`,
          url: shareUrl,
        });
        flashFeedback('Carte partagée.');
        return;
      }

      triggerBlobDownload(blob, filename);
      const copiedOk = await copyTextToClipboard(shareUrl);
      if (copiedOk) {
        setCopied(true);
        if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
        flashFeedback('Image téléchargée et lien copié.');
      } else {
        flashFeedback('Image téléchargée.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // User dismissed native share sheet
        return;
      }
      flashFeedback('Partage annulé ou indisponible.');
    } finally {
      setIsBusyAction(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sc-dialog"
      aria-labelledby="share-card-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="sc-dialog__inner">
        <header className="sc-dialog__header">
          <div className="sc-dialog__heading">
            <span className="sc-dialog__eyebrow">Générateur de carte PNG</span>
            <h2 id="share-card-title" className="sc-dialog__title">
              Partager « {job.title} »
            </h2>
          </div>
          <button type="button" className="sc-btn-close" onClick={onClose}>
            Fermer
          </button>
        </header>

        <div className="sc-dialog__grid">
          <div className="sc-preview-pane">
            <div
              className={`sc-preview-frame ${
                format === 'story' ? 'sc-preview-frame--story' : 'sc-preview-frame--square'
              }`}
              aria-busy={isRendering}
            >
              {renderError ? (
                <p className="sc-preview-state sc-preview-state--error">{renderError}</p>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Aperçu de la carte partageable pour ${job.title} (${
                    format === 'story' ? 'format Story 9:16' : 'format Carré 1:1'
                  }, horizon ${horizon === 'short' ? '2027' : '2035'})`}
                  className={`sc-preview-img ${isRendering ? 'sc-preview-img--dim' : ''}`}
                />
              ) : (
                <p className="sc-preview-state">Génération de l’aperçu…</p>
              )}
            </div>
            <p className="sc-preview-meta">
              {format === 'story' ? '1080 × 1920 px · Story (9:16)' : '1080 × 1080 px · Carré (1:1)'}
            </p>
          </div>

          <div className="sc-controls-pane">
            <div className="sc-control-group">
              <span className="sc-control-label">Format de l’image</span>
              <div className="sc-segmented" role="group" aria-label="Format de la carte">
                <button
                  type="button"
                  className={`sc-segmented__btn ${
                    format === 'story' ? 'sc-segmented__btn--active' : ''
                  }`}
                  aria-pressed={format === 'story'}
                  onClick={() => setFormat('story')}
                >
                  Story (9:16)
                </button>
                <button
                  type="button"
                  className={`sc-segmented__btn ${
                    format === 'square' ? 'sc-segmented__btn--active' : ''
                  }`}
                  aria-pressed={format === 'square'}
                  onClick={() => setFormat('square')}
                >
                  Carré (1:1)
                </button>
              </div>
            </div>

            <div className="sc-control-group">
              <span className="sc-control-label">Horizon affiché</span>
              <div className="sc-segmented" role="group" aria-label="Horizon affiché">
                <button
                  type="button"
                  className={`sc-segmented__btn ${
                    horizon === 'short' ? 'sc-segmented__btn--active' : ''
                  }`}
                  aria-pressed={horizon === 'short'}
                  onClick={() => setHorizon('short')}
                >
                  2027
                </button>
                <button
                  type="button"
                  className={`sc-segmented__btn ${
                    horizon === 'long' ? 'sc-segmented__btn--active' : ''
                  }`}
                  aria-pressed={horizon === 'long'}
                  onClick={() => setHorizon('long')}
                >
                  2035
                </button>
              </div>
            </div>

            <div className="sc-actions">
              <button
                type="button"
                className="sc-btn sc-btn--primary"
                onClick={handleDownload}
                disabled={isRendering || isBusyAction || Boolean(renderError)}
              >
                Télécharger l&apos;image PNG
              </button>

              <button
                type="button"
                className="sc-btn sc-btn--secondary"
                onClick={handleShare}
                disabled={isRendering || isBusyAction || Boolean(renderError)}
              >
                Partager la carte
              </button>

              <button
                type="button"
                className={`sc-btn sc-btn--ghost ${copied ? 'sc-btn--copied' : ''}`}
                onClick={handleCopyLink}
              >
                {copied ? 'Lien copié ✓' : 'Copier le lien'}
              </button>
            </div>

            <p className="sc-share-url" title={shareUrl}>
              {shareUrl}
            </p>

            {feedback && (
              <p className="sc-feedback" role="status" aria-live="polite">
                {feedback}
              </p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
