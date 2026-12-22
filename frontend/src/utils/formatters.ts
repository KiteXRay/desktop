/** `decimals` applies from MB up; smaller units are always whole numbers. */
export function formatBytes(bytes: number, decimals: number = 0): string {
  if (!bytes || bytes <= 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

  let i = Math.floor(Math.log(bytes) / Math.log(k));
  if (i >= sizes.length) i = sizes.length - 1;
  const val = bytes / Math.pow(k, i);

  if (decimals === 0 || i < 2) {
    let rounded = Math.round(val);
    if (rounded >= 1024 && i < sizes.length - 1) {
      rounded = 1;
      i++;
    }
    return `${rounded} ${sizes[i]}`;
  }

  return `${val.toFixed(decimals)} ${sizes[i]}`;
}

export function formatSpeed(kbPerSec: number): string {
  if (!kbPerSec || kbPerSec <= 0) return '0 KB/s';

  if (kbPerSec >= 1024) {
    return `${(kbPerSec / 1024).toFixed(2)} MB/s`;
  }
  return `${kbPerSec.toFixed(1)} KB/s`;
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" from a unix timestamp in seconds. */
export function formatRelativeTime(unixSeconds: number): string {
  if (!unixSeconds) return 'never';
  const diff = Math.max(0, Date.now() / 1000 - unixSeconds);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}

export interface SubscriptionUsage {
  used: number;
  total: number;
  expire: number;
}

/**
 * Parses the standard `Subscription-Userinfo` header value:
 * "upload=123; download=456; total=789; expire=1700000000".
 * Returns null when nothing useful is present.
 */
export function parseSubscriptionUserInfo(raw?: string): SubscriptionUsage | null {
  if (!raw) return null;
  const values: Record<string, number> = {};
  for (const part of raw.split(/[;,]/)) {
    const [k, v] = part.split('=').map(s => s?.trim());
    if (!k || v === undefined) continue;
    const n = Number(v);
    if (Number.isFinite(n)) values[k.toLowerCase()] = n;
  }
  const used = (values.upload || 0) + (values.download || 0);
  const total = values.total || 0;
  const expire = values.expire || 0;
  if (!used && !total && !expire) return null;
  return { used, total, expire };
}

export function formatDate(unixSeconds: number): string {
  try {
    return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export type PingTone = 'idle' | 'ok' | 'warn' | 'bad';

export function pingTone(ms: number | undefined): PingTone {
  if (ms === undefined || ms === 0) return 'idle';
  if (ms < 0) return 'bad';
  if (ms < 120) return 'ok';
  if (ms < 250) return 'warn';
  return 'bad';
}

export function pingLabel(ms: number | undefined): string {
  if (ms === undefined || ms === 0) return '—';
  if (ms < 0) return 'Timeout';
  return `${ms} ms`;
}
