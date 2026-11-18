/**
 * Development-only mock of the Go bindings so the UI can be previewed in a plain
 * browser (`npm run dev`, then open http://localhost:5173/?mock).
 * This module is only ever loaded behind `import.meta.env.DEV` and is not part
 * of production bundles.
 */
import type { BridgeGroup, BridgeRule, ConnectionDTO, Subscription } from '../types';

type Listener = (data: any) => void;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function makeConn(
  id: string,
  label: string,
  address: string,
  protocol: string,
  extra: Partial<ConnectionDTO> = {},
): ConnectionDTO {
  const security = extra.security ?? 'reality';
  const network = extra.network ?? 'tcp';
  return {
    id,
    label,
    link: `${protocol}://3f1c9a52-1b7e-4a2d-9f0e-6c2b8d4e7a11@${address}:443?security=${security}&type=${network}#${encodeURIComponent(label)}`,
    active: false,
    address,
    port: extra.port ?? '443',
    protocol,
    tls: extra.tls ?? (security === 'tls' ? 'tls' : ''),
    flow: extra.flow ?? (security === 'reality' ? 'xtls-rprx-vision' : ''),
    network,
    security,
    configMap: {
      Protocol: protocol,
      Address: address,
      Port: extra.port ?? '443',
      Security: security,
      Network: network,
      SNI: 'www.microsoft.com',
      TlsFingerprint: 'chrome',
      ID: '3f1c9a52-1b7e-4a2d-9f0e-6c2b8d4e7a11',
      Pbk: 'Zt8x3Lq0vFq3k1t2pR6l8oQe4y7uWmBn0sJcD5aHfGk',
      Sid: '6ba85179e30d4fc2',
    },
    bytesRead: Math.floor(Math.random() * 400e6),
    bytesWritten: Math.floor(Math.random() * 6e9),
    ...extra,
  };
}

