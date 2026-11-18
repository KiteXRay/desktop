import React from 'react';
import { ArrowDown, ArrowUp, Globe, Info, Layers, LogOut, Network, Power, Server, Settings } from 'lucide-react';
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
        active && 'bg-accent/14 text-accent-text',
        !active && tone === 'default' && 'text-fg-subtle hover:text-fg hover:bg-hover',
        !active && tone === 'danger' && 'text-fg-subtle hover:text-danger hover:bg-danger/10',
      )}
    >
      {active && <span className="absolute -left-2 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-accent-text" aria-hidden />}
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
        className="w-8 h-8 rounded-lg object-cover mb-3 drop-shadow-[0_4px_12px_rgb(116_102_242/0.45)]"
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
      ? 'Protected'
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
          ? `Ready · ${targetConnection.label}`
          : 'Add a profile to get started';

  return (
    <header
      className={cx(
        'relative shrink-0 flex items-center gap-3 px-4 h-[60px] border-b border-line bg-surface overflow-hidden',
      )}
    >
      {/* Ambient connected glow */}
      <div
        aria-hidden
        className={cx(
          'pointer-events-none absolute inset-0 transition-opacity duration-500',
          state === 'connected' ? 'opacity-100' : 'opacity-0',
          'bg-[radial-gradient(60%_140%_at_0%_50%,rgb(52_211_154/0.10),transparent_70%)]',
        )}
      />

      <div className="relative flex items-center gap-3 min-w-0 flex-1">
        <div
          className={cx(
            'w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors',
            state === 'connected' && 'bg-ok/12 border-ok/35 text-ok',
            (state === 'connecting' || state === 'disconnecting') && 'bg-warn/10 border-warn/30 text-warn',
            state === 'idle' && 'bg-raised border-line text-fg-subtle',
          )}
        >
          <Power className="w-4 h-4" strokeWidth={2.25} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StatusDot state={state} />
            <span
              className={cx(
                'text-[13px] font-semibold leading-none',
                state === 'connected' ? 'text-ok' : state === 'idle' ? 'text-fg' : 'text-warn',
              )}
            >
              {headline}
            </span>
            {live && (
              <span className="hidden lg:flex items-center gap-2.5 ml-2 text-[11px] font-mono tabular text-fg-muted">
                <span className="flex items-center gap-1">
                  <ArrowDown className="w-3 h-3 text-down" />
                  {formatSpeed(activeStats.downloadSpeed)}
                </span>
                <span className="flex items-center gap-1">
                  <ArrowUp className="w-3 h-3 text-up" />
                  {formatSpeed(activeStats.uploadSpeed)}
                </span>
              </span>
            )}
          </div>
          <div className="text-xs text-fg-muted truncate mt-1" title={subject}>
            {subject}
          </div>
        </div>
      </div>

      <div className="relative flex items-center gap-2 shrink-0">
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
          icon={Power}
          loading={isConnecting || (!!activeConnection && isDisconnecting)}
          onClick={onSmartConnect}
          title={
            activeConnection
              ? `Disconnect from "${activeConnection.label}"`
              : targetConnection
                ? `Connect to "${targetConnection.label}"`
                : 'Add a profile'
          }
          className="min-w-[44px] md:min-w-[112px]"
        >
          <span className="hidden md:inline">
            {isConnecting ? 'Connecting' : activeConnection ? 'Disconnect' : targetConnection ? 'Connect' : 'Add profile'}
          </span>
        </Button>
      </div>
    </header>
  );
}
