import { initializeApp } from 'firebase/app';
import {
  applyActionCode,
  browserLocalPersistence,
  confirmPasswordReset,
  EmailAuthProvider,
  reauthenticateWithCredential,
  verifyPasswordResetCode,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  verifyBeforeUpdateEmail,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  orderBy,
  query,
  setDoc,
  type Timestamp,
  updateDoc,
  runTransaction,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { DEFAULT_SETTINGS, nowIso } from '../defaults';
import type {
  AuthService,
  Backend,
  DeviceRepository,
  EmailActionService,
  FeedbackRepository,
  PushDevice,
  CheckinRepository,
  HabitRepository,
  NoteRepository,
  ProfilePatch,
  ProfileRepository,
  Repositories,
  Session,
  SignInInput,
  SignUpInput,
  SnapshotRepository,
  TaskRepository,
} from '../ports';
import { friendly } from './errors';
import { FEEDBACK_COLLECTION } from './feedbackSender';
import type { DemoFeedback } from '@/domain/feedback';
import { FirestoreStore, isOffline, readDoc, readDocs, requireConnection, save } from './offline';
import { checkinsOf, habitFields, notesOf, taskMonth, type DeviceDoc, type HabitDoc, type TaskMonthDoc } from './habitDoc';
import { sha256Hex } from '@/lib/hash';
import { detectTimeZone } from '@/domain/date';
import type { Checkin, Habit, Note, Profile, ProfileSettings, Snapshot, Task } from '@/domain/types';
import { avatarDataUrl } from '@/lib/image';

/**
 * Firebase backend (free Spark plan): Firebase Auth + Cloud Firestore.
 *
 * Layout: users/{uid} holds the profile; users/{uid}/habits/{habitId} holds one habit together
 * with its check-in dates and notes. Deleting a habit therefore removes its history in one go,
 * and an import is a single atomic batch (design §8.7).
 */

export interface FirebaseSettings {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

interface ProfileDoc extends ProfileSettings {
  avatarUrl: string | null;
  onboarded: boolean;
  lastExportAt: string | null;
  createdAt: string;
}


const MAX_BATCH_WRITES = 500;
const RECENT_LOGIN_MS = 5 * 60_000;
const continueUrl = () => ({ url: `${window.location.origin}/login` });

/** Only users who confirmed their email count as signed in (design §8.1). */
const toSession = (user: User | null): Session | null =>
  user?.emailVerified ? { userId: user.uid, email: user.email ?? '' } : null;

function newProfile(name: string, timezone: string): ProfileDoc {
  return { ...DEFAULT_SETTINGS, name, timezone, avatarUrl: null, onboarded: false, lastExportAt: null, createdAt: nowIso() };
}


class FirebaseAuthService implements AuthService {
  constructor(
    private readonly auth: Auth,
    private readonly store: FirestoreStore,
  ) {}

  async getSession(): Promise<Session | null> {
    await this.auth.authStateReady();
    return toSession(this.auth.currentUser);
  }

  onSessionChange(listener: (s: Session | null) => void): () => void {
    return onAuthStateChanged(this.auth, (user) => listener(toSession(user)));
  }

  async signUp({ name, email, password, timezone }: SignUpInput): Promise<{ needsConfirmation: boolean }> {
    const { user } = await friendly(createUserWithEmailAndPassword(this.auth, email, password));
    await friendly(setDoc(doc(this.store.db, 'users', user.uid), newProfile(name, timezone)));
    await friendly(sendEmailVerification(user, continueUrl()));
    await signOut(this.auth);
    return { needsConfirmation: true };
  }

  async signIn({ email, password, remember }: SignInInput): Promise<void> {
    await setPersistence(this.auth, remember ? browserLocalPersistence : browserSessionPersistence);
    const { user } = await friendly(signInWithEmailAndPassword(this.auth, email, password));
    if (!user.emailVerified) {
      await friendly(sendEmailVerification(user, continueUrl()));
      await signOut(this.auth);
      throw new Error('Please confirm your email first. We just sent you a new link.');
    }
  }

  async signOut(): Promise<void> {
    await friendly(signOut(this.auth));
    await this.store.wipe();
  }

  async requestPasswordReset(email: string): Promise<void> {
    try {
      await sendPasswordResetEmail(this.auth, email, continueUrl());
    } catch {
      // Same answer whether or not the email has an account, so nobody can probe for accounts.
    }
  }

  async updatePassword(password: string): Promise<void> {
    await friendly(updatePassword(this.currentUser(), password));
  }

  async changePassword(current: string, next: string): Promise<void> {
    const user = this.currentUser();
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', current));
    } catch {
      throw new Error('Your current password is incorrect.');
    }
    await friendly(updatePassword(user, next));
  }

  async changeEmail(email: string): Promise<{ needsConfirmation: boolean }> {
    await friendly(verifyBeforeUpdateEmail(this.currentUser(), email, continueUrl()));
    return { needsConfirmation: true };
  }

  private currentUser(): User {
    if (!this.auth.currentUser) throw new Error('You are signed out. Log in and try again.');
    return this.auth.currentUser;
  }
}

/** Handles the links in Firebase's emails on Ledger's own /auth/action page. */
class FirebaseEmailActions implements EmailActionService {
  constructor(private readonly auth: Auth) {}

  checkResetCode(code: string): Promise<string> {
    return friendly(verifyPasswordResetCode(this.auth, code));
  }

  confirmPasswordReset(code: string, password: string): Promise<void> {
    return friendly(confirmPasswordReset(this.auth, code, password));
  }

  applyCode(code: string): Promise<void> {
    return friendly(applyActionCode(this.auth, code));
  }
}

/** Shared paths and reads for one signed-in user. */
class UserData {
  constructor(
    readonly store: FirestoreStore,
    readonly auth: Auth,
    readonly uid: string,
  ) {}

  get db(): Firestore {
    return this.store.db;
  }

  get profileRef() {
    return doc(this.db, 'users', this.uid);
  }

  habitRef(id: string) {
    return doc(this.db, 'users', this.uid, 'habits', id);
  }

  taskMonthRef(month: string) {
    return doc(this.db, 'users', this.uid, 'taskMonths', month);
  }

  async taskMonths(): Promise<{ month: string; items: Task[] }[]> {
    const snap = await readDocs(collection(this.db, 'users', this.uid, 'taskMonths'));
    return snap.docs.map((d) => ({ month: d.id, items: (d.data() as TaskMonthDoc).items ?? [] }));
  }

  async habitDocs(): Promise<HabitDoc[]> {
    const snap = await readDocs(collection(this.db, 'users', this.uid, 'habits'));
    return snap.docs.map((d) => d.data() as HabitDoc);
  }

  async profileDoc(): Promise<ProfileDoc> {
    const snap = await readDoc(this.profileRef);
    if (snap.exists()) return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<ProfileDoc>) } as ProfileDoc;
    const created = newProfile(this.auth.currentUser?.displayName ?? '', detectTimeZone());
    await save(setDoc(this.profileRef, created));
    return created;
  }
}

