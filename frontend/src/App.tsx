import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from './api/wails';
import type { ConnectionDTO, TunnelMode, ReleaseInfo, UpdateProgress, NetworkPrivilegesDTO, Subscription } from './types';
import { AddEditModal } from './components/AddEditModal';
import { UpdateModal } from './components/UpdateModal';
import { PrivilegeModal } from './components/PrivilegeModal';
import { AboutView } from './components/AboutView';
import { SettingsView, type SettingsTab } from './components/SettingsView';
import { ProfilesView, type ProfileGroup } from './components/ProfilesView';
import { ConnectionBar, NavRail, type AppView } from './components/Shell';
import { ConfirmDialog, Toast, type ToastType } from './components/ui';
import { useConnections } from './hooks/useConnections';

type ConfirmState =
  | { kind: 'profile'; id: string; label: string }
  | { kind: 'subscription'; id: string; label: string }
  | null;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable – preference simply isn't persisted
  }
}

function normalizeTunnelMode(mode: string): TunnelMode {
  if (mode === 'proxy' || mode === 'bridge' || mode === 'tunnel') return mode;
  if (mode === 'per_app') return 'bridge';
  return 'tunnel';
}

function getSubscriptionGroupName(sub: Subscription): string {
  if (sub.subId) {
    return `Subscription-${sub.subId}`;
  }
  if (sub.label && sub.label.startsWith('Subscription-')) {
    return sub.label;
  }
  const match = sub.url?.match(/\/(?:sub|clash|subscription|subscribe)\/([a-zA-Z0-9_-]+)/i);
  if (match && match[1]) {
    return `Subscription-${match[1]}`;
  }
  try {
    const urlObj = new URL(sub.url);
    const token = urlObj.searchParams.get('token') || urlObj.searchParams.get('subid') || urlObj.searchParams.get('id');
    if (token) {
      return `Subscription-${token}`;
    }
  } catch {
    // not a URL
  }
  return sub.label || `Subscription-${sub.id.replace(/^sub-/, '')}`;
}

