import React from 'react';
import {
  Activity,
  ChevronRight,
  HardDrive,
  LayoutList,
  List,
  Plus,
  Rss,
  RotateCw,
  Search,
  SearchX,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import type { ConnectionDTO, StatsDTO, Subscription } from '../types';
import { ProfileCard } from './ProfileCard';
import { ProfileDetail } from './ProfileDetail';
import { Button, EmptyState, IconButton, Input, cx } from './ui';
import { formatBytes, formatDate, formatRelativeTime, parseSubscriptionUserInfo } from '../utils/formatters';

export interface ProfileGroup {
  id: string;
  title: string;
  type: 'local' | 'subscription';
  subscription?: Subscription;
  items: Array<{ item: ConnectionDTO; globalIndex: number }>;
}

export interface RowCallbacks {
  onSelect: (id: string) => void;
  onConnect: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onResetTraffic: (id: string) => void;
  onPing: (id: string) => void;
  onDragStart: (e: React.DragEvent, index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
}

interface ProfilesViewProps {
  connections: ConnectionDTO[];
  groups: ProfileGroup[];
  selectedConnection: ConnectionDTO | undefined;
  activeStats: StatsDTO | null;
  pings: Record<string, number>;
  pingingIds: Record<string, boolean>;
  isPingingAll: boolean;
  connectingId: string | null;
  disconnectingId: string | null;
  isCompactMode: boolean;
  collapsedGroups: Record<string, boolean>;
  updatingSubIds: Record<string, boolean>;
  draggedIndex: number | null;
  dragOverIndex: number | null;
  query: string;
  onQueryChange: (q: string) => void;
  rowCallbacks: RowCallbacks;
  onToggleCompact: () => void;
  onPingAll: () => void;
  onAdd: () => void;
  onToggleGroup: (id: string) => void;
  onUpdateSubscription: (id: string) => void;
  onDeleteSubscription: (id: string, label: string) => void;
  onCopied: (ok: boolean) => void;
}

function matches(c: ConnectionDTO, q: string) {
  return (
    c.label.toLowerCase().includes(q) ||
    (c.address || '').toLowerCase().includes(q) ||
    (c.protocol || '').toLowerCase().includes(q) ||
    (c.network || '').toLowerCase().includes(q)
  );
}

function SubscriptionMeta({ sub }: { sub: Subscription }) {
  const usage = parseSubscriptionUserInfo(sub.userInfo);
  const pct = usage && usage.total > 0 ? Math.min(100, (usage.used / usage.total) * 100) : null;
  const expired = usage?.expire ? usage.expire * 1000 < Date.now() : false;
  return (
    <div className="pl-[30px] pr-2 pb-1.5 -mt-0.5 flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-fg-subtle tabular">
        <span title={sub.lastUpdated ? new Date(sub.lastUpdated * 1000).toLocaleString() : undefined}>
          Updated {formatRelativeTime(sub.lastUpdated)}
        </span>
        {usage && (usage.used > 0 || usage.total > 0) && (
          <>
            <span aria-hidden>·</span>
            <span>
              {formatBytes(usage.used, 1)}
              {usage.total > 0 && ` of ${formatBytes(usage.total)}`}
            </span>
          </>
        )}
        {usage?.expire ? (
          <>
            <span aria-hidden>·</span>
            <span className={cx(expired && 'text-danger')}>
              {expired ? 'expired' : 'until'} {formatDate(usage.expire)}
            </span>
          </>
        ) : null}
      </div>
      {pct !== null && (
        <div className="h-[3px] rounded-full bg-line overflow-hidden" title={`${pct.toFixed(0)}% of quota used`}>
          <div
            className={cx('h-full rounded-full', pct > 90 ? 'bg-danger' : pct > 70 ? 'bg-warn' : 'bg-accent-text/70')}
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
      )}
    </div>
  );
}

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  connections,
  groups,
  selectedConnection,
  activeStats,
  pings,
  pingingIds,
  isPingingAll,
  connectingId,
  disconnectingId,
  isCompactMode,
  collapsedGroups,
  updatingSubIds,
  draggedIndex,
  dragOverIndex,
  query,
  onQueryChange,
  rowCallbacks,
  onToggleCompact,
  onPingAll,
  onAdd,
  onToggleGroup,
  onUpdateSubscription,
  onDeleteSubscription,
  onCopied,
}) => {
  if (connections.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-sm w-full text-center flex flex-col items-center">
          <div className="relative mb-5">
            <div className="absolute -inset-8 rounded-full bg-[radial-gradient(closest-side,rgb(116_102_242/0.3),transparent)]" aria-hidden />
            <img src="/icon.png" alt="" className="relative w-16 h-16 rounded-2xl object-cover" draggable={false} />
          </div>
          <h2 className="text-base font-semibold text-fg">No profiles yet</h2>
          <p className="text-xs text-fg-muted mt-1.5 leading-relaxed">
            Paste a connection link (VLESS, VMess, Trojan, Shadowsocks, WireGuard), import a <span className="font-mono">.conf</span> file,
            or add a subscription URL.
          </p>
          <Button variant="primary" size="lg" icon={Plus} onClick={onAdd} className="mt-5">
            Add your first profile
          </Button>
        </div>
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const filtering = q.length > 0;
  const visibleGroups = groups
    .map(g => (filtering ? { ...g, items: g.items.filter(({ item }) => matches(item, q)) } : g))
    .filter(g => !filtering || g.items.length > 0);
  const matchCount = visibleGroups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="h-full grid grid-cols-1 md:grid-cols-[minmax(320px,5fr)_minmax(0,7fr)]">
      {/* ---------------- List pane ---------------- */}
      <section aria-label="Profiles" className="flex flex-col min-h-0 md:border-r border-line bg-surface/40">
        <div className="shrink-0 px-3 pt-3 pb-2 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-[13px] font-semibold text-fg">Profiles</h1>
              <span className="text-[11px] font-mono tabular text-fg-subtle">
                {filtering ? `${matchCount}/${connections.length}` : connections.length}
              </span>
            </div>
            <div className="flex items-center gap-0.5">
              <IconButton
                icon={Activity}
                label={isPingingAll ? 'Pinging all profiles…' : 'Ping all profiles'}
                onClick={onPingAll}
                loading={isPingingAll}
                disabled={connections.length === 0}
              />
              <IconButton
                icon={isCompactMode ? LayoutList : List}
                label={isCompactMode ? 'Comfortable view' : 'Compact view'}
                onClick={onToggleCompact}
                active={isCompactMode}
              />
              <Button variant="primary" size="sm" icon={Plus} onClick={onAdd} className="ml-1">
                Add
              </Button>
            </div>
          </div>
          <Input
            value={query}
            onChange={e => onQueryChange(e.target.value)}
            placeholder="Filter by name, host or protocol"
            aria-label="Filter profiles"
            leading={<Search className="w-3.5 h-3.5" />}
            trailing={
              query ? <IconButton icon={X} label="Clear filter" size="xs" onClick={() => onQueryChange('')} /> : undefined
            }
            onKeyDown={e => {
              if (e.key === 'Escape') onQueryChange('');
            }}
          />
        </div>

        <div role="listbox" aria-label="Profiles" className="@container flex-1 min-h-0 overflow-y-auto px-2 pb-4">
          {filtering && matchCount === 0 && (
            <EmptyState icon={SearchX} title="No matching profiles" description={`Nothing matches “${query.trim()}”.`} />
          )}

          {visibleGroups.map(group => {
            const isCollapsed = !filtering && !!collapsedGroups[group.id];
            const isUpdating = !!updatingSubIds[group.id];
            const showHeader = groups.length > 1 || group.type === 'subscription';

            return (
              <div key={group.id} className="mt-1 first:mt-0">
                {showHeader && (
                  <div className="sticky top-0 z-10 bg-surface -mx-2 px-2 pt-1">
                    <div className="group/header flex items-center gap-1 rounded-md">
                      <button
                        type="button"
                        onClick={() => onToggleGroup(group.id)}
                        aria-expanded={!isCollapsed}
                        className="flex items-center gap-2 min-w-0 flex-1 h-8 px-1.5 rounded-md text-left hover:bg-hover/60 transition-colors"
                      >
                        <ChevronRight
                          className={cx('w-3.5 h-3.5 text-fg-subtle shrink-0 transition-transform duration-150', !isCollapsed && 'rotate-90')}
                        />
                        {group.type === 'local' ? (
                          <HardDrive className="w-3.5 h-3.5 text-fg-subtle shrink-0" />
                        ) : (
                          <Rss className="w-3.5 h-3.5 text-warn/80 shrink-0" />
                        )}
                        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-muted truncate">
                          {group.title}
                        </span>
                        <span className="text-[10px] font-mono tabular text-fg-subtle shrink-0">{group.items.length}</span>
                      </button>

                      {group.type === 'subscription' && (
                        <div className="flex items-center shrink-0 opacity-70 group-hover/header:opacity-100 transition-opacity">
                          {group.subscription && (
                            <IconButton
                              icon={RotateCw}
                              label="Refresh subscription"
                              size="xs"
                              tone="accent"
                              onClick={() => onUpdateSubscription(group.id)}
                              disabled={isUpdating}
                              spin={isUpdating}
                            />
                          )}
                          <IconButton
                            icon={Trash2}
                            label="Delete subscription and its profiles"
                            size="xs"
                            tone="danger"
                            onClick={() => onDeleteSubscription(group.id, group.title)}
                          />
                        </div>
                      )}
                    </div>
                    {group.subscription && !isCollapsed && <SubscriptionMeta sub={group.subscription} />}
                  </div>
                )}

                {!isCollapsed && (
                  <div className={cx('flex flex-col', isCompactMode ? 'gap-px' : 'gap-0.5', showHeader && 'mt-0.5')}>
                    {group.items.length === 0 ? (
                      <div className="mx-1 my-1 px-3 py-3 text-center text-[11px] text-fg-subtle rounded-lg border border-dashed border-line">
                        No profiles in this group
                      </div>
                    ) : (
                      group.items.map(({ item, globalIndex }) => {
                        const isCardActive = activeStats?.id === item.id && item.active;
                        const cardItem = {
                          ...(isCardActive
                            ? {
                                ...item,
                                bytesRead: activeStats.bytesRead,
                                bytesWritten: activeStats.bytesWritten,
                                totalBytes: activeStats.totalBytes ?? activeStats.bytesRead + activeStats.bytesWritten,
                              }
                            : item),
                          pingMs: pings[item.id],
                        };

                        return (
                          <ProfileCard
                            key={item.id}
                            connection={cardItem}
                            index={globalIndex}
                            isSelected={selectedConnection?.id === item.id}
                            {...rowCallbacks}
                            isPinging={!!pingingIds[item.id]}
                            isDragging={draggedIndex === globalIndex}
                            isDragOver={dragOverIndex === globalIndex && draggedIndex !== globalIndex}
                            isConnecting={connectingId === item.id}
                            isDisconnecting={disconnectingId === item.id}
                            compact={isCompactMode}
                            canDrag={!filtering}
                          />
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------------- Detail pane ---------------- */}
      <section aria-label="Profile details" className="hidden md:block min-h-0 overflow-y-auto p-5">
        {selectedConnection ? (
          <ProfileDetail
            key={selectedConnection.id}
            connection={selectedConnection}
            activeStats={activeStats}
            pingMs={pings[selectedConnection.id]}
            isPinging={!!pingingIds[selectedConnection.id]}
            isConnecting={connectingId === selectedConnection.id}
            isDisconnecting={disconnectingId === selectedConnection.id}
            onConnect={() => rowCallbacks.onConnect(selectedConnection.id)}
            onPing={() => rowCallbacks.onPing(selectedConnection.id)}
            onEdit={() => rowCallbacks.onEdit(selectedConnection.id)}
            onDelete={() => rowCallbacks.onDelete(selectedConnection.id)}
            onResetTraffic={() => rowCallbacks.onResetTraffic(selectedConnection.id)}
            onCopied={onCopied}
          />
        ) : (
          <EmptyState icon={Server} title="Select a profile" description="Pick a profile on the left to see its details." className="h-full" />
        )}
      </section>
    </div>
  );
};
