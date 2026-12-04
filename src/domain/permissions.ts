import type { Member, Permission, Role, Server } from './types';

export function sortRolesByHierarchy(roles: Role[]): Role[] {
  return [...roles].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return 1;
    if (!a.isDefault && b.isDefault) return -1;
    return b.position - a.position;
  });
}

export function getMemberRoles(server: Server, memberId: string): Role[] {
  const member = server.members[memberId];
  if (!member) return [];
  const roleMap = new Map(server.roles.map((r) => [r.id, r]));
  const assigned = member.roleIds
    .map((id) => roleMap.get(id))
    .filter((r): r is Role => Boolean(r));
  const defaultRole = server.roles.find((r) => r.isDefault);
  if (defaultRole && !assigned.some((r) => r.id === defaultRole.id)) {
    assigned.push(defaultRole);
  }
  return sortRolesByHierarchy(assigned);
}

export function getHighestRolePosition(server: Server, memberId: string): number {
  if (server.ownerId === memberId) return Number.MAX_SAFE_INTEGER;
  const roles = getMemberRoles(server, memberId);
  if (roles.length === 0) return 0;
  return Math.max(...roles.map((r) => r.position));
}

export function getMemberDisplayRole(server: Server, memberId: string): Role | undefined {
  const roles = getMemberRoles(server, memberId);
  return roles.find((r) => !r.isDefault && r.color) || roles[0];
}

export function getMemberHoistRole(server: Server, memberId: string): Role | undefined {
  const roles = getMemberRoles(server, memberId);
  return roles.find((r) => r.hoist && !r.isDefault);
}

export function computeMemberPermissions(server: Server, memberId: string): Set<Permission> {
  const perms = new Set<Permission>();
  if (server.ownerId === memberId) {
    perms.add('ADMINISTRATOR');
    return perms;
  }

  const roles = getMemberRoles(server, memberId);
  for (const role of roles) {
    for (const p of role.permissions) {
      perms.add(p);
    }
  }
  return perms;
}

export function hasPermission(server: Server, memberId: string, permission: Permission): boolean {
  const perms = computeMemberPermissions(server, memberId);
  if (perms.has('ADMINISTRATOR')) return true;
  return perms.has(permission);
}

export function canManageRole(server: Server, actorId: string, targetRole: Role): boolean {
  if (server.ownerId === actorId) return !targetRole.isDefault;
  if (!hasPermission(server, actorId, 'MANAGE_ROLES')) return false;
  if (targetRole.isDefault) return false;
  const actorPos = getHighestRolePosition(server, actorId);
  return actorPos > targetRole.position;
}

export function canActOnMember(server: Server, actorId: string, targetMemberId: string): boolean {
  if (actorId === targetMemberId) return false;
  if (server.ownerId === targetMemberId) return false;
  if (server.ownerId === actorId) return true;
  return getHighestRolePosition(server, actorId) > getHighestRolePosition(server, targetMemberId);
}

export interface GroupedMembers {
  id: string;
  label: string;
  color?: string;
  members: Member[];
}

export function groupMembersByRole(server: Server): GroupedMembers[] {
  const onlineMembers = Object.values(server.members).filter((m) => m.status !== 'offline');
  const hoistedRoles = sortRolesByHierarchy(server.roles).filter((r) => r.hoist && !r.isDefault);

  const buckets = new Map<string, { label: string; color?: string; members: Member[] }>();
  for (const role of hoistedRoles) {
    buckets.set(role.id, { label: role.name, color: role.color, members: [] });
  }
  const onlineBucket: Member[] = [];

  for (const member of onlineMembers) {
    const hoist = getMemberHoistRole(server, member.id);
    if (hoist && buckets.has(hoist.id)) {
      buckets.get(hoist.id)!.members.push(member);
    } else {
      onlineBucket.push(member);
    }
  }

  const result: GroupedMembers[] = [];
  for (const [id, group] of buckets.entries()) {
    if (group.members.length > 0) {
      group.members.sort((a, b) => a.name.localeCompare(b.name));
      result.push({ id, label: group.label, color: group.color, members: group.members });
    }
  }

  if (onlineBucket.length > 0) {
    onlineBucket.sort((a, b) => a.name.localeCompare(b.name));
    result.push({ id: 'online', label: 'Online', members: onlineBucket });
  }

  return result;
}