abstract class FirebaseRepository {
  constructor(protected readonly data: UserData) {}
}

class FirebaseProfiles extends FirebaseRepository implements ProfileRepository {
  async get(): Promise<Profile> {
    const p = await this.data.profileDoc();
    return { ...p, id: this.data.uid, email: this.data.auth.currentUser?.email ?? '' };
  }

  async update({ onboarded, ...settings }: ProfilePatch): Promise<void> {
    await save(updateDoc(this.data.profileRef, { ...settings, ...(onboarded ? { onboarded: true } : {}) }));
  }

  async setAvatar(file: File | null): Promise<void> {
    await save(updateDoc(this.data.profileRef, { avatarUrl: file ? await avatarDataUrl(file) : null }));
  }

  async markExported(at: string): Promise<void> {
    await save(updateDoc(this.data.profileRef, { lastExportAt: at }));
  }

  /** Free Firebase has no scheduled jobs, so deletion happens at once (capabilities.deletionGraceDays = 0). */
  async requestDeletion(): Promise<void> {
    const user = this.data.auth.currentUser;
    if (!user) throw new Error('You are signed out. Log in and try again.');
    requireConnection();
    const lastLogin = Date.parse(user.metadata.lastSignInTime ?? '');
    if (!(Date.now() - lastLogin < RECENT_LOGIN_MS)) {
      throw new Error('For your security, log out and log in again, then delete your account within 5 minutes.');
    }
    const batch = writeBatch(this.data.db);
    for (const h of await this.data.habitDocs()) batch.delete(this.data.habitRef(h.id));
    for (const m of await this.data.taskMonths()) batch.delete(this.data.taskMonthRef(m.month));
    batch.delete(this.data.profileRef);
    await friendly(batch.commit());
    await friendly(deleteUser(user));
    await this.data.store.wipe();
  }

