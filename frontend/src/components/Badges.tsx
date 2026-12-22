import React from 'react';
import { cx } from './ui';

interface ProtocolSummaryProps {
  protocol?: string;
  tls?: string;
  flow?: string;
  network?: string;
  security?: string;
  /** Show only protocol and security. */
  minimal?: boolean;
  className?: string;
}

const PROTOCOL_NAMES: Record<string, string> = {
  vless: 'VLESS',
  vmess: 'VMess',
  trojan: 'Trojan',
  ss: 'Shadowsocks',
  shadowsocks: 'Shadowsocks',
  wireguard: 'WireGuard',
  awg: 'AmneziaWG',
  amneziawg: 'AmneziaWG',
};

const NETWORK_NAMES: Record<string, string> = {
  ws: 'WebSocket',
  grpc: 'gRPC',
};

export function protocolName(protocol?: string): string {
  if (!protocol) return '';
  return PROTOCOL_NAMES[protocol.toLowerCase()] ?? protocol.toUpperCase();
}

/** One quiet line such as "VLESS · Reality · TCP"; only a missing TLS layer is coloured. */
export const ProtocolSummary: React.FC<ProtocolSummaryProps> = ({
  protocol,
  tls,
  flow,
  network,
  security,
  minimal = false,
  className,
}) => {
  const sec = (security || '').toLowerCase();
  const tlsVal = (tls || '').toLowerCase();

  const parts: Array<{ text: string; danger?: boolean }> = [];
  if (protocol) parts.push({ text: protocolName(protocol) });
  if (sec === 'reality') parts.push({ text: 'Reality' });
  else if (tlsVal === 'tls') parts.push({ text: 'TLS' });
  else if (tlsVal === 'none' && !security) parts.push({ text: 'No TLS', danger: true });
  if (!minimal && network) parts.push({ text: NETWORK_NAMES[network.toLowerCase()] ?? network.toUpperCase() });
  if (!minimal && flow) parts.push({ text: flow });
  if (parts.length === 0) return null;

  return (
    <span className={cx('truncate', className)}>
      {parts.map((p, i) => (
        <React.Fragment key={p.text}>
          {i > 0 && ' · '}
          <span className={cx(p.danger && 'text-danger')}>{p.text}</span>
        </React.Fragment>
      ))}
    </span>
  );
};
