import React from 'react';
import { ArrowDown, ArrowUp, Globe, Info, Layers, LogOut, Network, Plus, Power, Server, Settings } from 'lucide-react';
import type { ConnectionDTO, StatsDTO, TunnelMode } from '../types';
import { formatSpeed } from '../utils/formatters';
import { Button, Segmented, StatusDot, cx } from './ui';

export type AppView = 'profiles' | 'settings' | 'about';

/* ------------------------------------------------------------------ */
/* Navigation rail                                                     */
/* ------------------------------------------------------------------ */

function RailButton({
  icon: Icon,
  label,
  active,
  onClick,
  badge,
  tone = 'default',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active?: boolean;
  onClick: () => void;
  badge?: boolean;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative w-10 h-10 rounded-lg flex items-center justify-center transition-colors duration-150',
        active && 'bg-hover text-fg',
        !active && tone === 'default' && 'text-fg-subtle hover:text-fg hover:bg-hover',
        !active && tone === 'danger' && 'text-fg-subtle hover:text-danger hover:bg-danger/10',
      )}
    >
      <Icon className="w-[18px] h-[18px]" />
      {badge && (
        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent-text ring-2 ring-surface" aria-label="Update available" />
      )}
    </button>
  );
}

export function NavRail({
  view,
  onNavigate,
  onQuit,
  updateAvailable,
}: {
  view: AppView;
  onNavigate: (view: AppView) => void;
  onQuit: () => void;
  updateAvailable: boolean;
}) {
  return (
    <nav
      aria-label="Main"
      className="w-14 shrink-0 flex flex-col items-center gap-1 py-3 border-r border-line bg-surface"
    >
      <img
        src="/icon.png"
        alt="Kite"
        draggable={false}
        className="w-8 h-8 rounded-lg object-cover mb-3"
      />
      <RailButton icon={Server} label="Profiles" active={view === 'profiles'} onClick={() => onNavigate('profiles')} />
      <RailButton icon={Settings} label="Settings" active={view === 'settings'} onClick={() => onNavigate('settings')} />
      <RailButton
        icon={Info}
        label={updateAvailable ? 'About · update available' : 'About & diagnostics'}
        active={view === 'about'}
        onClick={() => onNavigate('about')}
        badge={updateAvailable}
      />
      <div className="flex-1" />
      <RailButton icon={LogOut} label="Quit Kite" onClick={onQuit} tone="danger" />
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Connection bar                                                      */
/* ------------------------------------------------------------------ */

const MODE_OPTIONS = [
  { value: 'tunnel' as const, label: 'Tunnel', icon: Globe, title: 'System Tunnel: virtual TUN adapter routes all traffic' },
  { value: 'proxy' as const, label: 'Proxy', icon: Network, title: 'System Proxy: OS HTTP/SOCKS proxy without a TUN driver' },
  { value: 'bridge' as const, label: 'Bridge', icon: Layers, title: 'Bridge: route only matching applications' },
];

export function normalizeMode(mode: TunnelMode): 'tunnel' | 'proxy' | 'bridge' {
  if (mode === 'proxy') return 'proxy';
  if (mode === 'bridge' || mode === 'per_app') return 'bridge';
  return 'tunnel';
}

export function ConnectionBar({
  activeConnection,
  targetConnection,
  connectingId,
  disconnectingId,
  connections,
  activeStats,
  tunnelMode,
  onModeChange,
  onSmartConnect,
}: {
  activeConnection: ConnectionDTO | undefined;
  targetConnection: ConnectionDTO | null;
  connectingId: string | null;
  disconnectingId: string | null;
  connections: ConnectionDTO[];
  activeStats: StatsDTO | null;
  tunnelMode: TunnelMode;
  onModeChange: (mode: TunnelMode) => void;
  onSmartConnect: () => void;
}) {
  const connectingTo = connectingId ? connections.find(c => c.id === connectingId) : undefined;
  const isConnecting = connectingId !== null && !activeConnection;
  const isDisconnecting = disconnectingId !== null;
  const live = activeConnection && activeStats?.id === activeConnection.id;

  let state: 'connected' | 'connecting' | 'disconnecting' | 'idle' = 'idle';
  if (isConnecting) state = 'connecting';
  else if (activeConnection && isDisconnecting) state = 'disconnecting';
  else if (activeConnection) state = 'connected';

  const headline =
    state === 'connected'
      ? 'Connected'
      : state === 'connecting'
        ? 'Connecting…'
        : state === 'disconnecting'
          ? 'Disconnecting…'
          : 'Not connected';

  const subject =
    state === 'connecting'
      ? connectingTo?.label || targetConnection?.label || ''
      : activeConnection
        ? activeConnection.label
        : targetConnection
          ? targetConnection.label
          : 'Add a profile to get started';

  const actionTitle = activeConnection
    ? `Disconnect from "${activeConnection.label}"`
    : targetConnection
      ? `Connect to "${targetConnection.label}"`
      : 'Add a profile';

  return (
    <header className="shrink-0 flex items-center gap-3 pl-5 pr-4 h-[60px] border-b border-line bg-surface">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <StatusDot state={state} className="w-2.5 h-2.5" />
        <div className="min-w-0">
          <div
            className={cx(
              'text-[13px] font-semibold leading-tight truncate',
              state === 'connected' ? 'text-ok' : state === 'idle' ? 'text-fg' : 'text-warn',
            )}
          >
            {headline}
          </div>
          <div className="text-xs text-fg-muted leading-tight truncate mt-0.5" title={subject}>
            {subject}
          </div>
        </div>
        {live && (
          <div className="hidden lg:flex items-center gap-4 ml-4 pl-5 h-8 border-l border-line text-xs tabular text-fg shrink-0">
            <span className="flex items-center gap-1.5 min-w-[84px]" title="Download speed">
              <ArrowDown className="w-3.5 h-3.5 text-down" />
              {formatSpeed(activeStats.downloadSpeed)}
            </span>
            <span className="flex items-center gap-1.5 min-w-[84px]" title="Upload speed">
              <ArrowUp className="w-3.5 h-3.5 text-up" />
              {formatSpeed(activeStats.uploadSpeed)}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Segmented
          ariaLabel="Routing mode"
          options={MODE_OPTIONS}
          value={normalizeMode(tunnelMode)}
          onChange={m => onModeChange(m)}
          compactLabels
        />
        <Button
          size="md"
          variant={activeConnection ? 'danger-soft' : 'primary'}
          icon={activeConnection || targetConnection ? Power : Plus}
          loading={isConnecting || (!!activeConnection && isDisconnecting)}
          onClick={onSmartConnect}
          title={actionTitle}
          aria-label={actionTitle}
          collapseLabel
          className="min-[520px]:min-w-[116px]"
        >
          {isConnecting ? 'Connecting' : activeConnection ? 'Disconnect' : targetConnection ? 'Connect' : 'Add profile'}
        </Button>
      </div>
    </header>
  );
}
