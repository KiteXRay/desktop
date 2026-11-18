import React, { useState } from 'react';
import { ShieldAlert, Terminal, RefreshCw, KeyRound } from 'lucide-react';
import { Button, Callout, CopyButton, Eyebrow, Modal } from './ui';

interface PrivilegeModalProps {
  isOpen: boolean;
  command: string;
  os?: string;
  errorMessage?: string;
  onClose: () => void;
  onCheckAgain: () => Promise<boolean>;
  onGrantWithPkexec: () => Promise<boolean>;
}

export const PrivilegeModal: React.FC<PrivilegeModalProps> = ({ isOpen, command, os, onClose, onCheckAgain, onGrantWithPkexec }) => {
  const [isGranting, setIsGranting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);

  const shownCommand =
    command ||
    (os === 'darwin'
      ? 'sudo chown root:wheel /Applications/Kite.app/Contents/MacOS/kite-tunnel && sudo chmod 4755 /Applications/Kite.app/Contents/MacOS/kite-tunnel'
      : 'sudo setcap cap_net_raw,cap_net_admin,cap_net_bind_service+eip /opt/kite/kite-tunnel');

  const handleGrant = async () => {
    setIsGranting(true);
    setGrantError(null);
    try {
      const ok = await onGrantWithPkexec();
      if (ok) {
        onClose();
      } else {
        setGrantError('Failed to grant privileges. Please run the terminal command manually.');
      }
    } catch (err: any) {
      setGrantError(err?.message || 'Authentication cancelled or failed.');
    } finally {
      setIsGranting(false);
    }
  };

  const handleCheck = async () => {
    setIsChecking(true);
    setGrantError(null);
    try {
      const ok = await onCheckAgain();
      if (ok) {
        onClose();
      } else {
        setGrantError('Network privileges are still missing. Make sure the command ran with sudo.');
      }
    } catch (err: any) {
      setGrantError(err?.message || 'Check failed.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      locked={isGranting}
      title="Network privileges required"
      description={
        os === 'darwin'
          ? 'Tunnel and Bridge modes need administrator rights for the tunnel helper.'
          : 'Tunnel and Bridge modes need network capabilities for the tunnel helper.'
      }
      icon={ShieldAlert}
      iconTone="warn"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isGranting} className="mr-auto">
            Dismiss
          </Button>
          <Button variant="secondary" icon={RefreshCw} onClick={handleCheck} loading={isChecking} disabled={isGranting}>
            Check again
          </Button>
          <Button variant="warn" icon={KeyRound} onClick={handleGrant} loading={isGranting} disabled={isChecking}>
            {isGranting ? 'Granting…' : 'Grant privileges'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-fg-muted leading-relaxed">
          Click <span className="text-fg font-medium">Grant privileges</span> to authorise once with your system password, or run
          this command yourself. System Proxy mode works without it.
        </p>
        <div className="rounded-lg border border-line bg-sunken">
          <div className="flex items-center justify-between pl-3 pr-1.5 py-1.5 border-b border-line">
            <span className="flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-fg-subtle" />
              <Eyebrow>Terminal</Eyebrow>
            </span>
            <CopyButton text={shownCommand} label="Copy command" size="xs" />
          </div>
          <div className="px-3 py-2.5 font-mono text-[11px] text-warn/90 break-all leading-relaxed selectable-text">{shownCommand}</div>
        </div>
        {grantError && <Callout tone="danger">{grantError}</Callout>}
      </div>
    </Modal>
  );
};
