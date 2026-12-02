import React, { useMemo } from 'react';
import { Download, Sparkles, ExternalLink, ArrowRight } from 'lucide-react';
import { marked } from 'marked';
import type { ReleaseInfo, UpdateProgress } from '../types';
import { api } from '../api/wails';
import { sanitizeHtml, isSafeHttpUrl } from '../utils/sanitize';
import { formatBytes } from '../utils/formatters';
import { Badge, Button, Callout, Modal } from './ui';

interface UpdateModalProps {
  isOpen: boolean;
  updateInfo: ReleaseInfo | null;
  progress: UpdateProgress | null;
  onClose: () => void;
  onInstall: (assetUrl: string, releaseUrl: string) => void;
  onCancel?: () => void;
  onSnooze?: () => void;
  onSkipVersion?: (version: string) => void;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function renderReleaseNotes(markdown: string | undefined): string {
  if (!markdown) return '<p><em>No changelog provided.</em></p>';
  try {
    const html = marked.parse(markdown, { gfm: true, breaks: true, async: false }) as string;
    return sanitizeHtml(html);
  } catch {
    return `<p>${escapeHtml(markdown)}</p>`;
  }
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  updateInfo,
  progress,
  onClose,
  onInstall,
  onCancel,
  onSnooze,
  onSkipVersion,
}) => {
  // Hooks must run unconditionally (before any early return).
  const renderedNotes = useMemo(() => renderReleaseNotes(updateInfo?.releaseNotes), [updateInfo?.releaseNotes]);

  if (!isOpen || !updateInfo) return null;

  const isDownloading = progress?.status === 'downloading';
  const isApplying = progress?.status === 'applying';
  const isCompleted = progress?.status === 'completed';
  const isError = progress?.status === 'error';
  const isBusy = isDownloading || isApplying;

  const openLink = (href: string) => {
    if (isSafeHttpUrl(href)) api.openURL(href);
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isBusy}
      title="Update available"
      description="A newer version of Kite is ready to install"
      icon={Sparkles}
      size="lg"
      footer={
        <>
          <div className="flex items-center gap-1 mr-auto">
            {!isBusy && onSkipVersion && (
              <Button variant="ghost" size="sm" onClick={() => onSkipVersion(updateInfo.latestVersion)} title="Don't prompt for this version again">
                Skip version
              </Button>
            )}
            {!isBusy && onSnooze && (
              <Button variant="ghost" size="sm" onClick={onSnooze} title="Remind me tomorrow">
                Tomorrow
              </Button>
            )}
            {isDownloading && onCancel && (
              <Button variant="danger-soft" size="sm" onClick={onCancel}>
                Cancel download
              </Button>
            )}
          </div>
          {updateInfo.releaseUrl && (
            <Button variant="secondary" icon={ExternalLink} onClick={() => openLink(updateInfo.releaseUrl)} title="Open the release page">
              Release page
            </Button>
          )}
          <Button
            variant="primary"
            icon={Download}
            loading={isBusy}
            onClick={() => onInstall(updateInfo.assetUrl, updateInfo.releaseUrl)}
          >
            {isBusy ? 'Updating…' : 'Install update'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-xs">
          <Badge mono>v{updateInfo.currentVersion}</Badge>
          <ArrowRight className="w-3.5 h-3.5 text-fg-subtle" />
          <Badge mono tone="accent">
            {updateInfo.latestVersion}
          </Badge>
          {updateInfo.assetSize > 0 && (
            <span className="ml-auto text-[11px] font-mono tabular text-fg-subtle">{formatBytes(updateInfo.assetSize, 1)}</span>
          )}
        </div>

        {(updateInfo.releaseTitle || updateInfo.releaseNotes) && (
          <div className="max-h-64 overflow-y-auto rounded-lg bg-sunken border border-line p-3.5 selectable-text">
            {updateInfo.releaseTitle && <div className="font-semibold text-fg text-[13px] mb-2">{updateInfo.releaseTitle}</div>}
            <div
              className="markdown-body"
              onClick={e => {
                const a = (e.target as HTMLElement).closest('a');
                if (a) {
                  e.preventDefault();
                  openLink(a.getAttribute('href') || '');
                }
              }}
              dangerouslySetInnerHTML={{ __html: renderedNotes }}
            />
          </div>
        )}

        {isDownloading && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-fg-muted">Downloading…</span>
              <span className="font-mono tabular text-fg">{progress.percentage.toFixed(0)}%</span>
            </div>
            <div className="w-full bg-line rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-accent h-full transition-[width] duration-200 rounded-full"
                style={{ width: `${Math.max(3, progress.percentage)}%` }}
              />
            </div>
            {progress.total > 0 && (
              <div className="text-[11px] text-fg-subtle text-right font-mono tabular">
                {formatBytes(progress.downloaded, 1)} / {formatBytes(progress.total, 1)}
              </div>
            )}
          </div>
        )}

        {isApplying && <Callout tone="info">Applying update and preparing to restart…</Callout>}
        {isCompleted && <Callout tone="ok">Update installed. Restarting Kite…</Callout>}
        {isError && (
          <Callout tone="danger" title="Failed to install update">
            {progress.error}
          </Callout>
        )}
      </div>
    </Modal>
  );
};