  async cancelDeletion(): Promise<boolean> {
    return false;
  }
}

class FirebaseHabits extends FirebaseRepository implements HabitRepository {
  async list(): Promise<Habit[]> {
    return (await this.data.habitDocs()).map(habitFields);
  }

  async save(habit: Habit): Promise<void> {
    await save(setDoc(this.data.habitRef(habit.id), habitFields(habit), { merge: true }));
  }

  async remove(id: string): Promise<void> {
    await save(deleteDoc(this.data.habitRef(id)));
  }

  async reorder(ids: string[]): Promise<void> {
    const batch = writeBatch(this.data.db);
    ids.forEach((id, order) => batch.update(this.data.habitRef(id), { order }));
    await save(batch.commit());
  }
}

class FirebaseCheckins extends FirebaseRepository implements CheckinRepository {
  async list(): Promise<Checkin[]> {
    return (await this.data.habitDocs()).flatMap(checkinsOf);
  }

  async set({ habitId, date }: Checkin, done: boolean): Promise<void> {
    await save(updateDoc(this.data.habitRef(habitId), { checkins: done ? arrayUnion(date) : arrayRemove(date) }));
  }
}

class FirebaseNotes extends FirebaseRepository implements NoteRepository {
  async list(): Promise<Note[]> {
    return (await this.data.habitDocs()).flatMap(notesOf);
  }

  async add({ habitId, ...note }: Note): Promise<void> {
    await save(updateDoc(this.data.habitRef(habitId), { notes: arrayUnion(note) }));
  }

  async remove(id: string): Promise<void> {
    for (const h of await this.data.habitDocs()) {
      const note = (h.notes ?? []).find((n) => n.id === id);
      if (note) return void (await save(updateDoc(this.data.habitRef(h.id), { notes: arrayRemove(note) })));
    }
  }
}

class FirebaseTasks extends FirebaseRepository implements TaskRepository {
  async list(): Promise<Task[]> {
    return (await this.data.taskMonths()).flatMap((m) => m.items);
  }

  save(task: Task): Promise<void> {
    return this.updateMonth(task, (items) => [...items.filter((t) => t.id !== task.id), task]);
  }

  remove(task: Task): Promise<void> {
    return this.updateMonth(task, (items) => items.filter((t) => t.id !== task.id));
  }

  /**
   * Read-modify-write of the month holding the task (or the one a new task goes into). Online it
   * runs in a transaction, so two quick changes never overwrite each other. Transactions need the
   * server, so offline it changes this device's copy, which Firestore syncs later.
   */
  private async updateMonth(task: Task, change: (items: Task[]) => Task[]): Promise<void> {
    const months = await this.data.taskMonths();
    const month = months.find((m) => m.items.some((t) => t.id === task.id))?.month ?? taskMonth(task);
    const ref = this.data.taskMonthRef(month);
    if (isOffline()) {
      const items = months.find((m) => m.month === month)?.items ?? [];
      return save(setDoc(ref, { items: change(items) } satisfies TaskMonthDoc));
    }
    return friendly(
      runTransaction(this.data.db, async (tx) => {
        const snap = await tx.get(ref);
        const items = snap.exists() ? (snap.data() as TaskMonthDoc).items ?? [] : [];
        tx.set(ref, { items: change(items) } satisfies TaskMonthDoc);
      }),
    );
  }
}

class FirebaseDevices extends FirebaseRepository implements DeviceRepository {
  private async ref(endpoint: string) {
    return doc(this.data.db, 'users', this.data.uid, 'devices', await sha256Hex(endpoint));
  }

  async register(device: PushDevice): Promise<void> {
    requireConnection();
    const docData: DeviceDoc = { subscription: device, userAgent: navigator.userAgent, createdAt: nowIso() };
    await friendly(setDoc(await this.ref(device.endpoint), docData));
  }

