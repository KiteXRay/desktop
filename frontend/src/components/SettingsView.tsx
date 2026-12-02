import React, { useState, useEffect } from 'react';
import { Globe, Network, Layers, RotateCcw, Terminal, ShieldCheck, Sliders, Power, Zap, Save } from 'lucide-react';
import { api } from '../api/wails';
import type { ProxyEndpointsDTO } from '../types';
import { BridgeView } from './BridgeView';
import { Button, Callout, Card, CopyButton, Eyebrow, Field, Input, Segmented, SectionTitle, Switch, cx } from './ui';

export type SettingsTab = 'general' | 'tunnel' | 'proxy' | 'bridge';

interface SettingsViewProps {
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  onResetTun?: () => Promise<void>;
  isResettingTun?: boolean;
  activeLabel?: string;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'general', label: 'General', icon: Sliders },
  { id: 'tunnel', label: 'Tunnel', icon: Globe },
  { id: 'proxy', label: 'Proxy', icon: Network },
  { id: 'bridge', label: 'Bridge rules', icon: Layers },
];

function SettingRow({
  icon: Icon,
  title,
  description,
  control,
  tone = 'accent',
  on,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  description: React.ReactNode;
  control: React.ReactNode;
  tone?: 'accent' | 'ok';
  on?: boolean;
}) {
  return (
    <div className="flex items-center gap-3.5 px-4 py-3.5">
      <div
        className={cx(
          'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors',
          on
            ? tone === 'ok'
              ? 'bg-ok/10 border-ok/30 text-ok'
              : 'bg-accent/12 border-accent/30 text-accent-text'
            : 'bg-sunken border-line text-fg-subtle',
        )}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-fg">{title}</div>
        <p className="text-xs text-fg-muted mt-0.5 leading-relaxed">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

const isValidIPv4 = (ip: string): boolean => {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every(p => {
    if (!/^\d{1,3}$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
};

const dnsPresets = [
  { label: 'Google', value: '8.8.8.8' },
  { label: 'Cloudflare', value: '1.1.1.1' },
  { label: 'Quad9', value: '9.9.9.9' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({ tab, onTabChange, onResetTun, isResettingTun = false, activeLabel, showToast }) => {
  // General state
  const [runOnStartup, setRunOnStartup] = useState(false);
  const [autoConnectOnStartup, setAutoConnectOnStartup] = useState(false);
  const [generalLoading, setGeneralLoading] = useState<null | 'startup' | 'autoconnect'>(null);

  // Tunnel state
  const [deviceIP, setDeviceIP] = useState('192.18.0.1');
  const [dns, setDNS] = useState('8.8.8.8');
  const [tunnelLoading, setTunnelLoading] = useState(false);
  const [tunnelError, setTunnelError] = useState<string | null>(null);
  const [tunnelSaved, setTunnelSaved] = useState(false);

  // Proxy state
  const [systemProxyEnabled, setSystemProxyEnabled] = useState(false);
  const [proxyLoading, setProxyLoading] = useState(false);
  const [endpoints, setEndpoints] = useState<ProxyEndpointsDTO>({
    socks5Host: '127.0.0.1',
    socks5Port: 10808,
    httpHost: '127.0.0.1',
    httpPort: 10809,
    socks5Url: 'socks5://127.0.0.1:10808',
    httpUrl: 'http://127.0.0.1:10809',
  });
  const [cliShell, setCliShell] = useState<'bash' | 'powershell' | 'cmd'>('bash');

  useEffect(() => {
    api
      .getGeneralSettings()
      .then(settings => {
        setRunOnStartup(settings.runOnStartup);
        setAutoConnectOnStartup(settings.autoConnectOnStartup);
      })
      .catch(err => console.error('Failed to load general settings:', err));

    const unsubGeneral = api.onGeneralSettingsChanged(settings => {
      setRunOnStartup(settings.runOnStartup);
      setAutoConnectOnStartup(settings.autoConnectOnStartup);
    });

    api
      .getTunnelSettings()
      .then(settings => {
        if (settings.deviceIP) setDeviceIP(settings.deviceIP);
        if (settings.dns) setDNS(settings.dns);
      })
      .catch(err => console.error('Failed to load tunnel settings:', err));

    const unsubTunnel = api.onTunnelSettingsChanged(settings => {
      if (settings.deviceIP) setDeviceIP(settings.deviceIP);
      if (settings.dns) setDNS(settings.dns);
    });

    api
      .getSystemProxyStatus()
      .then(status => setSystemProxyEnabled(status))
      .catch(err => console.error('Failed to get proxy status:', err));

    const unsubProxy = api.onProxyStatusChanged(active => setSystemProxyEnabled(!!active));

    api
      .getProxyEndpoints()
      .then(res => setEndpoints(res))
      .catch(err => console.error('Failed to get proxy endpoints:', err));

    return () => {
      unsubGeneral();
      unsubTunnel();
      unsubProxy();
    };
  }, []);

  const handleTunnelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIP = deviceIP.trim();
    const cleanDNS = dns.trim();

    if (!cleanIP) return setTunnelError('Device IP address is required');
    if (!cleanDNS) return setTunnelError('DNS server is required');
    if (!isValidIPv4(cleanIP)) return setTunnelError('Invalid device IP (expected e.g. 192.18.0.1)');
    if (!isValidIPv4(cleanDNS)) return setTunnelError('Invalid DNS address (expected e.g. 8.8.8.8)');

    setTunnelError(null);
    setTunnelLoading(true);
    try {
      await api.setTunnelSettings(cleanIP, cleanDNS);
      setDeviceIP(cleanIP);
      setDNS(cleanDNS);
      setTunnelSaved(true);
      showToast?.('Tunnel adapter settings saved', 'success');
      setTimeout(() => setTunnelSaved(false), 2500);
    } catch (err: any) {
      setTunnelError(err?.message || 'Failed to save tunnel settings');
    } finally {
      setTunnelLoading(false);
    }
  };

  const handleToggleRunOnStartup = async () => {
    if (generalLoading) return;
    const nextState = !runOnStartup;
    setGeneralLoading('startup');
    try {
      await api.setRunOnStartup(nextState);
      setRunOnStartup(nextState);
      showToast?.(nextState ? 'Kite will start when you log in' : 'Start on login disabled', 'success');
    } catch (err: any) {
      showToast?.(`Failed to update startup setting: ${err?.message || err}`, 'error');
    } finally {
      setGeneralLoading(null);
    }
  };

  const handleToggleAutoConnect = async () => {
    if (generalLoading) return;
    const nextState = !autoConnectOnStartup;
    setGeneralLoading('autoconnect');
    try {
      await api.setAutoConnectOnStartup(nextState);
      setAutoConnectOnStartup(nextState);
      showToast?.(nextState ? 'Autoconnect on launch enabled' : 'Autoconnect on launch disabled', 'success');
    } catch (err: any) {
      showToast?.(`Failed to update autoconnect setting: ${err?.message || err}`, 'error');
    } finally {
      setGeneralLoading(null);
    }
  };

  const handleToggleSystemProxy = async () => {
    const nextState = !systemProxyEnabled;
    setProxyLoading(true);
    try {
      await api.setSystemProxy(nextState);
      setSystemProxyEnabled(nextState);
      showToast?.(nextState ? 'System proxy enabled' : 'System proxy disabled', 'success');
    } catch (err: any) {
      showToast?.(`Failed to toggle system proxy: ${err?.message || err}`, 'error');
    } finally {
      setProxyLoading(false);
    }
  };

  const httpUrl = `http://${endpoints.httpHost}:${endpoints.httpPort}`;
  const socksUrl = `socks5://${endpoints.socks5Host}:${endpoints.socks5Port}`;
  const snippet =
    cliShell === 'bash'
      ? `export http_proxy="${httpUrl}"\nexport https_proxy="${httpUrl}"\nexport all_proxy="${socksUrl}"`
      : cliShell === 'powershell'
        ? `$env:http_proxy="${httpUrl}"\n$env:https_proxy="${httpUrl}"\n$env:all_proxy="${socksUrl}"`
        : `set http_proxy=${httpUrl}\nset https_proxy=${httpUrl}\nset all_proxy=${socksUrl}`;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Header + tabs */}
      <div className="shrink-0 border-b border-line bg-surface/40">
        <div className="max-w-3xl mx-auto px-5 pt-4">
          <h1 className="text-base font-semibold text-fg">Settings</h1>
          <p className="text-xs text-fg-muted mt-0.5">Startup behaviour, routing modes and per-app rules</p>
          <div role="tablist" aria-label="Settings sections" className="flex gap-1 mt-3 -mb-px overflow-x-auto no-scrollbar">
            {TABS.map(t => {
              const selected = t.id === tab;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => onTabChange(t.id)}
                  className={cx(
                    'flex items-center gap-1.5 h-9 px-3 text-xs font-medium border-b-2 transition-colors',
                    selected ? 'border-accent-text text-fg' : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  <Icon className={cx('w-3.5 h-3.5', selected && 'text-accent-text')} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className={cx('mx-auto px-5 py-5 animate-fade-in', tab === 'bridge' ? 'max-w-5xl' : 'max-w-3xl')} key={tab}>
          {/* GENERAL */}
          {tab === 'general' && (
            <Card className="divide-y divide-line">
              <SettingRow
                icon={Power}
                title="Start on login"
                description="Launch Kite in the background when you sign in to your desktop."
                on={runOnStartup}
                control={
                  <Switch
                    label="Start on login"
                    checked={runOnStartup}
                    onChange={handleToggleRunOnStartup}
                    loading={generalLoading === 'startup'}
                    disabled={generalLoading !== null}
                  />
                }
              />
              <SettingRow
                icon={Zap}
                tone="ok"
                title="Connect on launch"
                description={
                  <>
                    Establish the VPN automatically whenever Kite starts{' '}
                    <span className="text-fg-subtle">
                      {activeLabel ? `(target: “${activeLabel}”)` : '(target: last used profile)'}
                    </span>
                  </>
                }
                on={autoConnectOnStartup}
                control={
                  <Switch
                    label="Connect on launch"
                    tone="ok"
                    checked={autoConnectOnStartup}
                    onChange={handleToggleAutoConnect}
                    loading={generalLoading === 'autoconnect'}
                    disabled={generalLoading !== null}
                  />
                }
              />
            </Card>
          )}

          {/* TUNNEL */}
          {tab === 'tunnel' && (
            <div className="flex flex-col gap-4">
              <Card className="p-5">
                <SectionTitle
                  icon={Globe}
                  title="Virtual TUN adapter"
                  description="System Tunnel mode creates a virtual network adapter (TUN / WinTun) and routes all system traffic through the active profile."
                />
                <form onSubmit={handleTunnelSubmit} className="mt-5 flex flex-col gap-4" noValidate>
                  {tunnelError && <Callout tone="danger">{tunnelError}</Callout>}
                  {tunnelSaved && <Callout tone="ok">Settings saved. They apply on the next connection.</Callout>}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="TUN device IP" hint="IPv4 address of the local TUN interface. Default 192.18.0.1">
                      <Input mono value={deviceIP} onChange={e => setDeviceIP(e.target.value)} placeholder="192.18.0.1" />
                    </Field>
                    <Field label="DNS server" hint="Resolver used inside the tunnel">
                      <Input mono value={dns} onChange={e => setDNS(e.target.value)} placeholder="8.8.8.8" />
                    </Field>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Eyebrow className="mr-1">Presets</Eyebrow>
                    {dnsPresets.map(preset => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setDNS(preset.value)}
                        className={cx(
                          'h-6 px-2 rounded-md border text-[11px] transition-colors',
                          dns === preset.value
                            ? 'bg-accent/12 text-accent-text border-accent/35'
                            : 'text-fg-muted border-line hover:border-line-strong hover:text-fg',
                        )}
                      >
                        {preset.label} <span className="font-mono text-fg-subtle">{preset.value}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button type="submit" variant="primary" icon={Save} loading={tunnelLoading}>
                      Save tunnel settings
                    </Button>
                  </div>
                </form>
              </Card>

              {onResetTun && (
                <Card className="p-5 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium text-fg">Reset TUN adapter</div>
                    <p className="text-xs text-fg-muted mt-0.5 leading-relaxed">
                      Disconnects, removes stuck virtual interfaces and restores the routing table. Use it if the network stops
                      working after a crash.
                    </p>
                  </div>
                  <Button variant="secondary" icon={RotateCcw} onClick={onResetTun} loading={isResettingTun}>
                    Reset adapter
                  </Button>
                </Card>
              )}
            </div>
          )}

          {/* PROXY */}
          {tab === 'proxy' && (
            <div className="flex flex-col gap-4">
              <Card>
                <SettingRow
                  icon={ShieldCheck}
                  tone="ok"
                  title="System proxy"
                  description="Registers Kite's local HTTP and SOCKS5 endpoints in the operating system's proxy settings, so browsers and proxy-aware apps use them without a TUN driver."
                  on={systemProxyEnabled}
                  control={
                    <Switch
                      label="System proxy"
                      tone="ok"
                      checked={systemProxyEnabled}
                      onChange={handleToggleSystemProxy}
                      loading={proxyLoading}
                    />
                  }
                />
              </Card>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'HTTP endpoint', value: `${endpoints.httpHost}:${endpoints.httpPort}`, copy: httpUrl },
                  { label: 'SOCKS5 endpoint', value: `${endpoints.socks5Host}:${endpoints.socks5Port}`, copy: socksUrl },
                ].map(ep => (
                  <Card key={ep.label} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Eyebrow>{ep.label}</Eyebrow>
                      <div className="text-[13px] font-mono text-fg mt-0.5 truncate selectable-text">{ep.value}</div>
                    </div>
                    <CopyButton text={ep.copy} label={`Copy ${ep.label}`} iconOnly size="md" />
                  </Card>
                ))}
              </div>

              <Card className="p-4">
                <SectionTitle
                  icon={Terminal}
                  title="Terminal environment"
                  actions={
                    <Segmented
                      size="sm"
                      ariaLabel="Shell"
                      value={cliShell}
                      onChange={setCliShell}
                      options={[
                        { value: 'bash', label: 'Bash/Zsh' },
                        { value: 'powershell', label: 'PowerShell' },
                        { value: 'cmd', label: 'CMD' },
                      ]}
                    />
                  }
                />
                <div className="relative mt-3">
                  <pre className="p-3 pr-12 bg-sunken rounded-lg border border-line font-mono text-[11px] leading-relaxed text-fg overflow-x-auto selectable-text">
                    {snippet}
                  </pre>
                  <div className="absolute top-1.5 right-1.5">
                    <CopyButton text={snippet} label="Copy commands" iconOnly size="md" />
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* BRIDGE */}
          {tab === 'bridge' && <BridgeView />}
        </div>
      </div>
    </div>
  );
};
