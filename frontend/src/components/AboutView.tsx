import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Download,
  Globe,
  Network,
  Layers,
  Bug,
  RotateCcw,
  Stethoscope,
} from 'lucide-react';
import { api } from '../api/wails';
import type { AppInfoDTO, ReleaseInfo, UpdateProgress } from '../types';
import { Badge, Button, Callout, Card, Eyebrow, SectionTitle } from './ui';

interface AboutViewProps {
  onResetTun?: () => void;
  isResettingTun?: boolean;
  onTriggerUpdate?: (info: ReleaseInfo) => void;
  updateInfo?: ReleaseInfo | null;
  updateProgress?: UpdateProgress | null;
}

const MODES = [
  {
    icon: Globe,
    title: 'System Tunnel',
    body: 'A virtual network adapter (TUN / WinTun) routes every IP packet on the system through the active profile.',
  },
  {
    icon: Network,
    title: 'System Proxy',
    body: 'Registers local HTTP and SOCKS5 proxies in the OS settings. No driver or elevated privileges needed.',
  },
  {
    icon: Layers,
    title: 'Bridge',
    body: 'Per-application routing: only processes matching your rules (wildcards or regex) use the VPN.',
  },
];

const PROTOCOLS = ['VLESS', 'VMess', 'Trojan', 'Shadowsocks', 'WireGuard', 'AmneziaWG', 'REALITY', 'XTLS Vision', 'gRPC', 'WebSocket', 'XHTTP', 'Subscriptions'];

