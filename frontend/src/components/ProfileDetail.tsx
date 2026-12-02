import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Power, RotateCcw, Trash2, Sigma, Activity } from 'lucide-react';
import type { ConnectionDTO, StatsDTO } from '../types';
import { NetworkChart } from './NetworkChart';
import { ProtocolBadges, protocolTone } from './Badges';
import { formatBytes } from '../utils/formatters';
import { Button, Card, CopyButton, Eyebrow, IconButton, PingChip, SectionTitle, cx } from './ui';

interface ProfileDetailProps {
  connection: ConnectionDTO;
  activeStats: StatsDTO | null;
  pingMs?: number;
  isPinging: boolean;
  isConnecting: boolean;
  isDisconnecting: boolean;
  onConnect: () => void;
  onPing: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onResetTraffic: () => void;
  onCopied: (ok: boolean) => void;
}

const DETAIL_FIELDS: Array<{ keys: string[]; label: string; secret?: boolean }> = [
  { keys: ['Address'], label: 'Server' },
  { keys: ['Port'], label: 'Port' },
  { keys: ['Protocol'], label: 'Protocol' },
  { keys: ['Security', 'TLS'], label: 'Security' },
  { keys: ['Network', 'Type'], label: 'Transport' },
  { keys: ['SNI'], label: 'SNI' },
  { keys: ['TlsFingerprint', 'Fp'], label: 'Fingerprint' },
  { keys: ['Flow'], label: 'Flow' },
  { keys: ['ALPN'], label: 'ALPN' },
  { keys: ['Host'], label: 'Host' },
  { keys: ['Path'], label: 'Path' },
  { keys: ['ServiceName'], label: 'gRPC service' },
  { keys: ['Pbk', 'PublicKey', 'Publickey'], label: 'Public key' },
  { keys: ['Sid'], label: 'Short ID' },
  { keys: ['Endpoint'], label: 'Endpoint' },
  { keys: ['LocalAddress', 'LocalIP'], label: 'Client IP' },
  { keys: ['MTU', 'Mtu'], label: 'MTU' },
  { keys: ['ID'], label: 'User ID / password', secret: true },
  { keys: ['SecretKey', 'Secretkey', 'PrivateKey'], label: 'Private key', secret: true },
  { keys: ['PreSharedKey', 'Presharedkey'], label: 'Pre-shared key', secret: true },
];

function StatTile({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'down' | 'up' | 'fg';
}) {
  return (
    <div className="flex-1 min-w-0 px-4 py-3">
      <div className="flex items-center gap-1.5">
        <Icon className={cx('w-3.5 h-3.5', tone === 'down' && 'text-down', tone === 'up' && 'text-up', tone === 'fg' && 'text-fg-subtle')} />
        <Eyebrow>{label}</Eyebrow>
      </div>
      <div className="mt-1 text-lg font-semibold font-mono tabular text-fg truncate">{value}</div>
    </div>
  );
}

