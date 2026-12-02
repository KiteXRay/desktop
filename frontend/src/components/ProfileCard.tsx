import React from 'react';
import { Power, ArrowUp, ArrowDown, Pencil, Trash2, Loader2, RotateCcw, GripVertical } from 'lucide-react';
import type { ConnectionDTO } from '../types';
import { ProtocolBadges } from './Badges';
import { formatBytes } from '../utils/formatters';
import { Badge, IconButton, PingChip, StatusDot, cx } from './ui';
import { protocolTone } from './Badges';

interface ProfileCardProps {
  connection: ConnectionDTO;
  index: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onConnect: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onResetTraffic: (id: string) => void;
  onPing: (id: string) => void;
  isPinging?: boolean;
  onDragStart: (e: React.DragEvent, index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: (e: React.DragEvent) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  isConnecting?: boolean;
  isDisconnecting?: boolean;
  compact?: boolean;
  canDrag?: boolean;
}

function ConnectToggle({
  active,
  connecting,
  disconnecting,
  onClick,
}: {
  active: boolean;
  connecting?: boolean;
  disconnecting?: boolean;
  onClick: () => void;
}) {
  const busy = connecting || disconnecting;
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        onClick();
      }}
      disabled={busy}
      title={connecting ? 'Connecting…' : disconnecting ? 'Disconnecting…' : active ? 'Disconnect' : 'Connect'}
      aria-label={active ? 'Disconnect' : 'Connect'}
      className={cx(
        'w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 transition-colors duration-150',
        busy && 'bg-warn/10 text-warn',
        !busy && active && 'bg-ok text-[#04130d] hover:bg-danger hover:text-white',
        !busy && !active && 'text-fg-subtle border border-line hover:border-ok/40 hover:text-ok hover:bg-ok/10',
      )}
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" strokeWidth={2.25} />}
    </button>
  );
}

export const ProfileCard: React.FC<ProfileCardProps> = React.memo(
  ({
    connection,
    index,
    isSelected,
    onSelect,
    onConnect,
    onEdit,
    onDelete,
    onResetTraffic,
    onPing,
    isPinging,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    isDragging,
    isDragOver,
    isConnecting,
    isDisconnecting,
    compact = false,
    canDrag = true,
  }) => {
    const { id, active, label, address, port, protocol, tls, flow, network, security, bytesRead, bytesWritten, totalBytes, pingMs } =
      connection;

    const dotState = isConnecting ? 'connecting' : isDisconnecting ? 'disconnecting' : active ? 'connected' : 'idle';
    const draggable = canDrag && !active;

    const actions = (
      <div className="hidden group-hover:flex group-focus-within:flex items-center" onClick={e => e.stopPropagation()}>
        <IconButton icon={RotateCcw} label="Reset traffic statistics" size="xs" tone="warn" onClick={() => onResetTraffic(id)} />
        <IconButton
          icon={Pencil}
          label={active ? 'Disconnect before editing' : 'Edit profile'}
          size="xs"
          tone="accent"
          disabled={active}
          onClick={() => onEdit(id)}
        />
        <IconButton
          icon={Trash2}
          label={active ? 'Disconnect before deleting' : 'Delete profile'}
          size="xs"
          tone="danger"
          disabled={active}
          onClick={() => onDelete(id)}
        />
      </div>
    );

    return (
      <div
        role="option"
        aria-selected={isSelected}
        tabIndex={0}
        onClick={() => onSelect(id)}
        onDoubleClick={() => onConnect(id)}
        onKeyDown={e => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            onConnect(id);
          } else if (e.key === ' ') {
            e.preventDefault();
            onSelect(id);
          }
        }}
        draggable={draggable}
        onDragStart={e => onDragStart(e, index)}
        onDragOver={e => onDragOver(e, index)}
        onDrop={e => onDrop(e, index)}
        onDragEnd={onDragEnd}
        className={cx(
          'group relative flex items-center gap-2.5 rounded-lg border cursor-default select-none outline-none transition-[background-color,border-color,opacity] duration-150',
          'focus-visible:ring-2 focus-visible:ring-accent/50',
          compact ? 'pl-2.5 pr-1.5 py-1' : 'pl-3 pr-2 py-2',
          isDragging && 'opacity-40 border-dashed border-accent/50',
          !isDragging && isDragOver && 'border-accent bg-accent/8',
          !isDragging && !isDragOver && active && 'border-ok/30 bg-ok/[0.06] hover:bg-ok/[0.09]',
          !isDragging && !isDragOver && !active && isSelected && 'border-line-strong bg-hover',
          !isDragging && !isDragOver && !active && !isSelected && 'border-transparent hover:bg-hover/60',
        )}
      >
        {/* Selection indicator */}
        {isSelected && <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-accent-text" aria-hidden />}

        {draggable && (
          <GripVertical
            className="absolute -left-0.5 w-3 h-3 text-fg-subtle opacity-0 group-hover:opacity-60 cursor-grab"
            aria-hidden
          />
        )}

        <StatusDot state={dotState} />

        {compact ? (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={cx('text-xs truncate', active ? 'text-fg font-medium' : 'text-fg')} title={label}>
                {label}
              </span>
              {protocol && (
                <span className="hidden @min-[300px]:inline-flex">
                  <Badge tone={protocolTone(protocol)}>{protocol}</Badge>
                </span>
              )}
            </div>
            <span className="hidden @min-[420px]:inline text-[10px] font-mono tabular text-fg-subtle group-hover:hidden" title="Total traffic">
              {formatBytes(totalBytes ?? bytesRead + bytesWritten)}
            </span>
            {actions}
            <PingChip ms={pingMs} pinging={isPinging} onClick={() => onPing(id)} />
            <ConnectToggle active={active} connecting={isConnecting} disconnecting={isDisconnecting} onClick={() => onConnect(id)} />
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className={cx('text-[13px] truncate', active ? 'text-fg font-semibold' : 'text-fg font-medium')} title={label}>
                  {label}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 min-w-0">
                <span
                  className="text-[11px] font-mono text-fg-subtle truncate min-w-0 shrink"
                  title={address ? `${address}:${port}` : 'Local profile'}
                >
                  {address ? `${address}:${port}` : 'Local profile'}
                </span>
                <div className="hidden @min-[420px]:flex shrink-0">
                  <ProtocolBadges protocol={protocol} tls={tls} flow={flow} network={network} security={security} minimal />
                </div>
              </div>
            </div>

            {/* Meta column: latency on top, traffic (or hover actions) below */}
            <div className="flex flex-col items-end gap-1 shrink-0">
              <PingChip ms={pingMs} pinging={isPinging} onClick={() => onPing(id)} />
              <div className="h-4 flex items-center gap-2 text-[10px] font-mono tabular text-fg-subtle">
                <span className="hidden @min-[340px]:flex items-center gap-0.5 group-hover:hidden group-focus-within:hidden" title="Downloaded">
                  <ArrowDown className="w-2.5 h-2.5 text-down" />
                  {formatBytes(bytesWritten)}
                </span>
                <span className="hidden @min-[340px]:flex items-center gap-0.5 group-hover:hidden group-focus-within:hidden" title="Uploaded">
                  <ArrowUp className="w-2.5 h-2.5 text-up" />
                  {formatBytes(bytesRead)}
                </span>
                <div className="-mr-1">{actions}</div>
              </div>
            </div>

            <ConnectToggle active={active} connecting={isConnecting} disconnecting={isDisconnecting} onClick={() => onConnect(id)} />
          </>
        )}
      </div>
    );
  },
);