export function App() {
  /* ---------------------------------------------------------------- */
  /* Toast                                                             */
  /* ---------------------------------------------------------------- */
  const [toast, setToast] = useState<{ message: string; type: ToastType; key: number } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, key: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), type === 'error' ? 6000 : 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /* ---------------------------------------------------------------- */
  /* Connections                                                       */
  /* ---------------------------------------------------------------- */
  const {
    connections,
    setSelectedId,
    activeStats,
    setActiveStats,
    connectingId,
    disconnectingId,
    activeConnection,
    selectedConnection,
    loadConnections,
    handleConnect,
    handleDisconnect,
    handleDelete,
    handleResetTraffic,
    handleReorder,
  } = useConnections({ showToast });

  const [view, setView] = useState<AppView>('profiles');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [isCompactMode, setIsCompactMode] = useState<boolean>(() => readStorage('kite_compact_mode') === 'true');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editItem, setEditItem] = useState<ConnectionDTO | null>(null);
  const [tunnelMode, setTunnelMode] = useState<TunnelMode>('tunnel');
  const [isClearingTun, setIsClearingTun] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [updateInfo, setUpdateInfo] = useState<ReleaseInfo | null>(null);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const [lastActiveId, setLastActiveId] = useState<string | null>(() => readStorage('kite_last_active_id'));
  const [privilegeInfo, setPrivilegeInfo] = useState<NetworkPrivilegesDTO | null>(null);
  const [isPrivilegeModalOpen, setIsPrivilegeModalOpen] = useState(false);
  const [pings, setPings] = useState<Record<string, number>>({});
  const [pingingIds, setPingingIds] = useState<Record<string, boolean>>({});
  const [isPingingAll, setIsPingingAll] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [updatingSubIds, setUpdatingSubIds] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [query, setQuery] = useState('');

  const loadSubscriptions = useCallback(async () => {
    try {
      const subs = await api.getSubscriptions();
      setSubscriptions(subs || []);
    } catch (err) {
      console.debug('Failed to load subscriptions:', err);
    }
  }, []);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions, connections]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      api.notifyWindowVisibility(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    api
      .getCompactMode()
      .then(val => {
        setIsCompactMode(val);
        writeStorage('kite_compact_mode', String(val));
      })
      .catch(() => {});

    const unsubCompact = api.onCompactModeChanged(val => {
      setIsCompactMode(val);
      writeStorage('kite_compact_mode', String(val));
    });

    return () => {
      unsubCompact();
    };
  }, []);

  const handleToggleCompactMode = async () => {
    const next = !isCompactMode;
    setIsCompactMode(next);
    writeStorage('kite_compact_mode', String(next));
    try {
      await api.setCompactMode(next);
    } catch (err) {
      console.error('Failed to save compact mode:', err);
    }
  };

  const toggleGroupCollapse = useCallback((groupId: string) => {
    setCollapsedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
  }, []);

  const handleUpdateSubscription = async (subId: string) => {
    setUpdatingSubIds(prev => ({ ...prev, [subId]: true }));
    try {
      await api.updateSubscription(subId);
      await loadConnections();
      await loadSubscriptions();
      showToast('Subscription updated', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update subscription', 'error');
    } finally {
      setUpdatingSubIds(prev => ({ ...prev, [subId]: false }));
    }
  };

  const deleteSubscription = async (subId: string, subLabel: string) => {
    try {
      await api.deleteSubscription(subId);
      await loadConnections();
      await loadSubscriptions();
      showToast(`Subscription "${subLabel}" deleted`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete subscription', 'error');
    }
  };

  const groups = useMemo<ProfileGroup[]>(() => {
    const result: ProfileGroup[] = [];

    // 1. Local group (items without subscriptionId)
    const localItems: ProfileGroup['items'] = [];
    connections.forEach((item, idx) => {
      if (!item.subscriptionId) {
        localItems.push({ item, globalIndex: idx });
      }
    });

    if (localItems.length > 0 || subscriptions.length === 0) {
      result.push({ id: 'local', title: 'Local', type: 'local', items: localItems });
    }

    // 2. Subscription groups
    subscriptions.forEach(sub => {
      const subItems: ProfileGroup['items'] = [];
      connections.forEach((item, idx) => {
        if (item.subscriptionId === sub.id) {
          subItems.push({ item, globalIndex: idx });
        }
      });
      result.push({
        id: sub.id,
        title: getSubscriptionGroupName(sub),
        type: 'subscription',
        subscription: sub,
        items: subItems,
      });
    });

    // 3. Catch-all for any orphaned subscription items
    const knownSubIds = new Set(subscriptions.map(s => s.id));
    const orphanItems: ProfileGroup['items'] = [];
    connections.forEach((item, idx) => {
      if (item.subscriptionId && !knownSubIds.has(item.subscriptionId)) {
        orphanItems.push({ item, globalIndex: idx });
      }
    });
    if (orphanItems.length > 0) {
      result.push({ id: 'other-subscriptions', title: 'Other subscriptions', type: 'subscription', items: orphanItems });
    }

    return result;
  }, [connections, subscriptions]);

  /* ---------------------------------------------------------------- */
  /* Backend events                                                    */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    // Check network privileges on startup
    api
      .checkNetworkPrivileges()
      .then(info => {
        if (info && !info.hasPrivileges) {
          setPrivilegeInfo(info);
          setIsPrivilegeModalOpen(true);
        }
      })
      .catch(() => {});

    // Listen for runtime privilege errors
    const unsubPrivs = api.onNetworkPrivilegesRequired(data => {
      setPrivilegeInfo(prev => ({
        hasPrivileges: false,
        os: prev?.os || 'linux',
        exePath: prev?.exePath || '',
        command: data.command,
        error: data.error,
      }));
      setIsPrivilegeModalOpen(true);
    });

    const unsubProgress = api.onUpdateProgress(prog => {
      setUpdateProgress(prog);
    });

    const unsubPing = api.onPingResult(res => {
      setPings(prev => ({ ...prev, [res.id]: res.pingMs }));
      setPingingIds(prev => ({ ...prev, [res.id]: false }));
    });

    const unsubPingStart = api.onPingStart(id => {
      setPingingIds(prev => ({ ...prev, [id]: true }));
    });

    const unsubStatus = api.onConnectionStatus(event => {
      if (event.status === 'connected' && event.id) {
        setPingingIds(prev => ({ ...prev, [event.id]: true }));
      }
    });

    const timer = setTimeout(async () => {
      try {
        const info = await api.checkForUpdate();
        if (info && info.available) {
          setUpdateInfo(info);
          const skipped = readStorage('kite_skipped_update_version');
          const snoozedUntil = Number(readStorage('kite_snoozed_update_until') || 0);
          if (skipped === info.latestVersion) return;
          if (Date.now() < snoozedUntil) return;
          setIsUpdateModalOpen(true);
        }
      } catch (err) {
        console.debug('Background update check:', err);
      }
    }, 2000);

    api
      .getTunnelMode()
      .then(mode => setTunnelMode(normalizeTunnelMode(mode)))
      .catch(() => {});

    const unsubMode = api.onModeChanged(mode => {
      setTunnelMode(normalizeTunnelMode(mode));
    });

    return () => {
      unsubPrivs();
      unsubProgress();
      unsubPing();
      unsubPingStart();
      unsubStatus();
      unsubMode();
      clearTimeout(timer);
    };
  }, []);

  const handleCheckPrivilegesAgain = async (): Promise<boolean> => {
    const info = await api.checkNetworkPrivileges();
    if (info && info.hasPrivileges) {
      setPrivilegeInfo(info);
      showToast('Network privileges verified', 'success');
      return true;
    }
    return false;
  };

  const handleGrantWithPkexec = async (): Promise<boolean> => {
    const ok = await api.grantNetworkPrivileges();
    if (ok) {
      const info = await api.checkNetworkPrivileges();
      setPrivilegeInfo(info);
      showToast('Network privileges granted', 'success');
      return true;
    }
    return false;
  };

  const handleInstallUpdate = async (assetUrl: string, releaseUrl: string) => {
    try {
      await api.installUpdate(assetUrl, releaseUrl);
    } catch (err: any) {
      showToast(`Update error: ${err?.message || err}`, 'error');
    }
  };

  const handleCancelUpdate = async () => {
    try {
      await api.cancelUpdate();
      setUpdateProgress(null);
      showToast('Update download cancelled', 'info');
    } catch (err: any) {
      console.error('Failed to cancel update:', err);
    }
  };

  const handleSnoozeUpdate = () => {
    writeStorage('kite_snoozed_update_until', String(Date.now() + 24 * 60 * 60 * 1000));
    setIsUpdateModalOpen(false);
    showToast('Update reminder snoozed for 24 hours', 'info');
  };

  const handleSkipVersion = (version: string) => {
    writeStorage('kite_skipped_update_version', version);
    setIsUpdateModalOpen(false);
    showToast(`Skipped version ${version}`, 'info');
  };

  useEffect(() => {
    if (activeConnection?.id) {
      setLastActiveId(activeConnection.id);
      writeStorage('kite_last_active_id', activeConnection.id);
    }
  }, [activeConnection?.id]);

  const targetConnection = selectedConnection || connections.find(c => c.id === lastActiveId) || connections[0] || null;

  const handleModeChange = async (newMode: TunnelMode) => {
    if (tunnelMode === newMode) return;
    setTunnelMode(newMode);
    try {
      await api.setTunnelMode(newMode);
      const labels: Record<string, string> = {
        tunnel: 'System Tunnel',
        system: 'System Tunnel',
        proxy: 'System Proxy',
        bridge: 'Bridge Rules',
        per_app: 'Bridge Rules',
      };
      showToast(`Switched to ${labels[newMode] || newMode}`, 'info');
    } catch (err: any) {
      showToast(`Failed to switch mode: ${err?.message || err}`, 'error');
    }
  };

  const openAddModal = () => {
    setEditItem(null);
    setIsAddModalOpen(true);
  };

  const handleSmartConnect = () => {
    if (activeConnection) {
      handleDisconnect();
    } else if (targetConnection) {
      handleConnect(targetConnection.id);
    } else {
      openAddModal();
    }
  };

  const handlePing = useCallback(async (id: string) => {
    setPingingIds(prev => ({ ...prev, [id]: true }));
    try {
      const ms = await api.pingConnection(id);
      setPings(prev => ({ ...prev, [id]: ms }));
    } catch (err) {
      console.error('Failed to ping:', err);
      setPings(prev => ({ ...prev, [id]: -1 }));
    } finally {
      setPingingIds(prev => ({ ...prev, [id]: false }));
    }
  }, []);

  const handlePingAll = useCallback(async () => {
    if (isPingingAll || connections.length === 0) return;
    setIsPingingAll(true);
    const ids = connections.map(c => c.id);
    // Mark everything as pending; per-profile ping:result events clear rows as results stream in.
    setPingingIds(prev => {
      const next = { ...prev };
      ids.forEach(id => (next[id] = true));
      return next;
    });

    try {
      const res = await api.pingAll();
      setPings(prev => ({ ...prev, ...res }));
    } catch (err) {
      console.error('Failed to ping all:', err);
      showToast('Failed to ping some profiles', 'error');
    } finally {
      setIsPingingAll(false);
      setPingingIds(prev => {
        const next = { ...prev };
        ids.forEach(id => delete next[id]);
        return next;
      });
    }
  }, [connections, isPingingAll, showToast]);

  const handleClearStuckTun = async () => {
    setIsClearingTun(true);
    try {
      await api.clearStuckTun();
      await loadConnections();
      setActiveStats(null);
      showToast('Stuck TUN interface and routing rules cleared', 'success');
    } catch (err: any) {
      showToast('Failed to clear TUN: ' + (err?.message || String(err)), 'error');
    } finally {
      setIsClearingTun(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Drag & drop reorder                                               */
  /* ---------------------------------------------------------------- */
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));

    const targetItem = connections[index];
    if (targetItem && e.dataTransfer.setDragImage) {
      // Compact custom drag ghost to prevent WebKit HiDPI ballooning
      const ghost = document.createElement('div');
      Object.assign(ghost.style, {
        position: 'fixed',
        top: '-9999px',
        left: '-9999px',
        zIndex: '9999',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '7px 12px',
        background: '#141723',
        border: '1px solid #7466f2',
        borderRadius: '8px',
        color: '#e8eaf4',
        fontSize: '12px',
        fontWeight: '600',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.6)',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        fontFamily: 'system-ui, sans-serif',
      } satisfies Partial<CSSStyleDeclaration>);

      const dot = document.createElement('span');
      Object.assign(dot.style, {
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        backgroundColor: targetItem.active ? '#34d39a' : '#b2a9ff',
      });
      ghost.appendChild(dot);

      const label = document.createElement('span');
      label.textContent = targetItem.label;
      ghost.appendChild(label);

      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 20, 20);

      setTimeout(() => {
        if (document.body.contains(ghost)) {
          document.body.removeChild(ghost);
        }
      }, 0);
    }
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const sourceIndex = draggedIndex;
    setDraggedIndex(null);
    setDragOverIndex(null);

    if (sourceIndex === null || sourceIndex === targetIndex) {
      return;
    }

    await handleReorder(sourceIndex, targetIndex);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  /* ---------------------------------------------------------------- */
  /* Stable row callbacks (keeps memoized rows from re-rendering)      */
  /* ---------------------------------------------------------------- */
  const latest = useRef({
    handleConnect,
    handleResetTraffic,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleDragEnd,
    connections,
  });
  useEffect(() => {
    latest.current = { handleConnect, handleResetTraffic, handleDragStart, handleDragOver, handleDrop, handleDragEnd, connections };
  });

  const rowCallbacks = useMemo(
    () => ({
      onSelect: (id: string) => setSelectedId(id),
      onConnect: (id: string) => latest.current.handleConnect(id),
      onEdit: (id: string) => {
        const item = latest.current.connections.find(c => c.id === id);
        if (!item) return;
        setEditItem(item);
        setIsAddModalOpen(true);
      },
      onDelete: (id: string) => {
        const item = latest.current.connections.find(c => c.id === id);
        if (!item) return;
        setConfirm({ kind: 'profile', id, label: item.label });
      },
      onResetTraffic: (id: string) => latest.current.handleResetTraffic(id),
      onPing: (id: string) => handlePing(id),
      onDragStart: (e: React.DragEvent, index: number) => latest.current.handleDragStart(e, index),
      onDragOver: (e: React.DragEvent, index: number) => latest.current.handleDragOver(e, index),
      onDrop: (e: React.DragEvent, index: number) => latest.current.handleDrop(e, index),
      onDragEnd: () => latest.current.handleDragEnd(),
    }),
    [setSelectedId, handlePing],
  );

  const openSettings = (tab: SettingsTab = 'general') => {
    setSettingsTab(tab);
    setView('settings');
  };

  return (
    <div className="flex h-screen w-screen bg-canvas text-fg font-sans overflow-hidden select-none">
      <NavRail
        view={view}
        onNavigate={v => (v === 'settings' ? openSettings(settingsTab) : setView(v))}
        onQuit={() => api.quit()}
        updateAvailable={!!updateInfo?.available}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <ConnectionBar
          activeConnection={activeConnection}
          targetConnection={targetConnection}
          connectingId={connectingId}
          disconnectingId={disconnectingId}
          connections={connections}
          activeStats={activeStats}
          tunnelMode={tunnelMode}
          onModeChange={handleModeChange}
          onSmartConnect={handleSmartConnect}
        />

        <main className="flex-1 min-h-0 overflow-hidden">
          {view === 'about' && (
            <div className="h-full overflow-y-auto">
              <AboutView
                onResetTun={handleClearStuckTun}
                isResettingTun={isClearingTun}
                updateInfo={updateInfo}
                updateProgress={updateProgress}
                onTriggerUpdate={info => {
                  setUpdateInfo(info);
                  setIsUpdateModalOpen(true);
                }}
              />
            </div>
          )}

          {view === 'settings' && (
            <SettingsView
              tab={settingsTab}
              onTabChange={setSettingsTab}
              onResetTun={handleClearStuckTun}
              isResettingTun={isClearingTun}
              activeLabel={activeConnection?.label}
              showToast={showToast}
            />
          )}

          {view === 'profiles' && (
            <ProfilesView
              connections={connections}
              groups={groups}
              selectedConnection={selectedConnection}
              activeStats={activeStats}
              pings={pings}
              pingingIds={pingingIds}
              isPingingAll={isPingingAll}
              connectingId={connectingId}
              disconnectingId={disconnectingId}
              isCompactMode={isCompactMode}
              collapsedGroups={collapsedGroups}
              updatingSubIds={updatingSubIds}
              draggedIndex={draggedIndex}
              dragOverIndex={dragOverIndex}
              query={query}
              onQueryChange={setQuery}
              rowCallbacks={rowCallbacks}
              onToggleCompact={handleToggleCompactMode}
              onPingAll={handlePingAll}
              onAdd={openAddModal}
              onToggleGroup={toggleGroupCollapse}
              onUpdateSubscription={handleUpdateSubscription}
              onDeleteSubscription={(id, label) => setConfirm({ kind: 'subscription', id, label })}
              onCopied={ok => showToast(ok ? 'Connection link copied to clipboard' : 'Could not access the clipboard', ok ? 'success' : 'error')}
            />
          )}
        </main>
      </div>

      {toast && <Toast key={toast.key} message={toast.message} type={toast.type} onDismiss={() => setToast(null)} />}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.kind === 'subscription' ? 'Delete subscription?' : 'Delete profile?'}
        message={
          confirm?.kind === 'subscription' ? (
            <>
              <span className="text-fg font-medium">“{confirm.label}”</span> and all of its profiles will be removed. You can
              re-import it later from the subscription URL.
            </>
          ) : confirm ? (
            <>
              <span className="text-fg font-medium">“{confirm.label}”</span> will be removed permanently together with its
              traffic statistics.
            </>
          ) : null
        }
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const current = confirm;
          if (!current) return;
          if (current.kind === 'subscription') {
            await deleteSubscription(current.id, current.label);
          } else {
            await handleDelete(current.id);
          }
          setConfirm(null);
        }}
      />

      <AddEditModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditItem(null);
        }}
        onSuccess={() => {
          loadConnections();
          loadSubscriptions();
          showToast(editItem ? 'Profile updated' : 'Profile added', 'success');
        }}
        editItem={editItem}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        updateInfo={updateInfo}
        progress={updateProgress}
        onClose={() => setIsUpdateModalOpen(false)}
        onInstall={handleInstallUpdate}
        onCancel={handleCancelUpdate}
        onSnooze={handleSnoozeUpdate}
        onSkipVersion={handleSkipVersion}
      />

      <PrivilegeModal
        isOpen={isPrivilegeModalOpen}
        command={privilegeInfo?.command || ''}
        os={privilegeInfo?.os}
        errorMessage={privilegeInfo?.error}
        onClose={() => setIsPrivilegeModalOpen(false)}
        onCheckAgain={handleCheckPrivilegesAgain}
        onGrantWithPkexec={handleGrantWithPkexec}
      />
    </div>
  );
}

export default App;
