import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  buildSavedServerPayload,
  type SavedServerRecord,
  validateClaimCredentials,
} from '../domain/accountSync';
import { validateProfileName } from '../domain/avatar';
import type { Server } from '../domain/types';
import { auth, db, handleFirestoreError, OperationType } from './client';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  bannerUrl?: string;
  peerFingerprint: string;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication -> Sign-in method -> Email/Password). Enable it there and retry.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already claimed. Switch to Sign In to restore your saved P2P servers.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return msg;
}

export async function claimAccountWithEmailPassword(params: {
  email: string;
  password: string;
  displayName: string;
  avatarUrl?: string;
  bannerUrl?: string;
  peerFingerprint: string;
  servers: Server[];
  localPeerId: string;
}): Promise<User> {
  const credCheck = validateClaimCredentials(params.email, params.password);
  if (!credCheck.ok || !credCheck.email) {
    throw new Error(credCheck.error || 'Invalid credentials.');
  }
  const nameCheck = validateProfileName(params.displayName);
  if (!nameCheck.ok || !nameCheck.value) {
    throw new Error(nameCheck.error || 'Invalid profile name.');
  }

  const credential = await createUserWithEmailAndPassword(auth, credCheck.email, params.password);
  const user = credential.user;

  await updateProfile(user, { displayName: nameCheck.value }).catch(() => {});
  sendEmailVerification(user).catch(() => {});

  const userPath = `users/${user.uid}`;
  const safeAvatar =
    params.avatarUrl && params.avatarUrl.length > 0 && params.avatarUrl.length <= 200000
      ? params.avatarUrl
      : undefined;
  const safeBanner =
    params.bannerUrl && params.bannerUrl.length > 0 && params.bannerUrl.length <= 200000
      ? params.bannerUrl
      : undefined;

  try {
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      email: credCheck.email.slice(0, 254),
      displayName: nameCheck.value,
      ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
      ...(safeBanner ? { bannerUrl: safeBanner } : {}),
      peerFingerprint: params.peerFingerprint.replace(/[^A-F0-9]/g, '').slice(0, 32) || '00000000',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath);
  }

  for (const srv of params.servers) {
    await syncServerToAccount(user.uid, srv, params.localPeerId);
  }

  return user;
}

export async function signInAccountWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const credCheck = validateClaimCredentials(email, password);
  if (!credCheck.ok || !credCheck.email) {
    throw new Error(credCheck.error || 'Invalid email or password.');
  }
  const credential = await signInWithEmailAndPassword(auth, credCheck.email, password);
  return credential.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function fetchClaimedAccountState(uid: string): Promise<{
  profile: CloudUserProfile | null;
  servers: SavedServerRecord[];
}> {
  const userPath = `users/${uid}`;
  let profile: CloudUserProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      profile = {
        uid: String(data.uid || uid),
        email: String(data.email || ''),
        displayName: String(data.displayName || 'Peer'),
        avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl.length > 0 ? data.avatarUrl : undefined,
        bannerUrl: typeof data.bannerUrl === 'string' && data.bannerUrl.length > 0 ? data.bannerUrl : undefined,
        peerFingerprint: String(data.peerFingerprint || '00000000'),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const serversPath = `users/${uid}/servers`;
  const servers: SavedServerRecord[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'servers'), where('ownerUid', '==', uid));
    const snaps = await getDocs(q);
    for (const d of snaps.docs) {
      const data = d.data();
      servers.push({
        id: String(data.id || d.id),
        ownerUid: String(data.ownerUid || uid),
        infoHash: String(data.infoHash || ''),
        name: String(data.name || 'Private Swarm'),
        magnetUri: String(data.magnetUri || ''),
        iconUrl: typeof data.iconUrl === 'string' && data.iconUrl.length > 0 ? data.iconUrl : undefined,
        bannerUrl: typeof data.bannerUrl === 'string' && data.bannerUrl.length > 0 ? data.bannerUrl : undefined,
        serverOwnerId: String(data.serverOwnerId || ''),
        localRoleIds: Array.isArray(data.localRoleIds) ? data.localRoleIds.map(String) : [],
        channels: Array.isArray(data.channels) ? data.channels : [],
        roles: Array.isArray(data.roles) ? data.roles : [],
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, serversPath);
  }

  return { profile, servers };
}

export async function saveUserProfileUpdate(
  uid: string,
  patch: { displayName: string; avatarUrl?: string; bannerUrl?: string; peerFingerprint: string }
): Promise<void> {
  const nameCheck = validateProfileName(patch.displayName);
  if (!nameCheck.ok || !nameCheck.value) {
    throw new Error(nameCheck.error || 'Invalid profile name.');
  }

  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  const safeAvatar =
    patch.avatarUrl && patch.avatarUrl.length > 0 && patch.avatarUrl.length <= 200000
      ? patch.avatarUrl
      : undefined;
  const safeBanner =
    patch.bannerUrl && patch.bannerUrl.length > 0 && patch.bannerUrl.length <= 200000
      ? patch.bannerUrl
      : undefined;

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        uid,
        email: auth.currentUser?.email || 'peer@swarmcord.local',
        displayName: nameCheck.value,
        ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
        ...(safeBanner ? { bannerUrl: safeBanner } : {}),
        peerFingerprint: patch.peerFingerprint.replace(/[^A-F0-9]/g, '').slice(0, 32) || '00000000',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        displayName: nameCheck.value,
        avatarUrl: safeAvatar ?? deleteField(),
        bannerUrl: safeBanner ?? deleteField(),
        peerFingerprint: patch.peerFingerprint.replace(/[^A-F0-9]/g, '').slice(0, 32) || '00000000',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncServerToAccount(
  uid: string,
  server: Server,
  localPeerId: string
): Promise<void> {
  const payload = buildSavedServerPayload(uid, server, localPeerId);
  const path = `users/${uid}/servers/${payload.id}`;
  const docRef = doc(db, 'users', uid, 'servers', payload.id);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: payload.name,
        magnetUri: payload.magnetUri,
        iconUrl: payload.iconUrl ?? deleteField(),
        bannerUrl: payload.bannerUrl ?? deleteField(),
        serverOwnerId: payload.serverOwnerId,
        localRoleIds: payload.localRoleIds,
        channels: payload.channels,
        roles: payload.roles,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeServerFromAccount(uid: string, serverId: string): Promise<void> {
  const cleanId = serverId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  if (!cleanId) return;
  const path = `users/${uid}/servers/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'servers', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
