import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, FolderOpen, Loader2, AppWindow, ChevronRight } from 'lucide-react';
import { api } from '../api/wails';
import type { InstalledApp } from '../types';
import { Button, EmptyState, IconButton, Input, Modal } from './ui';

interface SelectAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectApp: (app: InstalledApp) => void;
  onBrowseManual: () => void;
  isLaunching?: boolean;
}

export const SelectAppModal: React.FC<SelectAppModalProps> = ({ isOpen, onClose, onSelectApp, onBrowseManual, isLaunching = false }) => {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setSearchQuery('');
    setIsLoading(true);
    api
      .getInstalledApps()
      .then(list => {
        if (!cancelled) setApps(list);
      })
      .catch(err => console.error('Failed to scan installed apps:', err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredApps = useMemo(() => {
    if (!searchQuery.trim()) return apps;
    const q = searchQuery.toLowerCase().trim();
    return apps.filter(
      app =>
        app.name.toLowerCase().includes(q) ||
        app.exePath.toLowerCase().includes(q) ||
        (app.description && app.description.toLowerCase().includes(q)),
    );
  }, [apps, searchQuery]);

  const browse = () => {
    onClose();
    onBrowseManual();
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      locked={isLaunching}
      title="Choose an application"
      description="Pick an installed app or select any executable on disk"
      icon={AppWindow}
      size="lg"
      bodyClassName="p-0 flex flex-col"
      footer={
        <>
          <span className="mr-auto text-[11px] text-fg-subtle tabular">
            {isLoading ? 'Scanning…' : `${filteredApps.length} of ${apps.length} apps`}
          </span>
          <Button variant="ghost" onClick={onClose} disabled={isLaunching}>
            Cancel
          </Button>
          <Button variant="secondary" icon={FolderOpen} onClick={browse} disabled={isLaunching}>
            Choose from disk…
          </Button>
        </>
      }
    >
      <div className="px-5 py-3 border-b border-line shrink-0">
        <Input
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search installed applications"
          aria-label="Search installed applications"
          autoFocus
          leading={<Search className="w-3.5 h-3.5" />}
          trailing={
            searchQuery ? <IconButton icon={X} label="Clear search" size="xs" onClick={() => setSearchQuery('')} /> : undefined
          }
        />
      </div>

      <div className="flex-1 overflow-y-auto p-2 min-h-[260px] max-h-[420px]">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
            <div className="text-xs text-fg-muted">Scanning installed applications…</div>
          </div>
        ) : filteredApps.length === 0 ? (
          <EmptyState
            icon={AppWindow}
            title={searchQuery ? `Nothing matches “${searchQuery}”` : 'No applications detected'}
            description="The app may be installed in a custom location. Choose its executable directly."
            action={
              <Button variant="primary" icon={FolderOpen} onClick={browse}>
                Select executable
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-col gap-px">
            {filteredApps.map(app => (
              <li key={app.exePath}>
                <button
                  type="button"
                  onClick={() => onSelectApp(app)}
                  className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-sunken border border-line flex items-center justify-center text-fg-muted font-semibold text-xs uppercase shrink-0 overflow-hidden">
                    {app.icon ? <img src={app.icon} alt="" className="w-full h-full object-contain p-0.5" /> : app.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-fg truncate">{app.name}</div>
                    <div className="text-[10px] font-mono text-fg-subtle truncate mt-0.5" title={app.exePath}>
                      {app.exePath}
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-fg-subtle group-hover:text-accent-text group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
};