export const ProfileDetail: React.FC<ProfileDetailProps> = ({
  connection,
  activeStats,
  pingMs,
  isPinging,
  isConnecting,
  isDisconnecting,
  onConnect,
  onPing,
  onEdit,
  onDelete,
  onResetTraffic,
  onCopied,
}) => {
  const [revealSecrets, setRevealSecrets] = useState(false);
  const cfg = connection.configMap || {};

  const isLive = activeStats?.id === connection.id && connection.active;
  const bytesRead = isLive ? activeStats.bytesRead : connection.bytesRead ?? 0;
  const bytesWritten = isLive ? activeStats.bytesWritten : connection.bytesWritten ?? 0;
  const totalBytes = isLive
    ? activeStats.totalBytes ?? activeStats.bytesRead + activeStats.bytesWritten
    : connection.totalBytes ?? (connection.bytesRead ?? 0) + (connection.bytesWritten ?? 0);

  const fields = DETAIL_FIELDS.map(f => {
    const key = f.keys.find(k => cfg[k]);
    return key ? { label: f.label, value: cfg[key], secret: !!f.secret } : null;
  }).filter((f): f is { label: string; value: string; secret: boolean } => f !== null);
  const hasSecrets = fields.some(f => f.secret);

  const busy = isConnecting || isDisconnecting;

  return (
    <div className="flex flex-col gap-4 max-w-3xl w-full mx-auto">
      {/* Hero */}
      <Card className="relative overflow-hidden">
        {connection.active && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,rgb(52_211_154/0.12),transparent_60%)]"
          />
        )}
        <div className="relative p-5 flex flex-col gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={cx(
                'w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 font-mono text-[11px] font-semibold uppercase',
                connection.active
                  ? 'bg-ok/12 border-ok/30 text-ok'
                  : protocolTone(connection.protocol) === 'ok'
                    ? 'bg-ok/8 border-line-strong text-ok'
                    : 'bg-accent/10 border-line-strong text-accent-text',
              )}
            >
              {(connection.protocol || '—').slice(0, 4)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Eyebrow className={connection.active ? 'text-ok' : undefined}>
                  {isConnecting ? 'Connecting…' : isDisconnecting ? 'Disconnecting…' : connection.active ? 'Connected' : 'Profile'}
                </Eyebrow>
              </div>
              <h2 className="text-lg font-semibold text-fg truncate leading-tight mt-0.5" title={connection.label}>
                {connection.label}
              </h2>
              <div className="text-xs font-mono text-fg-muted truncate mt-1 selectable-text">
                {connection.address ? `${connection.address}:${connection.port}` : 'Local profile'}
              </div>
              <div className="mt-2.5">
                <ProtocolBadges
                  protocol={connection.protocol}
                  tls={connection.tls}
                  flow={connection.flow}
                  network={connection.network}
                  security={connection.security}
                />
              </div>
            </div>
            <div className="flex items-center gap-0.5 -mr-1.5 -mt-1 shrink-0">
              <IconButton
                icon={Pencil}
                label={connection.active ? 'Disconnect before editing' : 'Edit profile'}
                size="md"
                tone="accent"
                disabled={connection.active}
                onClick={onEdit}
              />
              <IconButton
                icon={Trash2}
                label={connection.active ? 'Disconnect before deleting' : 'Delete profile'}
                size="md"
                tone="danger"
                disabled={connection.active}
                onClick={onDelete}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              variant={connection.active ? 'danger-soft' : 'success'}
              icon={Power}
              loading={busy}
              onClick={onConnect}
              className="min-w-[132px]"
            >
              {isConnecting ? 'Connecting…' : isDisconnecting ? 'Disconnecting…' : connection.active ? 'Disconnect' : 'Connect'}
            </Button>
            <PingChip ms={pingMs} pinging={isPinging} onClick={onPing} size="md" />
            <div className="flex-1" />
            <CopyButton text={connection.link} label="Copy link" size="md" variant="secondary" onCopied={onCopied} />
          </div>
        </div>
      </Card>

      {/* Traffic totals */}
      <Card>
        <div className="flex items-center justify-between px-4 pt-3">
          <SectionTitle title="Traffic" icon={Sigma} />
          <Button
            variant="ghost"
            size="sm"
            icon={RotateCcw}
            onClick={onResetTraffic}
            title="Reset cumulative traffic statistics for this profile to 0"
          >
            Reset
          </Button>
        </div>
        <div className="flex divide-x divide-line">
          <StatTile label="Downloaded" value={formatBytes(bytesWritten)} icon={ArrowDown} tone="down" />
          <StatTile label="Uploaded" value={formatBytes(bytesRead)} icon={ArrowUp} tone="up" />
          <StatTile label="Total" value={formatBytes(totalBytes)} icon={Sigma} tone="fg" />
        </div>
      </Card>

      {/* Live chart */}
      <Card className="p-4">
        <SectionTitle
          title="Live throughput"
          icon={Activity}
          actions={<span className="text-[11px] text-fg-subtle">last 60 s</span>}
          className="mb-3"
        />
        <NetworkChart
          downloadHistory={isLive ? activeStats.writeHistory : []}
          uploadHistory={isLive ? activeStats.readHistory : []}
          currentDownload={isLive ? activeStats.downloadSpeed : 0}
          currentUpload={isLive ? activeStats.uploadSpeed : 0}
          height={120}
          live={isLive}
        />
      </Card>

      {/* Parameters */}
      {fields.length > 0 && (
        <Card className="p-4">
          <SectionTitle
            title="Connection parameters"
            actions={
              hasSecrets && (
                <Button
                  variant="ghost"
                  size="xs"
                  icon={revealSecrets ? EyeOff : Eye}
                  onClick={() => setRevealSecrets(v => !v)}
                >
                  {revealSecrets ? 'Hide secrets' : 'Show secrets'}
                </Button>
              )
            }
            className="mb-3"
          />
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0 selectable-text">
            {fields.map(f => (
              <div key={f.label} className="flex items-baseline justify-between gap-3 py-1.5 border-b border-line/70 min-w-0">
                <dt className="text-[11px] text-fg-subtle shrink-0">{f.label}</dt>
                <dd className="text-xs font-mono text-fg truncate text-right" title={f.secret && !revealSecrets ? undefined : f.value}>
                  {f.secret && !revealSecrets ? '••••••••••••' : f.value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
};
