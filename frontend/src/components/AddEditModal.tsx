import React, { useState, useEffect, useRef } from 'react';
import {
  Clipboard,
  Link as LinkIcon,
  Rss,
  AlertCircle,
  Sliders,
  Code,
  Server,
  Lock,
  Wifi,
  Shield,
  ShieldCheck,
  Eye,
  EyeOff,
  Plus,
  FileUp,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/wails';
import type { ConnectionDTO } from '../types';
import { Badge, Button, Callout, CopyButton, Eyebrow, Field, Input, Modal, Segmented, Select, Textarea, cx } from './ui';

interface AddEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editItem?: ConnectionDTO | null;
}

export const AddEditModal: React.FC<AddEditModalProps> = ({ isOpen, onClose, onSuccess, editItem }) => {
  if (!isOpen) return null;

  return editItem ? (
    <EditProfileModalView editItem={editItem} onClose={onClose} onSuccess={onSuccess} />
  ) : (
    <AddProfileModalView onClose={onClose} onSuccess={onSuccess} />
  );
};

/* ================================================================== */
/* 1. Add profile / subscription                                      */
/* ================================================================== */

interface AddProfileModalViewProps {
  onClose: () => void;
  onSuccess: () => void;
}

const AddProfileModalView: React.FC<AddProfileModalViewProps> = ({ onClose, onSuccess }) => {
  const [inputLink, setInputLink] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);

  const trimmed = inputLink.trim();
  const isConf = /\[interface\]/i.test(trimmed) && /\[peer\]/i.test(trimmed);
  const isSubscription = !isConf && (trimmed.startsWith('http://') || trimmed.startsWith('https://'));
  const isConnection = /^(vless|vmess|ss|trojan|tuic|hysteria2?|wireguard|awg):\/\//i.test(trimmed) || isConf;
  const isInsecureSubscription = isSubscription && trimmed.startsWith('http://');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      const content = event.target?.result as string;
      if (content) {
        setInputLink(content.trim());
        setError(null);
        if (!customLabel.trim()) {
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          if (baseName) setCustomLabel(baseName);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePaste = async () => {
    try {
      const text = await api.getClipboardText();
      if (text) {
        setInputLink(text.trim());
        setError(null);
      }
    } catch {
      // clipboard unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) {
      setError('Please enter a connection link or subscription URL');
      return;
    }

    setError(null);
    setLoading(true);
    setSuccessInfo(null);

    try {
      const res = await api.addConnectionOrSubscription(trimmed, customLabel.trim());
      if (res.type === 'subscription') {
        setSuccessInfo(`Imported subscription “${res.label || 'Subscription'}” with ${res.count || 0} server(s).`);
        closeTimer.current = window.setTimeout(() => {
          onSuccess();
          onClose();
        }, 1200);
      } else {
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || err?.toString() || 'Failed to import. Please check your link.');
    } finally {
      setLoading(false);
    }
  };

  let detection: React.ReactNode = null;
  if (trimmed) {
    if (isConf) {
      detection = (
        <Badge tone="ok" caps={false}>
          <Shield className="w-3 h-3" /> WireGuard / AmneziaWG config file
        </Badge>
      );
    } else if (isSubscription) {
      detection = (
        <Badge tone="warn" caps={false}>
          <Rss className="w-3 h-3" /> Subscription · all servers will be imported
        </Badge>
      );
    } else if (isConnection) {
      detection = (
        <Badge tone="accent" caps={false}>
          <LinkIcon className="w-3 h-3" /> {trimmed.split('://')[0].toUpperCase()} link
        </Badge>
      );
    } else {
      detection = (
        <Badge caps={false}>
          <AlertCircle className="w-3 h-3" /> Not recognised yet: use a vless/vmess/ss/trojan/wireguard link, .conf or URL
        </Badge>
      );
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      locked={loading}
      title="Add profile or subscription"
      description="Paste a connection link, a subscription URL, or import a WireGuard .conf file"
      icon={Plus}
      size="lg"
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" icon={isSubscription ? Rss : Plus} loading={loading} disabled={!trimmed || !!successInfo}>
            {loading ? (isSubscription ? 'Importing…' : 'Adding…') : isSubscription ? 'Import subscription' : 'Add profile'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Callout tone="danger">{error}</Callout>}
        {successInfo && <Callout tone="ok">{successInfo}</Callout>}

        <Field
          label="Link, URL or config"
          aside={
            <>
              <input ref={fileInputRef} type="file" accept=".conf,.txt" onChange={handleFileChange} className="hidden" />
              <Button variant="ghost" size="xs" icon={FileUp} onClick={() => fileInputRef.current?.click()} title="Import a WireGuard or AmneziaWG .conf file">
                Open .conf
              </Button>
              <Button variant="ghost" size="xs" icon={Clipboard} onClick={handlePaste}>
                Paste
              </Button>
            </>
          }
        >
          <Textarea
            mono
            value={inputLink}
            onChange={e => setInputLink(e.target.value)}
            placeholder="vless://…  ·  https://provider/sub/…  ·  [Interface] …"
            rows={4}
            autoFocus
            spellCheck={false}
            className="text-[11px]"
          />
          {detection && <div className="flex">{detection}</div>}
        </Field>

        {isInsecureSubscription && (
          <Callout tone="warn" title="Unencrypted subscription URL">
            This subscription is fetched over plain HTTP. Anyone on the network path can read or replace the server list. Prefer an
            https:// link if your provider offers one.
          </Callout>
        )}

        <Field label="Name" aside={<span className="text-[10px] text-fg-subtle">Optional</span>}>
          <Input
            value={customLabel}
            onChange={e => setCustomLabel(e.target.value)}
            placeholder={isSubscription ? 'e.g. My provider' : 'e.g. Frankfurt, Home server'}
          />
        </Field>
      </div>
    </Modal>
  );
};

/* ================================================================== */
/* 2. Edit profile (full parameter form)                              */
/* ================================================================== */

interface EditProfileModalViewProps {
  editItem: ConnectionDTO;
  onClose: () => void;
  onSuccess: () => void;
}

function FormSection({
  icon: Icon,
  title,
  tone = 'default',
  extra,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  tone?: 'default' | 'ok' | 'accent';
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Icon className={cx('w-3.5 h-3.5', tone === 'ok' ? 'text-ok' : tone === 'accent' ? 'text-accent-text' : 'text-fg-subtle')} />
        <Eyebrow className="text-fg-muted">{title}</Eyebrow>
        <div className="flex-1 h-px bg-line" />
        {extra}
      </div>
      {children}
    </section>
  );
}

const EditProfileModalView: React.FC<EditProfileModalViewProps> = ({ editItem, onClose, onSuccess }) => {
  const [activeTab, setActiveTab] = useState<'form' | 'raw'>('form');
  const [label, setLabel] = useState(editItem.label || '');
  const [link, setLink] = useState(editItem.link || '');
  const [params, setParams] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  // Prevent link-building loops
  const isUpdatingFromLinkRef = useRef(false);
  // Latest params (for building links outside of setState updaters)
  const paramsRef = useRef<Record<string, string>>({});
  // Discard out-of-order async link builds
  const buildSeqRef = useRef(0);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    setLabel(editItem.label || '');
    setLink(editItem.link || '');

    const initialMap: Record<string, string> = {
      Protocol: editItem.protocol || 'vless',
      Address: editItem.address || '',
      Port: editItem.port || '',
      Remark: editItem.label || '',
      Security: editItem.security || editItem.tls || 'none',
      Network: editItem.network || 'tcp',
      Flow: editItem.flow || '',
      ...(editItem.configMap || {}),
    };
    setParams(initialMap);
    paramsRef.current = initialMap;

    // Also parse latest from link
    api
      .parseLinkPreview(editItem.link)
      .then(parsed => {
        setParams(prev => ({ ...prev, ...parsed }));
      })
      .catch(() => {});
    setError(null);
  }, [editItem]);

  // Live link parser (raw tab edits → form params)
  useEffect(() => {
    if (isUpdatingFromLinkRef.current) return;
    if (!link.trim()) return;

    const timer = setTimeout(async () => {
      try {
        const parsed = await api.parseLinkPreview(link.trim());
        setParams(prev => ({ ...prev, ...parsed }));
        setError(null);
        setLabel(prevLabel => (!prevLabel && parsed.Remark ? parsed.Remark : prevLabel));
      } catch {
        // Link might be incomplete while typing
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [link]);

  const updateParams = (updates: Record<string, string>) => {
    if (updates.Remark !== undefined) {
      setLabel(updates.Remark);
    }
    const next = { ...paramsRef.current, ...updates };
    paramsRef.current = next;
    setParams(next);

    // Rebuild link from form values; ignore results of superseded builds.
    const seq = ++buildSeqRef.current;
    api
      .buildLinkFromConfig(next)
      .then(generated => {
        if (seq !== buildSeqRef.current || !generated) return;
        isUpdatingFromLinkRef.current = true;
        setLink(generated);
        setTimeout(() => {
          isUpdatingFromLinkRef.current = false;
        }, 50);
      })
      .catch(() => {
        // Incomplete fields while user is typing
      });
  };

  const updateParam = (key: string, val: string) => updateParams({ [key]: val });

  const handlePaste = async () => {
    try {
      const text = await api.getClipboardText();
      if (text) {
        setLink(text.trim());
        const parsed = await api.parseLinkPreview(text.trim());
        setParams(parsed);
        paramsRef.current = parsed;
        if (parsed.Remark) setLabel(parsed.Remark);
        setError(null);
      }
    } catch {
      // clipboard unavailable or unparsable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      let finalLink = link.trim();

      // From the form tab, regenerate the canonical link from form parameters
      if (activeTab === 'form') {
        const payload = { ...paramsRef.current, Remark: label.trim() || paramsRef.current.Remark || '' };
        const built = await api.buildLinkFromConfig(payload);
        if (built) finalLink = built;
      }

      const finalLabel = label.trim() || params.Remark || params.Address || 'Profile';
      if (!finalLink) {
        throw new Error('Connection URL could not be generated. Check required fields (Protocol, Server, Port, ID).');
      }

      await api.updateConnection(editItem.id, finalLabel, finalLink);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || String(err) || 'Failed to save connection');
    } finally {
      setLoading(false);
    }
  };

  const secVal = (params.Security || params.TLS || 'none').toLowerCase();
  const netVal = (params.Network || params.Type || 'tcp').toLowerCase();
  let protoVal = (params.Protocol || 'vless').toLowerCase();
  if (protoVal === 'ss') protoVal = 'shadowsocks';
  const isWireguard = protoVal === 'wireguard' || protoVal === 'awg' || protoVal === 'amneziawg';
  const isAWG = protoVal === 'awg' || protoVal === 'amneziawg';

  const alpnPresets = ['', 'h2,http/1.1', 'h2', 'http/1.1'];
  const alpnIsPreset = alpnPresets.includes(params.ALPN || '');

  // Small helper for the many plain text inputs
  const text = (
    key: string,
    fieldLabel: string,
    placeholder: string,
    opts: { span?: string; mono?: boolean; value?: string; onChange?: (v: string) => void } = {},
  ) => (
    <Field label={fieldLabel} className={opts.span}>
      <Input
        mono={opts.mono !== false}
        value={opts.value !== undefined ? opts.value : params[key] || ''}
        onChange={e => (opts.onChange ? opts.onChange(e.target.value) : updateParam(key, e.target.value))}
        placeholder={placeholder}
        spellCheck={false}
      />
    </Field>
  );

  const secretToggle = (
    <Button variant="ghost" size="xs" icon={showSecret ? EyeOff : Eye} onClick={() => setShowSecret(!showSecret)}>
      {showSecret ? 'Hide' : 'Show'}
    </Button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      locked={loading}
      title={
        <span className="flex items-center gap-2">
          Edit profile <Badge tone="accent">{protoVal}</Badge>
        </span>
      }
      description={activeTab === 'form' ? 'Edit individual protocol parameters' : 'Inspect or paste the raw connection URL'}
      icon={Sliders}
      size="xl"
      headerExtra={
        <div className="hidden sm:block">
          <Segmented
            size="sm"
            ariaLabel="Editor mode"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'form', label: 'Form', icon: Sliders },
              { value: 'raw', label: 'Raw URL', icon: Code },
            ]}
          />
        </div>
      }
      onSubmit={handleSubmit}
      footer={
        <>
          <div className="sm:hidden mr-auto">
            <Segmented
              size="sm"
              ariaLabel="Editor mode"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'form', label: 'Form' },
                { value: 'raw', label: 'Raw' },
              ]}
            />
          </div>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error && <Callout tone="danger">{error}</Callout>}

        {activeTab === 'form' ? (
          <>
            <FormSection icon={Server} title="General">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {text('Remark', 'Display name', 'e.g. Frankfurt, Home server', {
                  span: 'sm:col-span-4',
                  mono: false,
                  value: label,
                  onChange: v => {
                    setLabel(v);
                    updateParam('Remark', v);
                  },
                })}
                <Field label="Protocol" className="sm:col-span-2">
                  <Select mono value={protoVal === 'amneziawg' ? 'awg' : protoVal} onChange={e => updateParam('Protocol', e.target.value)}>
                    <option value="vless">vless</option>
                    <option value="vmess">vmess</option>
                    <option value="trojan">trojan</option>
                    <option value="shadowsocks">shadowsocks</option>
                    <option value="wireguard">wireguard</option>
                    <option value="awg">amneziawg (awg)</option>
                  </Select>
                </Field>
                {text('Port', 'Port', '443', { span: 'sm:col-span-2' })}
                {text('Address', 'Server address', 'vpn.example.com or 203.0.113.10', { span: 'sm:col-span-4' })}
              </div>
            </FormSection>

            {isWireguard && (
              <FormSection
                icon={Shield}
                tone="ok"
                title={isAWG ? 'AmneziaWG interface & peer' : 'WireGuard interface & peer'}
                extra={isAWG ? <Badge tone="ok">AWG 2.0</Badge> : undefined}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Private key" aside={secretToggle} className="sm:col-span-2">
                    <Input
                      mono
                      type={showSecret ? 'text' : 'password'}
                      value={params.SecretKey || params.Secretkey || params.PrivateKey || params.ID || ''}
                      onChange={e =>
                        updateParams({
                          SecretKey: e.target.value,
                          Secretkey: e.target.value,
                          PrivateKey: e.target.value,
                          ID: e.target.value,
                        })
                      }
                      placeholder="Base64 32-byte private key"
                      spellCheck={false}
                    />
                  </Field>
                  {text('PublicKey', 'Peer public key', 'Base64 32-byte server public key', {
                    span: 'sm:col-span-2',
                    value: params.PublicKey || params.Publickey || '',
                    onChange: v => updateParams({ PublicKey: v, Publickey: v }),
                  })}
                  {text('LocalAddress', 'Client IP (CIDR)', '10.0.0.2/32', {
                    value: params.LocalAddress || params.LocalIP || '',
                    onChange: v => updateParams({ LocalAddress: v, LocalIP: v }),
                  })}
                  {text('MTU', 'MTU', '1420', {
                    value: params.MTU || params.Mtu || '1420',
                    onChange: v => updateParams({ MTU: v, Mtu: v }),
                  })}
                  {text('PreSharedKey', 'Pre-shared key (optional)', 'Optional pre-shared key', {
                    value: params.PreSharedKey || params.Presharedkey || '',
                    onChange: v => updateParams({ PreSharedKey: v, Presharedkey: v }),
                  })}
                  {text('AllowedIPs', 'Allowed IPs', '0.0.0.0/0, ::/0', {
                    value: params.AllowedIPs || params.Allowed_ips || '',
                    onChange: v => updateParams({ AllowedIPs: v, Allowed_ips: v }),
                  })}
                  {text('DNS', 'DNS servers', '1.1.1.1, 1.0.0.1', {
                    value: params.DNS || params.Dns || '',
                    onChange: v => updateParams({ DNS: v, Dns: v }),
                  })}
                  {text('PersistentKeepalive', 'Persistent keepalive', '25', {
                    value: params.PersistentKeepalive || params.Keepalive || '',
                    onChange: v => updateParams({ PersistentKeepalive: v, Keepalive: v }),
                  })}
                  {text('Reserved', 'Reserved bytes (optional)', '0,0,0 or base64', { span: 'sm:col-span-2' })}
                </div>
              </FormSection>
            )}

            {isAWG && (
              <FormSection icon={Sparkles} tone="accent" title="AmneziaWG obfuscation">
                <div className="flex flex-col gap-4">
                  <div>
                    <Eyebrow>Junk packets</Eyebrow>
                    <div className="grid grid-cols-3 gap-3 mt-1.5">
                      {text('Jc', 'Count (Jc)', '5')}
                      {text('Jmin', 'Min size (Jmin)', '10')}
                      {text('Jmax', 'Max size (Jmax)', '50')}
                    </div>
                  </div>
                  <div>
                    <Eyebrow>Packet paddings</Eyebrow>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-1.5">
                      {text('S1', 'Init (S1)', '125')}
                      {text('S2', 'Response (S2)', '34')}
                      {text('S3', 'Cookie (S3)', '14')}
                      {text('S4', 'Transport (S4)', '8')}
                    </div>
                  </div>
                  <div>
                    <Eyebrow>Magic headers · number or min-max range</Eyebrow>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1.5">
                      {text('H1', 'Init (H1)', '1050280201 or 461798703-1217982642')}
                      {text('H2', 'Response (H2)', '2061389574 or 1925142937-1999846612')}
                      {text('H3', 'Cookie (H3)', '201794519 or 2095634297-2109695060')}
                      {text('H4', 'Transport (H4)', '820786197 or 2136986792-2141306962')}
                    </div>
                  </div>
                  <div>
                    <Eyebrow>Obfuscation chains</Eyebrow>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1.5">
                      {text('I1', 'Init chain (I1)', '<r 2><b 0x8580…>', { span: 'sm:col-span-2' })}
                      {text('I2', 'Chain (I2)', 'Optional <…>')}
                      {text('I3', 'Chain (I3)', 'Optional <…>')}
                      {text('I4', 'Chain (I4)', 'Optional <…>')}
                      {text('I5', 'Chain (I5)', 'Optional <…>')}
                    </div>
                  </div>
                </div>
              </FormSection>
            )}

            {!isWireguard && (
              <>
                <FormSection icon={Lock} title="Authentication & security">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field
                      label={protoVal === 'trojan' || protoVal === 'shadowsocks' ? 'Password' : 'UUID / user ID'}
                      aside={secretToggle}
                      className="sm:col-span-2"
                    >
                      <Input
                        mono
                        type={showSecret ? 'text' : 'password'}
                        value={params.ID || ''}
                        onChange={e => updateParam('ID', e.target.value)}
                        placeholder="UUID or password"
                        spellCheck={false}
                      />
                    </Field>
                    <Field label="Security">
                      <Select mono value={secVal} onChange={e => updateParams({ Security: e.target.value, TLS: e.target.value })}>
                        <option value="none">none (plain)</option>
                        <option value="tls">tls</option>
                        <option value="reality">reality</option>
                      </Select>
                    </Field>
                    <Field label="Flow">
                      <Select mono value={params.Flow || ''} onChange={e => updateParam('Flow', e.target.value)}>
                        <option value="">none</option>
                        <option value="xtls-rprx-vision">xtls-rprx-vision</option>
                        <option value="xtls-rprx-vision-udp443">xtls-rprx-vision-udp443</option>
                      </Select>
                    </Field>
                    {protoVal === 'vmess' &&
                      text('Aid', 'AlterID (aid)', '0', { value: params.Aid ?? '0', onChange: v => updateParam('Aid', v) })}
                    {(protoVal === 'shadowsocks' || protoVal === 'vless' || protoVal === 'vmess') &&
                      text('Encryption', 'Encryption / cipher', protoVal === 'shadowsocks' ? 'aes-256-gcm' : 'none')}
                  </div>
                </FormSection>

                {secVal === 'reality' && (
                  <FormSection icon={Shield} tone="accent" title="REALITY">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {text('Pbk', 'Public key (pbk)', 'Public key', { span: 'sm:col-span-2' })}
                      {text('Sid', 'Short ID (sid)', '0c or empty')}
                      {text('Spx', 'SpiderX path (spx)', '/')}
                    </div>
                  </FormSection>
                )}

                {(secVal === 'tls' || secVal === 'reality') && (
                  <FormSection icon={ShieldCheck} title="TLS handshake">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {text('SNI', 'SNI (server name)', 'www.example.com', { span: 'sm:col-span-2' })}
                      <Field label="Fingerprint (fp)">
                        <Select
                          mono
                          value={params.TlsFingerprint || params.Fp || 'chrome'}
                          onChange={e => updateParams({ TlsFingerprint: e.target.value, Fp: e.target.value })}
                        >
                          {['chrome', 'firefox', 'safari', 'ios', 'android', 'edge', 'random', 'randomized'].map(fp => (
                            <option key={fp} value={fp}>
                              {fp}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="ALPN" className="sm:col-span-3">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Select
                            mono
                            value={alpnIsPreset ? params.ALPN || '' : 'custom'}
                            onChange={e => {
                              if (e.target.value === 'custom') {
                                if (alpnIsPreset) updateParam('ALPN', 'h3');
                              } else {
                                updateParam('ALPN', e.target.value);
                              }
                            }}
                          >
                            <option value="">default</option>
                            <option value="h2,http/1.1">h2,http/1.1</option>
                            <option value="h2">h2</option>
                            <option value="http/1.1">http/1.1</option>
                            <option value="custom">custom…</option>
                          </Select>
                          {!alpnIsPreset && (
                            <Input
                              mono
                              value={params.ALPN || ''}
                              onChange={e => updateParam('ALPN', e.target.value)}
                              placeholder="Custom ALPN, e.g. h3"
                            />
                          )}
                        </div>
                      </Field>
                    </div>
                  </FormSection>
                )}

                <FormSection icon={Wifi} title="Transport">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Network">
                      <Select
                        mono
                        value={netVal === 'websocket' ? 'ws' : netVal}
                        onChange={e => updateParams({ Network: e.target.value, Type: e.target.value })}
                      >
                        <option value="tcp">tcp</option>
                        <option value="ws">websocket</option>
                        <option value="grpc">grpc</option>
                        <option value="httpupgrade">httpupgrade</option>
                        <option value="xhttp">xhttp</option>
                      </Select>
                    </Field>
                    {text('HeaderType', 'Header type', 'none, http')}
                    {text('Host', 'Host', 'Host header')}
                    {text('Path', 'Path', '/ws or /')}
                    {(netVal === 'xhttp' || netVal === 'splithttp') && (
                      <Field label="XHTTP mode" className="sm:col-span-2">
                        <Select mono value={params.Mode || 'auto'} onChange={e => updateParam('Mode', e.target.value)}>
                          <option value="auto">auto</option>
                          <option value="packet-up">packet-up</option>
                          <option value="stream-up">stream-up</option>
                          <option value="stream-one">stream-one</option>
                        </Select>
                      </Field>
                    )}
                    {netVal === 'grpc' && text('ServiceName', 'gRPC service name', 'Service name', { span: 'sm:col-span-2' })}
                  </div>
                </FormSection>
              </>
            )}

            {link && (
              <div className="rounded-lg border border-line bg-sunken">
                <div className="flex items-center justify-between pl-3 pr-1.5 py-1.5 border-b border-line">
                  <Eyebrow>Generated link</Eyebrow>
                  <CopyButton text={link} size="xs" />
                </div>
                <div className="px-3 py-2 font-mono text-[10px] leading-relaxed text-fg-muted break-all selectable-text max-h-24 overflow-y-auto">
                  {link}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <Field label="Display name">
              <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Frankfurt, Home WireGuard" />
            </Field>

            <Field
              label="Connection URL"
              aside={
                <Button variant="ghost" size="xs" icon={Clipboard} onClick={handlePaste}>
                  Paste
                </Button>
              }
            >
              <Textarea
                mono
                value={link}
                onChange={e => setLink(e.target.value)}
                rows={5}
                placeholder="vless://…, vmess://…, trojan://…, ss://…"
                spellCheck={false}
                className="text-[11px]"
              />
            </Field>

            {params.Protocol && (
              <div className="rounded-lg border border-line bg-sunken p-3">
                <Eyebrow>Parsed parameters</Eyebrow>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-[11px]">
                  {[
                    ['Protocol', params.Protocol],
                    ['Server', `${params.Address || ''}:${params.Port || ''}`],
                    ['Security', params.Security || params.TLS || 'none'],
                    ['Transport', params.Network || params.Type || 'tcp'],
                    ['SNI', params.SNI],
                    ['Flow', params.Flow],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="flex gap-2 min-w-0">
                        <dt className="text-fg-subtle shrink-0">{k}</dt>
                        <dd className="font-mono text-fg truncate">{v}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