  async unregister(endpoint: string): Promise<void> {
    requireConnection();
    await friendly(deleteDoc(await this.ref(endpoint)));
  }
}

/** Admins are listed by hand in the console (admins/{uid}); the rules let only them read feedback. */
class FirebaseFeedback extends FirebaseRepository implements FeedbackRepository {
  async isAdmin(): Promise<boolean> {
    try {
      return (await readDoc(doc(this.data.db, 'admins', this.data.uid))).exists();
    } catch {
      return false; // e.g. rules not published yet, or offline with nothing saved
    }
  }

  async list(): Promise<DemoFeedback[]> {
    const snap = await readDocs(query(collection(this.data.db, FEEDBACK_COLLECTION), orderBy('createdAt', 'desc'), limit(FEEDBACK_LIST_LIMIT)));
    return snap.docs.map((d) => {
      const { text, createdAt } = d.data() as { text: string; createdAt: Timestamp | null };
      return { id: d.id, text, createdAt: (createdAt?.toDate() ?? new Date()).toISOString() };
    });
  }
}

const FEEDBACK_LIST_LIMIT = 500;

class FirebaseSnapshots extends FirebaseRepository implements SnapshotRepository {
  async load(): Promise<Snapshot> {
    const [profile, habits, months] = await Promise.all([this.data.profileDoc(), this.data.habitDocs(), this.data.taskMonths()]);
    const { name, timezone, weekStart, defaultRestDays, showStreaks, celebrate, palette } = profile;
    return {
      profile: { name, timezone, weekStart, defaultRestDays, showStreaks, celebrate, palette },
      habits: habits.map(habitFields),
      checkins: habits.flatMap(checkinsOf),
      notes: habits.flatMap(notesOf),
      tasks: months.flatMap((m) => m.items),
    };
  }

  /** One atomic batch: everything is replaced, or nothing changes. */
  async replace(snapshot: Snapshot): Promise<void> {
    requireConnection();
    const [existing, existingMonths] = await Promise.all([this.data.habitDocs(), this.data.taskMonths()]);
    const months = new Map<string, Task[]>();
    for (const task of snapshot.tasks) months.set(taskMonth(task), [...(months.get(taskMonth(task)) ?? []), task]);
    const writes = existing.length + existingMonths.length + snapshot.habits.length + months.size + 1;
    if (writes > MAX_BATCH_WRITES) throw new Error('That is too much data to import in one go.');
    const batch = writeBatch(this.data.db);
    existing.forEach((h) => batch.delete(this.data.habitRef(h.id)));
    existingMonths.forEach((m) => batch.delete(this.data.taskMonthRef(m.month)));
    months.forEach((items, month) => batch.set(this.data.taskMonthRef(month), { items } satisfies TaskMonthDoc));
    for (const habit of snapshot.habits) {
      const docData: HabitDoc = {
        ...habitFields(habit),
        checkins: snapshot.checkins.filter((c) => c.habitId === habit.id).map((c) => c.date),
        notes: snapshot.notes.filter((n) => n.habitId === habit.id).map(({ habitId: _h, ...n }) => n),
      };
      batch.set(this.data.habitRef(habit.id), docData);
    }
    batch.update(this.data.profileRef, { ...snapshot.profile });
    await friendly(batch.commit());
  }
}

export function createFirebaseBackend(settings: FirebaseSettings): Backend {
  const app = initializeApp(settings);
  const auth = getAuth(app);
  // Its on-device copy lets the installed app open and record check-ins without a connection.
  const store = new FirestoreStore(app);
  return {
    kind: 'firebase',
    capabilities: { globalSignOut: false, deletionGraceDays: 0 },
    auth: new FirebaseAuthService(auth, store),
    emailActions: new FirebaseEmailActions(auth),
    repositoriesFor(session: Session): Repositories {
      const data = new UserData(store, auth, session.userId);
      return {
        profiles: new FirebaseProfiles(data),
        habits: new FirebaseHabits(data),
        checkins: new FirebaseCheckins(data),
        notes: new FirebaseNotes(data),
        tasks: new FirebaseTasks(data),
        snapshots: new FirebaseSnapshots(data),
        devices: new FirebaseDevices(data),
        feedback: new FirebaseFeedback(data),
      };
    },
  };
}
