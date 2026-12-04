import React, { useState } from 'react';
import { Check, Crown, MessageCircle, MonitorUp, Shield, UserX, Volume2, X } from 'lucide-react';
import {
  canActOnMember,
  canManageRole,
  getMemberDisplayRole,
  getMemberRoles,
  groupMembersByRole,
  hasPermission,
  sortRolesByHierarchy,
} from '../domain/permissions';
import type { Member, Server } from '../domain/types';
import { Avatar } from './Avatar';
import { BannerBackdrop } from './BannerBackdrop';

interface MemberListProps {
  server: Server;
  localPeerId: string;
  onUpdateMemberRoles: (memberId: string, roleIds: string[]) => void;
  onKickMember: (memberId: string) => void;
  onDirectMessageMember?: (member: Member) => void;
  onCloseMobileMembers?: () => void;
}

export const MemberList: React.FC<MemberListProps> = ({
  server,
  localPeerId,
  onUpdateMemberRoles,
  onKickMember,
  onDirectMessageMember,
  onCloseMobileMembers,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const groups = groupMembersByRole(server);

  const selectedMember: Member | undefined = selectedMemberId ? server.members[selectedMemberId] : undefined;
  const canManageRoles = hasPermission(server, localPeerId, 'MANAGE_ROLES');
  const canKick = hasPermission(server, localPeerId, 'KICK_MEMBERS');

  const assignableRoles = sortRolesByHierarchy(server.roles).filter((r) => !r.isDefault);
  const totalMembers = Object.keys(server.members).length;

  const toggleRole = (member: Member, roleId: string) => {
    const has = member.roleIds.includes(roleId);
    const next = has ? member.roleIds.filter((id) => id !== roleId) : [...member.roleIds, roleId];
    onUpdateMemberRoles(member.id, next);
  };

  return (
    <aside
      aria-label="Member List"
      className="w-[min(272px,84vw)] lg:w-[244px] shrink-0 bg-[#12151B] border-l border-white/[0.06] flex flex-col h-full relative select-none"
    >
      {onCloseMobileMembers && (
        <div className="lg:hidden h-12 px-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <span className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
            Members · {totalMembers}
          </span>
          <button
            type="button"
            onClick={onCloseMobileMembers}
            aria-label="Close Member List"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group.id}>
            <h3 className="px-2 mb-1.5 text-[11px] font-semibold tracking-wider uppercase text-slate-400 flex items-center justify-between">
              <span className="truncate">{group.label}</span>
              <span className="font-mono tabular-nums text-slate-500">{group.members.length}</span>
            </h3>
            <ul className="space-y-0.5">
              {group.members.map((member) => {
                const displayRole = getMemberDisplayRole(server, member.id);
                const voiceState = server.voiceParticipants[member.id];
                const isOwner = server.ownerId === member.id;
                const isSelected = selectedMemberId === member.id;

                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(isSelected ? null : member.id)}
                      aria-label={`Inspect member ${member.name}`}
                      className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5] ${
                        isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={member.name}
                          src={member.avatar}
                          size="sm"
                          status={member.status}
                          speaking={Boolean(voiceState?.speaking && !voiceState.muted)}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span
                              className="text-sm font-medium truncate"
                              style={{ color: displayRole?.color || '#E2E8F0' }}
                            >
                              {member.name}
                            </span>
                            {isOwner && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Server Founder" />
                            )}
                          </div>
                          {member.id === localPeerId && (
                            <div className="text-[11px] text-slate-500">You · P2P Local</div>
                          )}
                        </div>
                      </div>

                      {voiceState && (
                        <div className="flex items-center gap-1 shrink-0 text-slate-400">
                          {voiceState.screenSharing && (
                            <MonitorUp className="w-3.5 h-3.5 text-[#7D95FF]" aria-label="Sharing screen" />
                          )}
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400" aria-label="In voice channel" />
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {/* Member Inspector & Role Assignment Popover */}
      {selectedMember && (
        <div
          role="dialog"
          aria-label={`Member profile for ${selectedMember.name}`}
          className="absolute bottom-3 left-3 right-3 z-30 max-h-[calc(100%-24px)] overflow-y-auto bg-[#1E232E] border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden"
        >
          {/* Member Banner Strip */}
          <div className="relative h-14 w-full">
            <BannerBackdrop
              banner={selectedMember.banner}
              alt={`${selectedMember.name} banner`}
              className="w-full h-full"
            />
            <button
              type="button"
              onClick={() => setSelectedMemberId(null)}
              aria-label="Close member inspector"
              className="absolute top-2 right-2 p-1 rounded-md bg-black/50 text-slate-200 hover:text-white hover:bg-black/75 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 pt-0 space-y-3">
            <div className="flex items-end gap-2.5 -mt-6 relative">
              <div className="p-1 rounded-full bg-[#1E232E] shrink-0">
                <Avatar
                  name={selectedMember.name}
                  src={selectedMember.avatar}
                  size="md"
                  status={selectedMember.status}
                />
              </div>
              <div className="min-w-0 pb-0.5">
                <div className="text-sm font-semibold text-white truncate">{selectedMember.name}</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {selectedMember.fingerprint}
                </div>
              </div>
            </div>

            {onDirectMessageMember && selectedMember.id !== localPeerId && (
              <button
                type="button"
                onClick={() => {
                  onDirectMessageMember(selectedMember);
                  setSelectedMemberId(null);
                  onCloseMobileMembers?.();
                }}
                className="w-full py-1.5 px-3 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Direct Message (P2P)</span>
              </button>
            )}

            {/* Assigned Roles */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Shield className="w-3 h-3" />
                <span>Roles</span>
              </div>

              {canManageRoles ? (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {assignableRoles.map((role) => {
                    const has = selectedMember.roleIds.includes(role.id);
                    const allowed = canManageRole(server, localPeerId, role);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        disabled={!allowed}
                        onClick={() => toggleRole(selectedMember, role.id)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          has
                            ? 'bg-white/[0.08] text-white'
                            : 'bg-white/[0.02] text-slate-400 hover:bg-white/[0.05]'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: role.color }}
                          />
                          <span className="truncate">{role.name}</span>
                        </span>
                        {has && <Check className="w-3.5 h-3.5 text-[#7D95FF] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-300 flex flex-wrap gap-x-2 gap-y-1">
                  {getMemberRoles(server, selectedMember.id).map((r, i) => (
                    <span key={r.id} style={{ color: r.color }}>
                      {i > 0 ? '· ' : ''}
                      {r.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {canKick && canActOnMember(server, localPeerId, selectedMember.id) && (
              <button
                type="button"
                onClick={() => {
                  onKickMember(selectedMember.id);
                  setSelectedMemberId(null);
                }}
                className="w-full py-1.5 px-3 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Disconnect Peer</span>
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

