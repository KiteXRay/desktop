import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, AppWindow, Layers, Terminal, ChevronRight, Folder, FolderPlus } from 'lucide-react';
import { api } from '../api/wails';
import type { BridgeGroup, BridgeRule, ProxyEndpointsDTO, InstalledApp } from '../types';
import { SelectAppModal } from './SelectAppModal';
import {
  Badge,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  CopyButton,
  EmptyState,
  Eyebrow,
  Field,
  IconButton,
  Input,
  Modal,
  SectionTitle,
  Segmented,
  Switch,
  cx,
} from './ui';

function RunningBadge({ count, label }: { count: number; label: string }) {
  if (count > 0) {
    return (
      <Badge tone="ok" caps={false}>
        <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
        Running · {count}
      </Badge>
    );
  }
  return (
    <Badge caps={false}>
      <span className="w-1.5 h-1.5 rounded-full bg-fg-subtle" />
      {label}
    </Badge>
  );
}

export const BridgeView: React.FC = () => {
  const [groups, setGroups] = useState<BridgeGroup[]>([]);
  const [rules, setRules] = useState<BridgeRule[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [runningCounts, setRunningCounts] = useState<Record<string, number>>({});
  const [endpoints, setEndpoints] = useState<ProxyEndpointsDTO>({
    socks5Host: '127.0.0.1',
    socks5Port: 10808,
    httpHost: '127.0.0.1',
    httpPort: 10809,
    socks5Url: 'socks5://127.0.0.1:10808',
    httpUrl: 'http://127.0.0.1:10809',
  });

  // Modal states
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isSelectAppOpen, setIsSelectAppOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<BridgeGroup | null>(null);

  // Editing states
  const [editingRule, setEditingRule] = useState<BridgeRule | null>(null);
  const [editingGroup, setEditingGroup] = useState<BridgeGroup | null>(null);

  // Rule form state
  const [pattern, setPattern] = useState('');
  const [proxyType, setProxyType] = useState<'socks5' | 'http'>('socks5');
  const [customTarget, setCustomTarget] = useState('');
  const [description, setDescription] = useState('');
  const [ruleGroupId, setRuleGroupId] = useState('');

  // Group form state
  const [groupName, setGroupName] = useState('');

  // Load initial groups, rules and proxy endpoints
  useEffect(() => {
    Promise.all([api.getBridgeGroups(), api.getBridgeRules(), api.getProxyEndpoints()]).then(
      ([loadedGroups, loadedRules, loadedEndpoints]) => {
        setEndpoints(loadedEndpoints);

        let initialGroups = loadedGroups || [];
        if (initialGroups.length === 0) {
          initialGroups = [{ id: 'group-default', name: 'Default', enabled: true }];
          api.saveBridgeGroups(initialGroups);
        }
        setGroups(initialGroups);

        // Normalize rules so that each rule has a valid groupId
        const firstGroupId = initialGroups[0].id;
        let rulesNeedUpdate = false;
        const normalizedRules = (loadedRules || []).map(r => {
          if (!r.groupId || !initialGroups.some(g => g.id === r.groupId)) {
            rulesNeedUpdate = true;
            return { ...r, groupId: firstGroupId };
          }
          return r;
        });

        if (rulesNeedUpdate) {
          api.saveBridgeRules(normalizedRules);
        }
        setRules(normalizedRules);
      },
    );
  }, []);

  // Listen to remote changes
  useEffect(() => {
    const unsubGroups = api.onBridgeGroupsChanged(updated => {
      if (updated && updated.length > 0) setGroups(updated);
    });
    const unsubRules = api.onBridgeRulesChanged(updated => {
      if (updated) setRules(updated);
    });
    return () => {
      unsubGroups();
      unsubRules();
    };
  }, []);

  // Poll running process counts every 3 seconds
  useEffect(() => {
    const checkProcesses = () => {
      api
        .checkRunningBridgeProcesses()
        .then(counts => {
          if (counts) setRunningCounts(counts);
        })
        .catch(() => {});
    };
    checkProcesses();
    const interval = setInterval(checkProcesses, 3000);
    return () => clearInterval(interval);
  }, [rules, groups]);

  const saveGroups = async (updated: BridgeGroup[]) => {
    setGroups(updated);
    await api.saveBridgeGroups(updated);
  };

  const saveRules = async (updated: BridgeRule[]) => {
    setRules(updated);
    await api.saveBridgeRules(updated);
  };

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleToggleGroup = async (groupId: string) => {
    await saveGroups(groups.map(g => (g.id === groupId ? { ...g, enabled: !g.enabled } : g)));
  };

  const handleOpenAddGroupModal = () => {
    setEditingGroup(null);
    setGroupName('');
    setIsGroupModalOpen(true);
  };

  const handleOpenEditGroupModal = (group: BridgeGroup) => {
    setEditingGroup(group);
    setGroupName(group.name);
    setIsGroupModalOpen(true);
  };

  const handleSubmitGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = groupName.trim();
    if (!cleanName) return;

    if (editingGroup) {
      await saveGroups(groups.map(g => (g.id === editingGroup.id ? { ...g, name: cleanName } : g)));
    } else {
      await saveGroups([...groups, { id: 'group-' + Date.now(), name: cleanName, enabled: true }]);
    }

    setIsGroupModalOpen(false);
    setEditingGroup(null);
    setGroupName('');
  };

  const handleConfirmDeleteGroup = async () => {
    if (!groupToDelete) return;
    const targetId = groupToDelete.id;

    const updatedGroups = groups.filter(g => g.id !== targetId);
    const updatedRules = rules.filter(r => r.groupId !== targetId);

    // If all groups were removed, create a fresh Default group
    if (updatedGroups.length === 0) {
      updatedGroups.push({ id: 'group-default', name: 'Default', enabled: true });
    }

    await saveGroups(updatedGroups);
    await saveRules(updatedRules);
    setGroupToDelete(null);
  };

  const handleToggleRule = async (id: string) => {
    await saveRules(rules.map(r => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleDeleteRule = async (id: string) => {
    await saveRules(rules.filter(r => r.id !== id));
  };

  const handleOpenAddModal = (presetGroupId?: string) => {
    setEditingRule(null);
    setPattern('');
    setProxyType('socks5');
    setCustomTarget('');
    setDescription('');
    setRuleGroupId(presetGroupId || (groups.length > 0 ? groups[0].id : ''));
    setIsRuleModalOpen(true);
  };

  const handleOpenEditModal = (rule: BridgeRule) => {
    setEditingRule(rule);
    setPattern(rule.pattern);
    setProxyType(rule.proxyType);
    setRuleGroupId(rule.groupId || (groups.length > 0 ? groups[0].id : ''));
    const isStandardTarget =
      rule.proxyTarget === `socks5://127.0.0.1:${endpoints.socks5Port}` ||
      rule.proxyTarget === `http://127.0.0.1:${endpoints.httpPort}` ||
      rule.proxyTarget === 'socks5://127.0.0.1:10808' ||
      rule.proxyTarget === 'http://127.0.0.1:10809';
    setCustomTarget(isStandardTarget ? '' : rule.proxyTarget);
    setDescription(rule.description || '');
    setIsRuleModalOpen(true);
  };

  const handleSubmitRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPattern = pattern.trim();
    if (!cleanPattern) return;

    let target = customTarget.trim();
    if (!target) {
      target = proxyType === 'http' ? `http://127.0.0.1:${endpoints.httpPort}` : `socks5://127.0.0.1:${endpoints.socks5Port}`;
    }

    const assignedGroupId = ruleGroupId || (groups.length > 0 ? groups[0].id : 'group-default');

    if (editingRule) {
      await saveRules(
        rules.map(r =>
          r.id === editingRule.id
            ? {
                ...r,
                groupId: assignedGroupId,
                pattern: cleanPattern,
                proxyTarget: target,
                proxyType,
                description: description.trim() || undefined,
              }
            : r,
        ),
      );
    } else {
      await saveRules([
        ...rules,
        {
          id: 'rule-' + Date.now(),
          groupId: assignedGroupId,
          pattern: cleanPattern,
          proxyTarget: target,
          proxyType,
          enabled: true,
          description: description.trim() || undefined,
        },
      ]);
    }

    setIsRuleModalOpen(false);
    setEditingRule(null);
  };

  const handleSelectAppForForm = (app: InstalledApp) => {
    const baseName = app.exePath.split(/[\\/]/).pop() || app.name;
    setPattern(baseName);
    if (!description) setDescription(app.name);
    setIsSelectAppOpen(false);
  };

  const handleBrowseManualForForm = async () => {
    try {
      const exe = await api.selectExecutableDialog();
      if (exe) {
        const baseName = exe.split(/[\\/]/).pop() || exe;
        setPattern(baseName);
        if (!description) setDescription(exe);
        setIsSelectAppOpen(false);
      }
    } catch (err: any) {
      console.error('File dialog error:', err);
    }
  };

  const ruleGroupName = groups.find(g => g.id === ruleGroupId)?.name;

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <SectionTitle
          icon={Layers}
          title="Bridge rules"
          description="In Bridge mode only processes matching these rules are routed through the VPN. Patterns accept wildcards (*, ?) or regular expressions."
          actions={
            <Button variant="primary" size="sm" icon={FolderPlus} onClick={handleOpenAddGroupModal}>
              New group
            </Button>
          }
        />
      </Card>

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={Folder}
            title="No rule groups"
            description="Create a group to organise rules for Bridge mode."
            action={
              <Button variant="primary" icon={FolderPlus} onClick={handleOpenAddGroupModal}>
                Create first group
              </Button>
            }
          />
        </Card>
      ) : (
        groups.map(group => {
          const isCollapsed = !!collapsedGroups[group.id];
          const groupRules = rules.filter(r => r.groupId === group.id || (!r.groupId && group.id === groups[0].id));
          const groupRunningCount = groupRules.reduce(
            (acc, r) => (r.enabled && group.enabled ? acc + (runningCounts[r.id] || 0) : acc),
            0,
          );

          return (
            <Card key={group.id} className="overflow-hidden">
              {/* Group header */}
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-b border-line">
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(group.id)}
                  aria-expanded={!isCollapsed}
                  className="flex items-center gap-2 min-w-0 flex-1 h-8 px-1.5 rounded-md text-left hover:bg-hover/60 transition-colors"
                >
                  <ChevronRight
                    className={cx('w-4 h-4 text-fg-subtle shrink-0 transition-transform duration-150', !isCollapsed && 'rotate-90')}
                  />
                  <Folder className={cx('w-4 h-4 shrink-0', group.enabled ? 'text-accent-text' : 'text-fg-subtle')} />
                  <span className={cx('text-[13px] font-medium truncate', group.enabled ? 'text-fg' : 'text-fg-muted')}>
                    {group.name}
                  </span>
                  <span className="text-[11px] font-mono tabular text-fg-subtle shrink-0">
                    {groupRules.length} {groupRules.length === 1 ? 'rule' : 'rules'}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <RunningBadge count={group.enabled ? groupRunningCount : 0} label={group.enabled ? 'Idle' : 'Disabled'} />
                  <div className="w-px h-5 bg-line mx-1" />
                  <Switch
                    size="sm"
                    label={group.enabled ? 'Disable group' : 'Enable group'}
                    checked={group.enabled}
                    onChange={() => handleToggleGroup(group.id)}
                  />
                  <IconButton icon={Pencil} label="Rename group" size="sm" tone="accent" onClick={() => handleOpenEditGroupModal(group)} />
                  <IconButton icon={Trash2} label="Delete group" size="sm" tone="danger" onClick={() => setGroupToDelete(group)} />
                  <Button size="sm" variant="secondary" icon={Plus} onClick={() => handleOpenAddModal(group.id)}>
                    Rule
                  </Button>
                </div>
              </div>

              {!isCollapsed && (
                <div className={cx('transition-opacity', !group.enabled && 'opacity-60')}>
                  {groupRules.length === 0 ? (
                    <div className="py-7 px-4 text-center">
                      <p className="text-xs text-fg-muted">No rules in this group</p>
                      <p className="text-[11px] text-fg-subtle mt-1">Add a rule to route matching applications through the VPN.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-line/70">
                      <div className="hidden md:grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_110px_44px_64px] gap-3 px-4 py-2 bg-sunken/50">
                        <Eyebrow>Process / pattern</Eyebrow>
                        <Eyebrow>Proxy target</Eyebrow>
                        <Eyebrow>Status</Eyebrow>
                        <Eyebrow>On</Eyebrow>
                        <span />
                      </div>
                      {groupRules.map(rule => {
                        const runningCount = runningCounts[rule.id] || 0;
                        const isRunning = group.enabled && rule.enabled && runningCount > 0;
                        return (
                          <div
                            key={rule.id}
                            className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_110px_44px_64px] items-center gap-x-3 gap-y-1.5 px-4 py-2.5 hover:bg-hover/40 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-medium text-fg truncate selectable-text" title={rule.pattern}>
                                {rule.pattern}
                              </div>
                              {rule.description && (
                                <div className="text-[11px] text-fg-subtle truncate" title={rule.description}>
                                  {rule.description}
                                </div>
                              )}
                            </div>
                            <div className="hidden md:flex items-center gap-1.5 min-w-0">
                              <Badge tone={rule.proxyType === 'http' ? 'warn' : 'ok'}>{rule.proxyType}</Badge>
                              <span className="text-[11px] font-mono text-fg-muted truncate" title={rule.proxyTarget}>
                                {rule.proxyTarget}
                              </span>
                            </div>
                            <div className="hidden md:block">
                              <RunningBadge count={isRunning ? runningCount : 0} label={!group.enabled ? 'Group off' : 'Idle'} />
                            </div>
                            <div className="hidden md:block">
                              <Switch
                                size="sm"
                                label={rule.enabled ? 'Disable rule' : 'Enable rule'}
                                checked={rule.enabled}
                                onChange={() => handleToggleRule(rule.id)}
                              />
                            </div>
                            <div className="flex items-center justify-end gap-0.5">
                              <span className="md:hidden mr-1">
                                <Switch
                                  size="sm"
                                  label={rule.enabled ? 'Disable rule' : 'Enable rule'}
                                  checked={rule.enabled}
                                  onChange={() => handleToggleRule(rule.id)}
                                />
                              </span>
                              <IconButton icon={Pencil} label="Edit rule" size="xs" tone="accent" onClick={() => handleOpenEditModal(rule)} />
                              <IconButton icon={Trash2} label="Delete rule" size="xs" tone="danger" onClick={() => handleDeleteRule(rule.id)} />
                            </div>
                            <div className="md:hidden col-span-2 flex items-center gap-1.5 min-w-0">
                              <Badge tone={rule.proxyType === 'http' ? 'warn' : 'ok'}>{rule.proxyType}</Badge>
                              <span className="text-[11px] font-mono text-fg-subtle truncate">{rule.proxyTarget}</span>
                              {isRunning && <RunningBadge count={runningCount} label="" />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })
      )}

      {/* Endpoints */}
      <Card className="p-4">
        <SectionTitle icon={Terminal} title="Local proxy endpoints" className="mb-3" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { label: 'SOCKS5', value: endpoints.socks5Url },
            { label: 'HTTP', value: endpoints.httpUrl },
          ].map(ep => (
            <div key={ep.label} className="flex items-center justify-between gap-2 pl-3 pr-1.5 py-2 rounded-lg bg-sunken border border-line">
              <div className="min-w-0">
                <Eyebrow>{ep.label}</Eyebrow>
                <div className="text-xs font-mono text-fg truncate selectable-text">{ep.value}</div>
              </div>
              <CopyButton text={ep.value} label={`Copy ${ep.label} URL`} iconOnly size="md" />
            </div>
          ))}
        </div>
      </Card>

      {/* Add / edit rule */}
      <Modal
        open={isRuleModalOpen}
        onClose={() => setIsRuleModalOpen(false)}
        title={editingRule ? 'Edit rule' : 'New rule'}
        description={ruleGroupName ? <>Group: <span className="text-accent-text">{ruleGroupName}</span></> : undefined}
        icon={Layers}
        size="md"
        onSubmit={handleSubmitRule}
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsRuleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!pattern.trim()}>
              {editingRule ? 'Save changes' : 'Add rule'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Process pattern" hint="Executable name with wildcards (*, ?) or a regular expression.">
            <div className="flex gap-2">
              <Input
                mono
                value={pattern}
                onChange={e => setPattern(e.target.value)}
                placeholder="e.g. firefox, Discord*.exe, ^steam.*"
                autoFocus
              />
              <Button variant="secondary" icon={AppWindow} onClick={() => setIsSelectAppOpen(true)} title="Browse installed apps or files">
                Browse
              </Button>
            </div>
          </Field>

          <Field label="Proxy protocol">
            <Segmented
              block
              ariaLabel="Proxy protocol"
              value={proxyType}
              onChange={setProxyType}
              options={[
                { value: 'socks5', label: `SOCKS5 · ${endpoints.socks5Port}` },
                { value: 'http', label: `HTTP · ${endpoints.httpPort}` },
              ]}
            />
          </Field>

          <Field label="Custom proxy target" aside={<span className="text-[10px] text-fg-subtle">Optional</span>}>
            <Input
              mono
              value={customTarget}
              onChange={e => setCustomTarget(e.target.value)}
              placeholder={proxyType === 'http' ? `http://127.0.0.1:${endpoints.httpPort}` : `socks5://127.0.0.1:${endpoints.socks5Port}`}
            />
          </Field>

          <Field label="Description or executable path" aside={<span className="text-[10px] text-fg-subtle">Optional</span>}>
            <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. C:\Games\Discovery\Discovery.exe" />
          </Field>
        </div>
      </Modal>

      {/* Add / rename group */}
      <Modal
        open={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        title={editingGroup ? 'Rename group' : 'New rule group'}
        icon={Folder}
        size="sm"
        onSubmit={handleSubmitGroup}
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsGroupModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!groupName.trim()}>
              {editingGroup ? 'Save' : 'Create group'}
            </Button>
          </>
        }
      >
        <Field label="Group name">
          <Input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="e.g. Browsers, Work apps, Games" autoFocus />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!groupToDelete}
        title="Delete rule group?"
        confirmLabel="Delete group"
        message={
          groupToDelete && (
            <div className="flex flex-col gap-3">
              <span>
                <span className="text-fg font-medium">“{groupToDelete.name}”</span> will be removed.
              </span>
              <Callout tone="danger">
                All {rules.filter(r => r.groupId === groupToDelete.id).length} rule(s) inside this group will be deleted as well.
              </Callout>
            </div>
          )
        }
        onCancel={() => setGroupToDelete(null)}
        onConfirm={handleConfirmDeleteGroup}
      />

      <SelectAppModal
        isOpen={isSelectAppOpen}
        onClose={() => setIsSelectAppOpen(false)}
        onSelectApp={handleSelectAppForForm}
        onBrowseManual={handleBrowseManualForForm}
      />
    </div>
  );
};