const GithubMark = () => (
  <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

export const AboutView: React.FC<AboutViewProps> = ({
  onResetTun,
  isResettingTun,
  onTriggerUpdate,
  updateInfo: externalUpdateInfo,
  updateProgress,
}) => {
  const [appInfo, setAppInfo] = useState<AppInfoDTO | null>(null);
  const [localUpdateInfo, setLocalUpdateInfo] = useState<ReleaseInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'up-to-date' | 'available' | 'error'>(
    externalUpdateInfo?.available ? 'available' : 'idle',
  );

  useEffect(() => {
    api.getAppInfo().then(setAppInfo).catch(() => {});
  }, []);

  useEffect(() => {
    if (externalUpdateInfo?.available) {
      setLocalUpdateInfo(externalUpdateInfo);
      setUpdateStatus('available');
    }
  }, [externalUpdateInfo]);

  const activeUpdateInfo = externalUpdateInfo || localUpdateInfo;

  const handleCheckUpdate = async () => {
    setUpdateStatus('checking');
    try {
      const info = await api.checkForUpdate();
      if (info && info.available) {
        setLocalUpdateInfo(info);
        setUpdateStatus('available');
      } else {
        setUpdateStatus('up-to-date');
      }
    } catch (err) {
      console.error('Update check failed:', err);
      setUpdateStatus('error');
    }
  };

  const repoUrl = appInfo?.repoUrl || 'https://github.com/KiteXRay/desktop';
  const version = appInfo?.version || '1.6.0';
  const isDownloading = updateProgress?.status === 'downloading';
  const isApplying = updateProgress?.status === 'applying';

  return (
    <div className="max-w-3xl mx-auto px-5 py-6 flex flex-col gap-4 animate-fade-in">
      {/* Identity + updates */}
      <Card className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-[radial-gradient(closest-side,rgb(116_102_242/0.22),transparent)]"
        />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 right-24 w-64 h-64 rounded-full bg-[radial-gradient(closest-side,rgb(60_199_230/0.12),transparent)]" />
        <div className="relative p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <img src="/icon.png" alt="Kite" draggable={false} className="w-16 h-16 rounded-2xl object-cover shadow-[0_10px_28px_-8px_rgb(116_102_242/0.55)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-fg">{appInfo?.name || 'Kite'}</h1>
              {appInfo?.version && (
                <Badge mono tone="accent">
                  v{version}
                </Badge>
              )}
            </div>
            <p className="text-xs text-fg-muted mt-1 leading-relaxed max-w-md">
              Fast, minimal desktop VPN client for Xray and WireGuard with system tunnel, system proxy and per-app routing.
            </p>
            <div className="text-[11px] font-mono text-fg-subtle mt-1.5">
              {appInfo?.os || '—'}/{appInfo?.arch || '—'}
            </div>
          </div>
          <div className="flex sm:flex-col gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => api.openURL(repoUrl)}>
              <span className="flex items-center gap-1.5">
                <GithubMark /> Source
                <ExternalLink className="w-3 h-3 text-fg-subtle" />
              </span>
            </Button>
            <Button variant="secondary" size="sm" icon={Bug} onClick={() => api.openURL('https://github.com/KiteXRay/desktop/issues/new')}>
              Report issue
            </Button>
          </div>
        </div>

        <div className="relative border-t border-line px-6 py-3.5 flex flex-wrap items-center gap-3 min-h-[56px]">
          {updateStatus === 'available' && activeUpdateInfo ? (
            <>
              <Sparkles className="w-4 h-4 text-accent-text shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-fg">
                  Version <span className="font-mono">{activeUpdateInfo.latestVersion}</span> is available
                </div>
                <div className="text-[11px] text-fg-subtle truncate">{activeUpdateInfo.releaseTitle || 'Bug fixes and improvements'}</div>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={Download}
                loading={isDownloading || isApplying}
                onClick={() =>
                  onTriggerUpdate
                    ? onTriggerUpdate(activeUpdateInfo)
                    : api.installUpdate(activeUpdateInfo.assetUrl, activeUpdateInfo.releaseUrl)
                }
              >
                {isDownloading ? 'Downloading…' : isApplying ? 'Installing…' : 'Update'}
              </Button>
            </>
          ) : updateStatus === 'up-to-date' ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-ok shrink-0" />
              <span className="text-xs text-fg flex-1">You're on the latest version</span>
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={handleCheckUpdate}>
                Check again
              </Button>
            </>
          ) : updateStatus === 'error' ? (
            <>
              <span className="text-xs text-danger flex-1">Couldn't check for updates</span>
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={handleCheckUpdate}>
                Retry
              </Button>
            </>
          ) : (
            <>
              <span className="text-xs text-fg-muted flex-1">
                {updateStatus === 'checking' ? 'Checking for the latest release…' : 'Updates are checked automatically at launch.'}
              </span>
              <Button variant="secondary" size="sm" icon={RefreshCw} loading={updateStatus === 'checking'} onClick={handleCheckUpdate}>
                Check for updates
              </Button>
            </>
          )}
        </div>
      </Card>

      {/* Diagnostics */}
      {onResetTun && (
        <Card className="p-5">
          <SectionTitle
            icon={Stethoscope}
            title="Diagnostics"
            description="If the network stops working after a crash or a forced shutdown, reset the virtual adapter and routing rules."
            actions={
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={onResetTun} loading={isResettingTun}>
                {isResettingTun ? 'Resetting…' : 'Reset TUN interface'}
              </Button>
            }
          />
        </Card>
      )}

      {/* Modes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {MODES.map(m => (
          <Card key={m.title} className="p-4">
            <m.icon className="w-4 h-4 text-accent-text" />
            <div className="text-[13px] font-medium text-fg mt-2.5">{m.title}</div>
            <p className="text-[11px] text-fg-muted mt-1 leading-relaxed">{m.body}</p>
          </Card>
        ))}
      </div>

      {/* Protocols */}
      <Card className="p-5">
        <Eyebrow>Supported protocols & transports</Eyebrow>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {PROTOCOLS.map(p => (
            <span key={p} className="h-6 px-2 inline-flex items-center rounded-md border border-line bg-sunken text-[11px] font-mono text-fg-muted">
              {p}
            </span>
          ))}
        </div>
      </Card>

      <Callout tone="info">
        Virtual adapters, routes and proxy settings created by Kite are removed when it disconnects or quits.
      </Callout>
    </div>
  );
};
