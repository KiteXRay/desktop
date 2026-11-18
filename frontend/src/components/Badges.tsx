import React from 'react';
import { Badge } from './ui';

interface ProtocolBadgeProps {
  protocol?: string;
  tls?: string;
  flow?: string;
  network?: string;
  security?: string;
  /** Show only the most important badges (protocol + security). */
  minimal?: boolean;
}

export function protocolTone(protocol?: string): 'ok' | 'accent' | 'down' {
  const p = (protocol || '').toLowerCase();
  if (p === 'wireguard') return 'ok';
  if (p === 'awg' || p === 'amneziawg') return 'down';
  return 'accent';
}

export const ProtocolBadges: React.FC<ProtocolBadgeProps> = ({ protocol, tls, flow, network, security, minimal = false }) => {
  const sec = (security || '').toLowerCase();
  const tlsVal = (tls || '').toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-1 min-w-0">
      {protocol && <Badge tone={protocolTone(protocol)}>{protocol}</Badge>}
      {sec === 'reality' && <Badge tone="ok">Reality</Badge>}
      {tlsVal === 'tls' && sec !== 'reality' && <Badge tone="down">TLS</Badge>}
      {tlsVal === 'none' && !security && <Badge tone="danger">No TLS</Badge>}
      {!minimal && network && <Badge>{network}</Badge>}
      {!minimal && flow && (
        <Badge mono className="max-w-[140px] truncate" title={flow}>
          {flow}
        </Badge>
      )}
    </div>
  );
};