export function createDevMock() {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (name: string, data: any) => listeners.get(name)?.forEach(cb => cb(data));

  let connections: ConnectionDTO[] = [
    makeConn('c1', 'Frankfurt · Reality', 'de1.kite.example', 'vless'),
    makeConn('c2', 'Home WireGuard', '203.0.113.42', 'wireguard', { security: '', network: '', flow: '', port: '51820' }),
    makeConn('c3', 'Helsinki gRPC', 'fi.kite.example', 'vless', { network: 'grpc', security: 'tls', flow: '' }),
  ];
  const subs: Subscription[] = [
    {
      id: 'sub-1',
      subId: 'a7Kq92',
      url: 'https://panel.example.net/sub/a7Kq92',
      label: 'Subscription-a7Kq92',
      count: 5,
      lastUpdated: Math.floor(Date.now() / 1000) - 3 * 3600,
      userInfo: 'upload=455727941; download=61743150830; total=214748364800; expire=1798761600',
    },
  ];
  ['🇳🇱 Amsterdam', '🇫🇮 Helsinki', '🇺🇸 New York', '🇯🇵 Tokyo', '🇸🇬 Singapore'].forEach((name, i) => {
    connections.push(
      makeConn(`s${i}`, name, `node${i + 1}.panel.example.net`, i === 3 ? 'trojan' : 'vless', {
        subscriptionId: 'sub-1',
        network: i === 2 ? 'ws' : 'tcp',
        security: i === 3 ? 'tls' : 'reality',
      }),
    );
  });

  let activeId: string | null = null;
  let mode = 'tunnel';
  let compact = false;
  let general = { runOnStartup: true, autoConnectOnStartup: false };
  let tunnel = { deviceIP: '192.18.0.1', dns: '1.1.1.1' };
  let systemProxy = false;
  let groups: BridgeGroup[] = [
    { id: 'group-default', name: 'Default', enabled: true },
    { id: 'group-games', name: 'Games', enabled: false },
  ];
  let rules: BridgeRule[] = [
    { id: 'r1', groupId: 'group-default', pattern: 'firefox', proxyTarget: 'socks5://127.0.0.1:10808', proxyType: 'socks5', enabled: true, description: 'Firefox browser' },
    { id: 'r2', groupId: 'group-default', pattern: 'telegram-desktop', proxyTarget: 'http://127.0.0.1:10809', proxyType: 'http', enabled: true },
    { id: 'r3', groupId: 'group-games', pattern: '^steam.*', proxyTarget: 'socks5://127.0.0.1:10808', proxyType: 'socks5', enabled: true, description: 'Steam client' },
  ];

  const read: number[] = [];
  const written: number[] = [];
  setInterval(() => {
    if (!activeId) return;
    const c = connections.find(x => x.id === activeId);
    if (!c) return;
    const up = Math.random() * 0.08;
    const down = Math.random() * (Math.random() > 0.8 ? 2.4 : 0.7);
    read.push(up);
    written.push(down);
    if (read.length > 60) read.shift();
    if (written.length > 60) written.shift();
    c.bytesRead += up * 1024 * 1024;
    c.bytesWritten += down * 1024 * 1024;
    emit('stats:tick', {
      id: c.id,
      active: true,
      bytesRead: c.bytesRead,
      bytesWritten: c.bytesWritten,
      totalBytes: c.bytesRead + c.bytesWritten,
      uploadSpeed: up * 1024,
      downloadSpeed: down * 1024,
      readHistory: [...read],
      writeHistory: [...written],
    });
  }, 1000);

  const snapshot = () => connections.map(c => ({ ...c, active: c.id === activeId }));

  const app = {
    GetConnections: async () => snapshot(),
    AddConnection: async (label: string, link: string) => {
      const c = makeConn(`c${Date.now()}`, label || 'Server', 'new.example.com', link.split('://')[0] || 'vless');
      connections.push(c);
      return c;
    },
    AddConnectionOrSubscription: async (input: string, label: string) => {
      await sleep(600);
      if (input.startsWith('http')) throw new Error('fetch subscription failed: mock mode cannot fetch subscriptions');
      const c = makeConn(`c${Date.now()}`, label || 'New server', 'new.example.com', input.split('://')[0] || 'vless');
      connections.push(c);
      emit('connections:changed', snapshot());
      return { type: 'connection', connection: c };
    },
    UpdateConnection: async (id: string, label: string, link: string) => {
      connections = connections.map(c => (c.id === id ? { ...c, label, link } : c));
    },
    DeleteConnection: async (id: string) => {
      connections = connections.filter(c => c.id !== id);
    },
    ReorderConnections: async (from: number, to: number) => {
      const [m] = connections.splice(from, 1);
      connections.splice(to, 0, m);
    },
    Connect: async (id: string) => {
      if (activeId === id) return app.Disconnect();
      await sleep(900);
      activeId = id;
      read.length = 0;
      written.length = 0;
      emit('connection:status', { status: 'connected', id, mode });
      setTimeout(() => app.PingConnection(id), 150);
    },
    Disconnect: async () => {
      await sleep(300);
      const prev = activeId;
      activeId = null;
      if (prev) emit('connection:status', { status: 'disconnected', id: prev });
    },
    ClearStuckTun: async () => {
      await sleep(700);
      activeId = null;
    },
    Quit: async () => alert('Quit (mock)'),
    ResetTraffic: async (id: string) => {
      const c = connections.find(x => x.id === id);
      if (c) {
        c.bytesRead = 0;
        c.bytesWritten = 0;
      }
    },
    GetStats: async (id: string) => ({ id, active: false, bytesRead: 0, bytesWritten: 0, uploadSpeed: 0, downloadSpeed: 0, readHistory: [], writeHistory: [] }),
    GetAppInfo: async () => ({ name: 'Kite', version: '1.5.0', repoUrl: 'https://github.com/KiteXRay/desktop', os: 'linux', arch: 'amd64', description: '' }),
    OpenURL: async (url: string) => window.open(url, '_blank'),
    GetClipboardText: async () => 'vless://3f1c9a52-1b7e-4a2d-9f0e-6c2b8d4e7a11@paste.example.com:443?security=reality#Pasted',
    ParseLinkPreview: async (link: string) => {
      const c = connections.find(x => x.link === link);
      return c ? { ...c.configMap, Remark: c.label } : { Protocol: link.split('://')[0] || 'vless' };
    },
    BuildLinkFromConfig: async (cfg: Record<string, string>) =>
      `${(cfg.Protocol || 'vless').toLowerCase()}://${cfg.ID || 'id'}@${cfg.Address || 'host'}:${cfg.Port || '443'}?security=${cfg.Security || 'none'}&type=${cfg.Network || 'tcp'}#${encodeURIComponent(cfg.Remark || '')}`,
    GetTunnelMode: async () => mode,
    SetTunnelMode: async (m: string) => {
      mode = m;
      emit('mode:changed', m);
    },
    GetTunnelSettings: async () => tunnel,
    SetTunnelSettings: async (deviceIP: string, dns: string) => {
      await sleep(300);
      tunnel = { deviceIP, dns };
    },
    GetGeneralSettings: async () => general,
    SetRunOnStartup: async (v: boolean) => {
      await sleep(250);
      general = { ...general, runOnStartup: v };
    },
    SetAutoConnectOnStartup: async (v: boolean) => {
      await sleep(250);
      general = { ...general, autoConnectOnStartup: v };
    },
    GetSubscriptions: async () => subs,
    UpdateSubscription: async () => {
      await sleep(1200);
      subs[0].lastUpdated = Math.floor(Date.now() / 1000);
    },
    DeleteSubscription: async (id: string) => {
      const i = subs.findIndex(s => s.id === id);
      if (i >= 0) subs.splice(i, 1);
      connections = connections.filter(c => c.subscriptionId !== id);
    },
    UpdateAllSubscriptions: async () => {},
    GetBridgeGroups: async () => groups,
    SaveBridgeGroups: async (g: BridgeGroup[]) => {
      groups = g;
    },
    GetBridgeRules: async () => rules,
    SaveBridgeRules: async (r: BridgeRule[]) => {
      rules = r;
    },
    CheckRunningBridgeProcesses: async () => ({ r1: 3 }),
    LaunchBridgeRule: async () => {},
    GetProxyEndpoints: async () => ({
      socks5Host: '127.0.0.1',
      socks5Port: 10808,
      httpHost: '127.0.0.1',
      httpPort: 10809,
      socks5Url: 'socks5://127.0.0.1:10808',
      httpUrl: 'http://127.0.0.1:10809',
    }),
    GetInstalledApps: async () => {
      await sleep(500);
      return [
        { name: 'Firefox', exePath: '/usr/lib/firefox/firefox' },
        { name: 'Telegram Desktop', exePath: '/opt/telegram/Telegram' },
        { name: 'Steam', exePath: '/usr/bin/steam' },
        { name: 'Visual Studio Code', exePath: '/usr/share/code/code' },
      ];
    },
    SelectExecutableDialog: async () => '/usr/bin/curl',
    SetSystemProxy: async (v: boolean) => {
      await sleep(250);
      systemProxy = v;
    },
    GetSystemProxyStatus: async () => systemProxy,
    LaunchAppWithProxy: async () => {},
    CheckForUpdate: async () => ({
      available: true,
      currentVersion: '1.5.0',
      latestVersion: 'v1.6.0',
      releaseTitle: 'Kite 1.6.0',
      releaseNotes:
        '## Highlights\n\n- New interface\n- Faster subscription refresh\n- **Fixed** reconnect after sleep on Wi-Fi changes\n\n<img src=x onerror="alert(\'xss\')">\n\n[Changelog](https://github.com/KiteXRay/desktop/releases)',
      releaseUrl: 'https://github.com/KiteXRay/desktop/releases/tag/v1.6.0',
      assetUrl: 'https://github.com/KiteXRay/desktop/releases/download/v1.6.0/kite.deb',
      assetName: 'kite.deb',
      assetSize: 24e6,
    }),
    InstallUpdate: async () => {
      for (let p = 0; p <= 100; p += 10) {
        emit('update:progress', { status: 'downloading', percentage: p, downloaded: p * 240000, total: 24e6 });
        await sleep(250);
      }
      emit('update:progress', { status: 'error', percentage: 0, downloaded: 0, total: 0, error: 'mock: install not supported' });
    },
    CancelUpdate: async () => {},
    CheckNetworkPrivileges: async () => ({ hasPrivileges: true, os: 'linux', exePath: '/opt/kite/kite-tunnel', command: '' }),
    GrantNetworkPrivileges: async () => true,
    PingConnection: async (id: string) => {
      await sleep(400 + Math.random() * 900);
      const ms = Math.random() > 0.85 ? -1 : Math.round(40 + Math.random() * 280);
      emit('ping:result', { id, pingMs: ms });
      return ms;
    },
    PingAll: async () => {
      const res: Record<string, number> = {};
      for (const c of connections) {
        emit('ping:start', c.id);
        res[c.id] = await app.PingConnection(c.id);
      }
      return res;
    },
    GetCompactMode: async () => compact,
    SetCompactMode: async (v: boolean) => {
      compact = v;
    },
    ToggleWindow: async () => {},
    SaveWindowGeometry: async () => {},
    NotifyWindowVisibility: async () => {},
  };

  const on = (name: string, cb: Listener) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)!.add(cb);
    return () => listeners.get(name)?.delete(cb);
  };

  return { app, on };
}
