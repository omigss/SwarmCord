import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Hash,
  Plus,
  Settings,
  Shield,
  ShieldOff,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { canManageRole, hasPermission, sortRolesByHierarchy } from '../domain/permissions';
import { ROLE_COLOR_SWATCHES, validateRoleName } from '../domain/serverState';
import { ALL_PERMISSIONS, type Permission, type Role, type Server } from '../domain/types';
import { BannerPicker } from './BannerPicker';

interface ServerSettingsModalProps {
  isOpen: boolean;
  initialTab: 'overview' | 'roles' | 'channels' | 'privacy';
  server: Server;
  localPeerId: string;
  onClose: () => void;
  onUpdateServer: (patch: { name?: string; iconUrl?: string; bannerUrl?: string }) => void;
  onUpsertRole: (role: Role) => void;
  onDeleteRole: (roleId: string) => void;
  onReorderRoles: (orderedRoleIds: string[]) => void;
  onDeleteChannel: (channelId: string) => void;
  onUpdateChannelTopic: (channelId: string, topic: string) => void;
  onPanicWipe: () => void;
}

export const ServerSettingsModal: React.FC<ServerSettingsModalProps> = ({
  isOpen,
  initialTab,
  server,
  localPeerId,
  onClose,
  onUpdateServer,
  onUpsertRole,
  onDeleteRole,
  onReorderRoles,
  onDeleteChannel,
  onUpdateChannelTopic,
  onPanicWipe,
}) => {
  const [tab, setTab] = useState<'overview' | 'roles' | 'channels' | 'privacy'>(initialTab);
  const [serverNameDraft, setServerNameDraft] = useState(server.name);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(server.roles[0]?.id || '');
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [roleColorDraft, setRoleColorDraft] = useState('#4F6DF5');
  const [roleHoistDraft, setRoleHoistDraft] = useState(true);
  const [rolePermsDraft, setRolePermsDraft] = useState<Permission[]>([]);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const sortedRoles = sortRolesByHierarchy(server.roles);
  const selectedRole = sortedRoles.find((r) => r.id === selectedRoleId) || sortedRoles[0];

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setServerNameDraft(server.name);
    }
  }, [isOpen, initialTab, server.name]);

  useEffect(() => {
    if (selectedRole) {
      setRoleNameDraft(selectedRole.name);
      setRoleColorDraft(selectedRole.color);
      setRoleHoistDraft(selectedRole.hoist);
      setRolePermsDraft(selectedRole.permissions);
      setRoleError(null);
    }
  }, [selectedRoleId, selectedRole?.id]);

  if (!isOpen) return null;

  const canManageServer = hasPermission(server, localPeerId, 'MANAGE_SERVER');
  const canManageRoles = hasPermission(server, localPeerId, 'MANAGE_ROLES');
  const canManageChannels = hasPermission(server, localPeerId, 'MANAGE_CHANNELS');
  const canEditSelectedRole =
    selectedRole && (selectedRole.isDefault ? server.ownerId === localPeerId || canManageRoles : canManageRole(server, localPeerId, selectedRole));

  const showSaved = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(null), 2000);
  };

  const handleCreateRole = () => {
    if (!canManageRoles) return;
    const maxPos = sortedRoles.reduce((max, r) => (r.isDefault ? max : Math.max(max, r.position)), 10);
    const newRole: Role = {
      id: `role-${Date.now().toString(36)}`,
      name: 'New Role',
      color: '#06B6D4',
      position: Math.min(90, maxPos > 0 ? maxPos - 5 : 30),
      hoist: true,
      permissions: ['SEND_MESSAGES', 'CONNECT_VOICE', 'SPEAK_VOICE'],
    };
    onUpsertRole(newRole);
    setSelectedRoleId(newRole.id);
    showSaved('Role created');
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || !canEditSelectedRole) return;
    const validName = selectedRole.isDefault ? selectedRole.name : validateRoleName(roleNameDraft);
    if (!validName) {
      setRoleError('Role name must be between 1 and 32 characters.');
      return;
    }
    onUpsertRole({
      ...selectedRole,
      name: validName,
      color: roleColorDraft,
      hoist: selectedRole.isDefault ? false : roleHoistDraft,
      permissions: rolePermsDraft,
    });
    showSaved(`Saved "${validName}"`);
  };

  const moveRole = (roleId: string, dir: -1 | 1) => {
    const nonDefault = sortedRoles.filter((r) => !r.isDefault);
    const idx = nonDefault.findIndex((r) => r.id === roleId);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= nonDefault.length) return;
    const reordered = [...nonDefault];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    onReorderRoles(reordered.map((r) => r.id));
  };

  const togglePermission = (perm: Permission) => {
    setRolePermsDraft((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const totalMessages = Object.values(server.messages).reduce((acc, list) => acc + list.length, 0);

  const handleExportSnapshot = () => {
    const blob = new Blob([JSON.stringify(server, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${server.name.toLowerCase().replace(/\s+/g, '-')}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Server Settings and Role Customizer"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="w-full max-w-4xl h-[92dvh] md:h-[82vh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col md:flex-row overflow-hidden">
        {/* Mobile Header & Scrollable Horizontal Nav */}
        <div className="md:hidden shrink-0 bg-[#12151B] border-b border-white/[0.06]">
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <span className="font-display font-semibold text-sm text-white truncate">
              {server.name} · Settings
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Server Settings"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <nav className="px-3 pb-2.5 grid grid-cols-4 gap-1">
            {[
              { id: 'overview', label: 'Overview', icon: Settings },
              { id: 'roles', label: 'Roles', icon: Shield },
              { id: 'channels', label: 'Channels', icon: Hash },
              { id: 'privacy', label: 'Privacy', icon: ShieldOff },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`px-1.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#4F6DF5] text-white'
                      : 'bg-[#1E232E] text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Desktop Left Navigation */}
        <div className="hidden md:flex w-52 shrink-0 bg-[#12151B] border-r border-white/[0.06] p-4 flex-col justify-between">
          <div>
            <div className="px-2.5 mb-3 text-xs font-semibold text-slate-400 truncate">
              {server.name}
            </div>
            <nav className="space-y-1">
              {[
                { id: 'overview', label: 'Overview', icon: Settings },
                { id: 'roles', label: 'Roles', icon: Shield },
                { id: 'channels', label: 'Channels', icon: Hash },
                { id: 'privacy', label: 'Zero-Log Privacy', icon: ShieldOff },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id as typeof tab)}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-[#4F6DF5] text-white'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 px-3 rounded-lg border border-white/[0.08] text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
          >
            Close Settings
          </button>
        </div>

        {/* Right Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="hidden md:flex h-14 px-6 border-b border-white/[0.06] items-center justify-between shrink-0">
            <h2 className="font-display font-semibold text-base text-white capitalize">
              {tab === 'privacy' ? 'Zero-Log Privacy & Memory' : `${tab} Settings`}
            </h2>
            <div className="flex items-center gap-3">
              {savedToast && (
                <span className="text-xs font-medium text-emerald-400">{savedToast}</span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Server Settings"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {savedToast && (
            <div className="md:hidden px-4 py-1.5 bg-emerald-500/15 border-b border-emerald-500/30 text-xs font-medium text-emerald-300 text-center shrink-0">
              {savedToast}
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex flex-col">
            {tab === 'overview' && (
              <div className="max-w-lg space-y-5">
                <div>
                  <label htmlFor="srv-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Server Name
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="srv-name-input"
                      type="text"
                      disabled={!canManageServer}
                      value={serverNameDraft}
                      onChange={(e) => setServerNameDraft(e.target.value)}
                      className="flex-1 min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white disabled:opacity-50"
                    />
                    {canManageServer && (
                      <button
                        type="button"
                        onClick={() => {
                          if (serverNameDraft.trim().length >= 2) {
                            onUpdateServer({ name: serverNameDraft.trim() });
                            showSaved('Server renamed');
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold shrink-0"
                      >
                        Save
                      </button>
                    )}
                  </div>
                </div>

                <BannerPicker
                  label="Server Banner"
                  banner={server.bannerUrl}
                  disabled={!canManageServer}
                  onChangeBanner={(nextBanner) => {
                    onUpdateServer({ bannerUrl: nextBanner });
                    showSaved(nextBanner ? 'Server banner updated' : 'Server banner reset');
                  }}
                />

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Swarm InfoHash (BitTorrent P2P Room ID)
                  </label>
                  <div className="bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs font-mono text-slate-300 break-all">
                    {server.infoHash}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Server Emblem Preset
                  </label>
                  <div className="flex items-center gap-3">
                    {[
                      { label: 'Vault Ring', url: '/src/assets/images/server_emblem_vault_1796401304126.jpg' },
                      { label: 'Obsidian Prism', url: '/src/assets/images/server_emblem_studio_1796401304547.jpg' },
                    ].map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        disabled={!canManageServer}
                        onClick={() => {
                          onUpdateServer({ iconUrl: preset.url });
                          showSaved('Emblem updated');
                        }}
                        className={`p-1.5 rounded-xl border transition-colors ${
                          server.iconUrl === preset.url
                            ? 'border-[#4F6DF5] bg-[#4F6DF5]/10'
                            : 'border-white/[0.08] hover:border-white/[0.2]'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'roles' && (
              <div className="space-y-5 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 md:flex-1 md:min-h-0">
                {/* Role List */}
                <div className="md:col-span-4 flex flex-col max-h-44 md:max-h-none overflow-y-auto md:pr-2 space-y-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Roles ({sortedRoles.length})
                    </span>
                    {canManageRoles && (
                      <button
                        type="button"
                        onClick={handleCreateRole}
                        className="px-2.5 py-1 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-medium flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Role</span>
                      </button>
                    )}
                  </div>

                  <ul className="space-y-1">
                    {sortedRoles.map((role, idx) => {
                      const active = selectedRole?.id === role.id;
                      const nonDefaultCount = sortedRoles.filter((r) => !r.isDefault).length;
                      return (
                        <li key={role.id} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedRoleId(role.id)}
                            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 text-left transition-colors ${
                              active
                                ? 'bg-white/[0.1] text-white'
                                : 'text-slate-300 hover:bg-white/[0.05]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: role.color }}
                            />
                            <span className="truncate">{role.name}</span>
                          </button>

                          {!role.isDefault && canManageRoles && (
                            <div className="flex items-center">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveRole(role.id, -1)}
                                aria-label={`Move ${role.name} up`}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-25"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx >= nonDefaultCount - 1}
                                onClick={() => moveRole(role.id, 1)}
                                aria-label={`Move ${role.name} down`}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-25"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Role Editor */}
                {selectedRole && (
                  <form onSubmit={handleSaveRole} className="md:col-span-8 md:overflow-y-auto md:pr-2 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="role-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Role Name
                        </label>
                        <input
                          id="role-name-input"
                          type="text"
                          disabled={!canEditSelectedRole || selectedRole.isDefault}
                          value={roleNameDraft}
                          onChange={(e) => {
                            setRoleNameDraft(e.target.value);
                            setRoleError(null);
                          }}
                          className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white disabled:opacity-50"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Role Color
                        </label>
                        <div className="flex items-center gap-2 flex-wrap">
                          {ROLE_COLOR_SWATCHES.map((swatch) => (
                            <button
                              key={swatch}
                              type="button"
                              disabled={!canEditSelectedRole}
                              onClick={() => setRoleColorDraft(swatch)}
                              aria-label={`Select color ${swatch}`}
                              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                                roleColorDraft.toLowerCase() === swatch.toLowerCase()
                                  ? 'border-white scale-110'
                                  : 'border-transparent'
                              }`}
                              style={{ backgroundColor: swatch }}
                            />
                          ))}
                          <input
                            type="color"
                            disabled={!canEditSelectedRole}
                            value={roleColorDraft}
                            onChange={(e) => setRoleColorDraft(e.target.value)}
                            aria-label="Custom role hex color"
                            className="w-7 h-7 rounded bg-transparent cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    {!selectedRole.isDefault && (
                      <label className="flex items-center justify-between p-3 rounded-xl bg-[#0E1116] border border-white/[0.06] cursor-pointer">
                        <div>
                          <div className="text-xs font-semibold text-slate-200">
                            Display role members separately
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Hoist members with this role into their own group in the member sidebar.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!canEditSelectedRole}
                          checked={roleHoistDraft}
                          onChange={(e) => setRoleHoistDraft(e.target.checked)}
                          className="w-4 h-4 accent-[#4F6DF5]"
                        />
                      </label>
                    )}

                    {/* Permissions Matrix */}
                    <div className="space-y-4">
                      {(['General', 'Text', 'Voice & Video'] as const).map((cat) => (
                        <div key={cat} className="space-y-2">
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            {cat} Permissions
                          </h3>
                          <div className="divide-y divide-white/[0.05] rounded-xl bg-[#0E1116] border border-white/[0.06]">
                            {ALL_PERMISSIONS.filter((p) => p.category === cat).map((perm) => {
                              const checked = rolePermsDraft.includes(perm.key);
                              return (
                                <label
                                  key={perm.key}
                                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 cursor-pointer hover:bg-white/[0.02]"
                                >
                                  <div>
                                    <div className="text-xs font-medium text-slate-100">
                                      {perm.label}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      {perm.description}
                                    </div>
                                  </div>
                                  <input
                                    type="checkbox"
                                    disabled={!canEditSelectedRole}
                                    checked={checked}
                                    onChange={() => togglePermission(perm.key)}
                                    className="w-4 h-4 accent-[#4F6DF5] shrink-0"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {roleError && (
                      <div className="text-xs text-rose-400">{roleError}</div>
                    )}

                    {canEditSelectedRole && (
                      <div className="flex items-center justify-between pt-2 pb-2">
                        {!selectedRole.isDefault ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRole(selectedRole.id);
                              setSelectedRoleId(sortedRoles[0]?.id || '');
                              showSaved('Role deleted');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600 text-rose-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Role</span>
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold transition-colors"
                        >
                          Save Role Changes
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}

            {tab === 'channels' && (
              <div className="space-y-3 max-w-2xl">
                {server.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3.5 rounded-xl bg-[#0E1116] border border-white/[0.06] flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {ch.type === 'text' ? (
                        <Hash className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-white truncate">{ch.name}</div>
                        <input
                          type="text"
                          disabled={!canManageChannels}
                          value={ch.topic || ''}
                          onChange={(e) => onUpdateChannelTopic(ch.id, e.target.value)}
                          placeholder="Add channel topic..."
                          aria-label={`Topic for ${ch.name}`}
                          className="w-full bg-transparent text-xs text-slate-400 focus:text-slate-200 focus:outline-none mt-0.5"
                        />
                      </div>
                    </div>

                    {canManageChannels && server.channels.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteChannel(ch.id)}
                        aria-label={`Delete channel ${ch.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {tab === 'privacy' && (
              <div className="max-w-lg space-y-5">
                <div className="p-4 rounded-xl bg-[#0E1116] border border-white/[0.08] space-y-2">
                  <div className="text-sm font-semibold text-white">
                    Zero-Logging Ephemeral Architecture
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Messages, voice streams, screen shares, and server roles exist strictly in peer RAM and travel over DTLS-encrypted WebRTC channels. The signaling relay forwards room handshakes without writing to disk or logging payloads.
                  </p>
                  <div className="pt-2 text-xs font-mono tabular-nums text-slate-300">
                    RAM State: {totalMessages} messages · {Object.keys(server.members).length} peers · {server.roles.length} roles
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleExportSnapshot}
                    className="px-4 py-2 rounded-xl bg-[#1E232E] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Local JSON Backup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onPanicWipe();
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldOff className="w-4 h-4" />
                    <span>Panic Wipe Session Memory</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
