import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Power, RotateCcw, Trash2 } from 'lucide-react';
import type { ConnectionDTO, StatsDTO } from '../types';
import { NetworkChart } from './NetworkChart';
import { ProtocolSummary } from './Badges';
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

function StatTile({ label, value, tone }: { label: string; value: string; tone?: 'down' | 'up' }) {
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5">
        {tone && <span className={cx('w-2 h-2 rounded-full', tone === 'down' ? 'bg-down' : 'bg-up')} aria-hidden />}
        <Eyebrow>{label}</Eyebrow>
      </div>
      <div className="mt-1 text-xl leading-tight font-semibold tabular text-fg truncate">{value}</div>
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
      {/* Identity + actions */}
      <div className="flex flex-col gap-4 pb-1">
        <div className="flex items-start gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold tracking-tight text-fg truncate leading-tight" title={connection.label}>
              {connection.label}
            </h2>
            <div className="text-xs font-mono text-fg-muted truncate mt-1.5 selectable-text">
              {connection.address ? `${connection.address}:${connection.port}` : 'Local profile'}
            </div>
            <div className="flex text-xs text-fg-subtle mt-1 min-w-0">
              <ProtocolSummary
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
            variant={connection.active ? 'danger-soft' : 'secondary'}
            icon={Power}
            loading={busy}
            onClick={onConnect}
            className="min-w-[116px]"
          >
            {isConnecting ? 'Connecting' : isDisconnecting ? 'Disconnecting' : connection.active ? 'Disconnect' : 'Connect'}
          </Button>
          <PingChip ms={pingMs} pinging={isPinging} onClick={onPing} size="md" />
          <CopyButton text={connection.link} label="Copy link" size="md" variant="secondary" onCopied={onCopied} />
        </div>
      </div>

      {/* Traffic: totals, plus the live chart while connected */}
      <Card className="p-4">
        <SectionTitle
          title="Traffic"
          actions={
            <Button
              variant="ghost"
              size="xs"
              icon={RotateCcw}
              onClick={onResetTraffic}
              title="Reset cumulative traffic statistics for this profile to 0"
            >
              Reset
            </Button>
          }
          className="mb-3"
        />
        <div className="flex gap-4">
          <StatTile label="Downloaded" value={formatBytes(bytesWritten, 2)} tone="down" />
          <StatTile label="Uploaded" value={formatBytes(bytesRead, 2)} tone="up" />
          <StatTile label="Total" value={formatBytes(totalBytes, 2)} />
        </div>
        {isLive && (
          <div className="mt-4 pt-4 border-t border-line">
            <NetworkChart
              downloadHistory={activeStats.writeHistory}
              uploadHistory={activeStats.readHistory}
              currentDownload={activeStats.downloadSpeed}
              currentUpload={activeStats.uploadSpeed}
              height={120}
            />
          </div>
        )}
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
              <div key={f.label} className="flex items-baseline justify-between gap-3 py-1.5 border-b border-line min-w-0">
                <dt className="text-xs text-fg-muted shrink-0">{f.label}</dt>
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
