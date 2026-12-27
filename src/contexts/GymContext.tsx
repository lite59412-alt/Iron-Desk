import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_GYM_LOGO_PATH,
  DEFAULT_MEMBERSHIP_PLANS,
  SCHEMA_LIMITS,
  type AttendanceRecord,
  type AttendanceStatus,
  type CustomPlan,
  type GymProfile,
  type Lead,
  type Member,
  type PTAssignment,
  type Payment,
  type PaymentMode,
  type PlanTemplate,
  type SalaryPayment,
  type StorageMode,
  type Trainer,
} from '../types';
import { DEFAULT_TEMPLATES } from '../lib/defaultTemplates';
import {
  auth,
  db,
  getFirestoreErrorCode,
  handleFirestoreError,
  isFirestoreUnavailableError,
  isPermissionDeniedError,
  logFirestoreError,
  OperationType,
} from '../lib/firebase';
import { generateId, getCurrentMonthISO, getMemberPending, getTodayISO } from '../lib/utils';

const LOCAL_STORAGE_KEY = 'irondesk_local_store_v1';
const LOCAL_MODE_PREF = 'irondesk_mode_pref';

interface LocalStoreState {
  gymProfile: GymProfile;
  members: Member[];
  payments: Payment[];
  leads: Lead[];
  trainers: Trainer[];
  attendance: AttendanceRecord[];
  ptAssignments: PTAssignment[];
  salaryPayments: SalaryPayment[];
  templates: PlanTemplate[];
  membershipPlans: CustomPlan[];
}

function defaultGymProfile(ownerId: string): GymProfile {
  return {
    ownerId,
    gymName: 'My Fitness Club',
    tagline: 'Strength · Conditioning · Results',
    address: '',
    ownerPhone: '',
    upiId: '',
    paymentPhone: '',
    qrCodeUrl: '',
    logoUrl: DEFAULT_GYM_LOGO_PATH,
    receiptCounter: 1000,
  };
}

function defaultLocalState(): LocalStoreState {
  return {
    gymProfile: defaultGymProfile('local-owner'),
    members: [],
    payments: [],
    leads: [],
    trainers: [],
    attendance: [],
    ptAssignments: [],
    salaryPayments: [],
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t, ownerId: 'local-owner' })),
    membershipPlans: DEFAULT_MEMBERSHIP_PLANS.map((p) => ({ ...p, ownerId: 'local-owner' })),
  };
}

function readLocalStore(): LocalStoreState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return defaultLocalState();
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    const base = defaultLocalState();
    return {
      gymProfile: { ...base.gymProfile, ...(parsed.gymProfile || {}) },
      members: Array.isArray(parsed.members) ? parsed.members : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      leads: Array.isArray(parsed.leads) ? parsed.leads : [],
      trainers: Array.isArray(parsed.trainers) ? parsed.trainers : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      ptAssignments: Array.isArray(parsed.ptAssignments) ? parsed.ptAssignments : [],
      salaryPayments: Array.isArray(parsed.salaryPayments) ? parsed.salaryPayments : [],
      templates:
        Array.isArray(parsed.templates) && parsed.templates.length > 0
          ? parsed.templates
          : base.templates,
      membershipPlans:
        Array.isArray(parsed.membershipPlans) && parsed.membershipPlans.length > 0
          ? parsed.membershipPlans
          : base.membershipPlans,
    };
  } catch {
    return defaultLocalState();
  }
}

function writeLocalStore(state: LocalStoreState) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

interface GymContextValue {
  authReady: boolean;
  user: User | null;
  storageMode: StorageMode;
  loadingData: boolean;
  gymProfile: GymProfile;
  members: Member[];
  payments: Payment[];
  leads: Lead[];
  trainers: Trainer[];
  attendance: AttendanceRecord[];
  ptAssignments: PTAssignment[];
  salaryPayments: SalaryPayment[];
  templates: PlanTemplate[];
  membershipPlans: CustomPlan[];
  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string; user?: User }>;
  signUpWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string; user?: User }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  enterLocalMode: () => void;
  needsEmailVerification: boolean;
  updateGymProfile: (updates: Partial<Omit<GymProfile, 'ownerId' | 'receiptCounter'>>) => Promise<void>;
  saveMember: (
    data: Omit<Member, 'id' | 'ownerId'>,
    existingId?: string,
    initialPaymentMode?: PaymentMode,
  ) => Promise<{ member: Member; payment?: Payment }>;
  deleteMember: (memberId: string) => Promise<void>;
  recordPayment: (
    member: Member,
    amountPaidNow: number,
    paymentMode: PaymentMode,
  ) => Promise<Payment>;
  saveLead: (data: Omit<Lead, 'id' | 'ownerId'>, existingId?: string) => Promise<Lead>;
  deleteLead: (leadId: string) => Promise<void>;
  markLeadStatus: (lead: Lead, status: Lead['status']) => Promise<void>;
  saveTrainer: (data: Omit<Trainer, 'id' | 'ownerId'>, existingId?: string) => Promise<Trainer>;
  deleteTrainer: (trainerId: string) => Promise<void>;
  setAttendanceStatus: (trainerId: string, date: string, status: AttendanceStatus) => Promise<void>;
  savePTAssignment: (
    data: Omit<PTAssignment, 'id' | 'ownerId'>,
    existingId?: string,
  ) => Promise<PTAssignment>;
  deletePTAssignment: (ptId: string) => Promise<void>;
  recordSalaryPayment: (data: Omit<SalaryPayment, 'id' | 'ownerId'>) => Promise<SalaryPayment>;
  deleteSalaryPayment: (paymentId: string) => Promise<void>;
  saveTemplate: (data: Omit<PlanTemplate, 'id' | 'ownerId'>, existingId?: string) => Promise<PlanTemplate>;
  deleteTemplate: (templateId: string) => Promise<void>;
  saveMembershipPlan: (data: Omit<CustomPlan, 'id' | 'ownerId'>, existingId?: string) => Promise<CustomPlan>;
  deleteMembershipPlan: (planId: string) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const GymContext = createContext<GymContextValue | null>(null);

export function GymProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const gymDocExistsRef = useRef(false);
  const membersRef = useRef<Member[]>([]);
  const staffDocsRef = useRef<Trainer[]>([]);
  const trainerDocsRef = useRef<Trainer[]>([]);

  const [store, setStore] = useState<LocalStoreState>(() => defaultLocalState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    membersRef.current = store.members;
  }, [store.members]);

  // Signed-in gym owners ALWAYS use Firestore ('cloud') — never degrade to localStorage.
  const storageMode: StorageMode = user ? 'cloud' : 'local';
  const ownerId = user ? user.uid : 'local-owner';

  const needsEmailVerification = Boolean(user && !user.emailVerified);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = generateId('toast');
    const duration = tone === 'error' ? 10000 : tone === 'warning' ? 5500 : 3200;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const commitLocal = useCallback((updater: (prev: LocalStoreState) => LocalStoreState) => {
    setStore((prev) => {
      const next = updater(prev);
      writeLocalStore(next);
      return next;
    });
  }, []);

  const reportWriteError = useCallback(
    (err: unknown, op: OperationType, path: string, label: string): never => {
      const code = getFirestoreErrorCode(err) || 'error';
      const detail = err instanceof Error ? err.message : String(err);
      if (isPermissionDeniedError(err)) {
        showToast(
          `Firestore permission denied (${code}) saving ${label} at ${path}: ${detail}`,
          'error',
        );
      } else if (isFirestoreUnavailableError(err)) {
        showToast(
          `Firestore offline (${code}) saving ${label} at ${path}: ${detail}`,
          'warning',
        );
      } else if (detail.toLowerCase().includes('quota')) {
        showToast(`Firestore quota exceeded (${code}) at ${path}: ${detail}`, 'error');
      } else {
        showToast(`Firestore error (${code}) saving ${label} at ${path}: ${detail}`, 'error');
      }
      handleFirestoreError(err, op, path);
    },
    [showToast],
  );

  // Safely resolve the currently authenticated Firebase user (preferring live auth.currentUser)
  const getActiveUser = useCallback((): User | null => {
    return auth.currentUser ?? user;
  }, [user]);

  // Safely update or initialize gyms/{uid} root metadata without blocking subcollection writes
  const syncGymRootDoc = useCallback(
    async (
      activeUser: User,
      patch: Record<string, unknown>,
      label = 'gym profile',
    ): Promise<void> => {
      const uid = activeUser.uid;
      const path = `gyms/${uid}`;
      const gymRef = doc(db, path);
      try {
        if (gymDocExistsRef.current) {
          await updateDoc(gymRef, {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(
            gymRef,
            {
              gymId: uid,
              ownerId: uid,
              ownerEmail: (activeUser.email || '').trim().toLowerCase(),
              planType: 'trial',
              subscriptionStatus: 'trial',
              ...patch,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          gymDocExistsRef.current = true;
        }
      } catch (err) {
        // Retry once with setDoc merge if updateDoc threw not-found
        if (getFirestoreErrorCode(err) === 'not-found') {
          try {
            await setDoc(
              gymRef,
              {
                gymId: uid,
                ownerId: uid,
                ownerEmail: (activeUser.email || '').trim().toLowerCase(),
                planType: 'trial',
                subscriptionStatus: 'trial',
                ...patch,
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
            gymDocExistsRef.current = true;
            return;
          } catch (retryErr) {
            logFirestoreError(retryErr, OperationType.WRITE, path);
            const code = getFirestoreErrorCode(retryErr) || 'error';
            const detail = retryErr instanceof Error ? retryErr.message : String(retryErr);
            showToast(`Firestore error (${code}) updating ${label} at ${path}: ${detail}`, 'error');
            return;
          }
        }
        logFirestoreError(err, OperationType.WRITE, path);
        const code = getFirestoreErrorCode(err) || 'error';
        const detail = err instanceof Error ? err.message : String(err);
        showToast(`Firestore error (${code}) updating ${label} at ${path}: ${detail}`, 'error');
      }
    },
    [showToast],
  );

  // Watch Firebase Auth state — signed-in owners always stream live from Firestore under gyms/{uid}
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        gymDocExistsRef.current = false;
        staffDocsRef.current = [];
        trainerDocsRef.current = [];
        localStorage.setItem(LOCAL_MODE_PREF, 'cloud');
        setLoadingData(true);
        setStore({
          gymProfile: defaultGymProfile(firebaseUser.uid),
          members: [],
          payments: [],
          leads: [],
          trainers: [],
          attendance: [],
          ptAssignments: [],
          salaryPayments: [],
          templates: DEFAULT_TEMPLATES.map((t) => ({ ...t, ownerId: firebaseUser.uid })),
          membershipPlans: DEFAULT_MEMBERSHIP_PLANS.map((p) => ({ ...p, ownerId: firebaseUser.uid })),
        });
      } else {
        gymDocExistsRef.current = false;
        staffDocsRef.current = [];
        trainerDocsRef.current = [];
        setLoadingData(false);
        localStorage.setItem(LOCAL_MODE_PREF, 'local');
        setStore(defaultLocalState());
      }
    });
    return unsub;
  }, []);

  // Single unified real-time Firestore onSnapshot restore for the signed-in gym owner
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    const unsubs: Array<() => void> = [];
    const expectedKeys = [
      'gym',
      'members',
      'payments',
      'leads',
      'plans',
      'staff',
      'trainers',
      'attendance',
      'ptAssignments',
      'salaryPayments',
      'templates',
      'notices',
    ];
    const resolvedKeys = new Set<string>();
    let cancelled = false;
    let permToastShown = false;

    const markResolved = (key: string) => {
      if (cancelled) return;
      resolvedKeys.add(key);
      if (resolvedKeys.size >= expectedKeys.length) {
        setLoadingData(false);
      }
    };

    const handleListenError = (err: unknown, op: OperationType, path: string, key: string) => {
      logFirestoreError(err, op, path);
      const code = getFirestoreErrorCode(err) || 'error';
      const detail = err instanceof Error ? err.message : String(err);
      if (isPermissionDeniedError(err)) {
        if (!permToastShown) {
          permToastShown = true;
          showToast(
            `Firestore rules blocked (${code}) at ${path}: ${detail}`,
            'error',
          );
        }
      } else if (!isFirestoreUnavailableError(err)) {
        showToast(`Firestore read error (${code}) at ${path}: ${detail}`, 'error');
      }
      markResolved(key);
    };

    // Safety fallback so weak/offline gym internet never traps the user on the loading screen
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoadingData(false);
    }, 6000);

    const mergeStaffAndTrainers = () => {
      const merged = new Map<string, Trainer>();
      staffDocsRef.current.forEach((s) => merged.set(s.id, s));
      trainerDocsRef.current.forEach((t) => merged.set(t.id, t));
      setStore((prev) => ({ ...prev, trainers: Array.from(merged.values()) }));
    };

    const gymRef = doc(db, 'gyms', uid);
    unsubs.push(
      onSnapshot(
        gymRef,
        (snap) => {
          gymDocExistsRef.current = snap.exists();
          if (snap.exists()) {
            const data = snap.data() as Partial<GymProfile>;
            setStore((prev) => ({
              ...prev,
              gymProfile: {
                ...defaultGymProfile(uid),
                ...prev.gymProfile,
                gymName: data.gymName ?? prev.gymProfile.gymName,
                tagline: data.tagline ?? prev.gymProfile.tagline,
                address: data.address ?? prev.gymProfile.address,
                ownerPhone: data.ownerPhone ?? prev.gymProfile.ownerPhone,
                upiId: data.upiId ?? prev.gymProfile.upiId,
                paymentPhone: data.paymentPhone ?? prev.gymProfile.paymentPhone,
                qrCodeUrl: data.qrCodeUrl ?? prev.gymProfile.qrCodeUrl,
                logoUrl: data.logoUrl ?? prev.gymProfile.logoUrl,
                receiptCounter:
                  typeof data.receiptCounter === 'number'
                    ? data.receiptCounter
                    : prev.gymProfile.receiptCounter,
                ownerId: uid,
              },
            }));
          }
          // Wait for server-backed confirmation when cache is empty, or resolve immediately once present
          if (snap.exists() || !snap.metadata.fromCache) {
            markResolved('gym');
          }
        },
        (err) => handleListenError(err, OperationType.GET, `gyms/${uid}`, 'gym'),
      ),
    );

    const watchCol = <T extends { id: string }>(
      sub: string,
      max: number,
      apply: (rows: T[]) => void,
    ) => {
      const path = `gyms/${uid}/${sub}`;
      const q = query(collection(db, path), limit(max));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
            // Do NOT overwrite state with an empty offline-cache snapshot before Firestore server responds
            if (snap.metadata.fromCache && rows.length === 0) {
              return;
            }
            apply(rows);
            markResolved(sub);
          },
          (err) => handleListenError(err, OperationType.LIST, path, sub),
        ),
      );
    };

    watchCol<Member>('members', 500, (members) => {
      membersRef.current = members;
      setStore((prev) => ({ ...prev, members }));
    });
    watchCol<Payment>('payments', 500, (payments) => {
      setStore((prev) => ({
        ...prev,
        payments: [...payments].sort((a, b) =>
          (b.date + b.receiptNo).localeCompare(a.date + a.receiptNo),
        ),
      }));
    });
    watchCol<Lead>('leads', 300, (leads) => {
      setStore((prev) => ({ ...prev, leads }));
    });
    watchCol<Trainer>('staff', 100, (staffRows) => {
      staffDocsRef.current = staffRows;
      mergeStaffAndTrainers();
    });
    watchCol<Trainer>('trainers', 100, (trainerRows) => {
      trainerDocsRef.current = trainerRows;
      mergeStaffAndTrainers();
    });
    watchCol<AttendanceRecord>('attendance', 500, (attendance) => {
      setStore((prev) => ({ ...prev, attendance }));
    });
    watchCol<PTAssignment>('ptAssignments', 300, (ptAssignments) => {
      setStore((prev) => ({ ...prev, ptAssignments }));
    });
    watchCol<SalaryPayment>('salaryPayments', 300, (salaryPayments) => {
      setStore((prev) => ({
        ...prev,
        salaryPayments: [...salaryPayments].sort((a, b) => b.date.localeCompare(a.date)),
      }));
    });
    watchCol<PlanTemplate>('templates', 100, (templates) => {
      setStore((prev) => ({
        ...prev,
        templates:
          templates.length > 0
            ? templates
            : DEFAULT_TEMPLATES.map((t) => ({ ...t, ownerId: uid })),
      }));
    });
    watchCol<CustomPlan>('plans', 100, (membershipPlans) => {
      setStore((prev) => ({
        ...prev,
        membershipPlans:
          membershipPlans.length > 0
            ? [...membershipPlans].sort((a, b) => a.durationDays - b.durationDays || a.price - b.price)
            : DEFAULT_MEMBERSHIP_PLANS.map((p) => ({ ...p, ownerId: uid })),
      }));
    });
    // Ensure notices subcollection is explicitly listened to on login restore (SubscriptionContext holds UI state)
    unsubs.push(
      onSnapshot(
        query(collection(db, `gyms/${uid}/notices`), limit(50)),
        (snap) => {
          if (!snap.metadata.fromCache || snap.docs.length > 0) {
            markResolved('notices');
          }
        },
        (err) => handleListenError(err, OperationType.LIST, `gyms/${uid}/notices`, 'notices'),
      ),
    );

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      unsubs.forEach((u) => u());
    };
  }, [showToast, user?.uid]);

  const mapAuthError = (err: unknown): string => {
    const code = getFirestoreErrorCode(err);
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
      return 'Enable this sign-in method in Firebase Console → Authentication.';
    }
    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return 'Add this domain to Firebase Console → Authentication → Authorized Domains.';
    }
    if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
      return 'This Gmail is already registered. Please login instead.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      msg.includes('invalid-credential')
    ) {
      return 'Invalid email or password.';
    }
    if (code === 'auth/weak-password' || msg.includes('weak-password')) {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
      return 'Enter a valid email / Gmail address.';
    }
    return 'Authentication failed. Please try again.';
  };

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        showToast(`Signed in as ${cred.user.email}. Cloud sync active.`);
        return { ok: true, user: cred.user };
      } catch (err) {
        const error = mapAuthError(err);
        showToast(error, 'error');
        return { ok: false, error };
      }
    },
    [showToast],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        void sendEmailVerification(cred.user).catch(() => {
          // Optional verification link; don't block signup
        });
        showToast('Account created! Cloud sync active.', 'success');
        return { ok: true, user: cred.user };
      } catch (err) {
        const error = mapAuthError(err);
        showToast(error, 'error');
        return { ok: false, error };
      }
    },
    [showToast],
  );

  const sendPasswordReset = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetEmail(auth, email.trim().toLowerCase());
        showToast('Password reset link sent to your Gmail.');
        return { ok: true };
      } catch (err) {
        const error = mapAuthError(err);
        showToast(error, 'error');
        return { ok: false, error };
      }
    },
    [showToast],
  );

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
    } catch {
      // Ignore sign-out errors if no active Firebase user
    }
    gymDocExistsRef.current = false;
    setLoadingData(false);
    localStorage.setItem(LOCAL_MODE_PREF, 'local');
    setStore(defaultLocalState());
    showToast('Signed out successfully.');
  }, [showToast]);

  const enterLocalMode = useCallback(() => {
    if (user) {
      showToast('Offline cloud caching is already enabled for your account.', 'info');
      return;
    }
    localStorage.setItem(LOCAL_MODE_PREF, 'local');
    setStore(readLocalStore());
    showToast('Using offline device storage.');
  }, [showToast, user]);

  const updateGymProfile = useCallback(
    async (updates: Partial<Omit<GymProfile, 'ownerId' | 'receiptCounter'>>) => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const next: GymProfile = {
        ...store.gymProfile,
        ...updates,
        ownerId: effectiveOwnerId,
      };
      if (activeUser) {
        const path = `gyms/${activeUser.uid}`;
        const createDefaults = !gymDocExistsRef.current
          ? {
              gymId: activeUser.uid,
              ownerEmail: (activeUser.email || '').trim().toLowerCase(),
              planType: 'trial',
              subscriptionStatus: 'trial',
            }
          : {};
        try {
          await setDoc(
            doc(db, path),
            {
              ...createDefaults,
              ownerId: activeUser.uid,
              gymName: next.gymName.trim(),
              tagline: next.tagline.trim(),
              address: next.address.trim(),
              ownerPhone: next.ownerPhone.trim(),
              upiId: next.upiId.trim(),
              paymentPhone: (next.paymentPhone || '').trim(),
              qrCodeUrl: next.qrCodeUrl || '',
              logoUrl: next.logoUrl,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          gymDocExistsRef.current = true;
        } catch (err) {
          reportWriteError(err, OperationType.UPDATE, path, 'gym profile');
        }
        setStore((prev) => ({ ...prev, gymProfile: next }));
      } else {
        commitLocal((prev) => ({ ...prev, gymProfile: next }));
      }
      showToast('Gym branding saved.');
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast, store.gymProfile],
  );

  const saveMember = useCallback(
    async (
      data: Omit<Member, 'id' | 'ownerId'>,
      existingId?: string,
      initialPaymentMode: PaymentMode = 'UPI',
    ): Promise<{ member: Member; payment?: Payment }> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('mem');
      const member: Member = {
        id,
        ownerId: effectiveOwnerId,
        name: data.name.trim(),
        phone: data.phone.trim(),
        gender: data.gender === 'female' ? 'female' : 'male',
        plan: data.plan,
        totalFee: Math.max(0, Math.round(data.totalFee)),
        amountPaid: Math.max(0, Math.round(data.amountPaid)),
        startDate: data.startDate,
        expiryDate: data.expiryDate,
        notes: data.notes.trim(),
      };

      let payment: Payment | undefined;
      let nextCounter = store.gymProfile.receiptCounter;

      if (!existingId && member.amountPaid > 0) {
        nextCounter += 1;
        payment = {
          id: generateId('pay'),
          ownerId: effectiveOwnerId,
          memberId: member.id,
          memberName: member.name,
          memberPhone: member.phone,
          receiptNo: `REC-${nextCounter}`,
          date: getTodayISO(),
          plan: member.plan,
          expiryDate: member.expiryDate,
          totalFee: member.totalFee,
          amountPaidNow: member.amountPaid,
          remainingBalance: getMemberPending(member),
          paymentMode: initialPaymentMode,
        };
      }

      if (activeUser) {
        const uid = activeUser.uid;
        const memPath = `gyms/${uid}/members/${id}`;
        try {
          await setDoc(
            doc(db, memPath),
            {
              ownerId: uid,
              name: member.name,
              phone: member.phone,
              gender: member.gender,
              plan: member.plan,
              totalFee: member.totalFee,
              amountPaid: member.amountPaid,
              startDate: member.startDate,
              expiryDate: member.expiryDate,
              notes: member.notes,
              ...(!existingId ? { createdAt: serverTimestamp() } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(
            err,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            memPath,
            'member',
          );
        }

        if (payment) {
          const payPath = `gyms/${uid}/payments/${payment.id}`;
          try {
            await setDoc(doc(db, payPath), {
              ownerId: uid,
              memberId: payment.memberId,
              memberName: payment.memberName,
              memberPhone: payment.memberPhone,
              receiptNo: payment.receiptNo,
              date: payment.date,
              plan: payment.plan,
              expiryDate: payment.expiryDate,
              totalFee: payment.totalFee,
              amountPaidNow: payment.amountPaidNow,
              remainingBalance: payment.remainingBalance,
              paymentMode: payment.paymentMode,
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            reportWriteError(err, OperationType.CREATE, payPath, 'initial payment');
          }
        }

        const nextMembersCount = existingId
          ? membersRef.current.length
          : membersRef.current.some((m) => m.id === id)
            ? membersRef.current.length
            : membersRef.current.length + 1;
        await syncGymRootDoc(
          activeUser,
          {
            totalMembers: nextMembersCount,
            ...(payment ? { receiptCounter: nextCounter } : {}),
          },
          'totalMembers',
        );
      }

      const updater = (prev: LocalStoreState): LocalStoreState => {
        const nextMembers = existingId
          ? prev.members.map((m) => (m.id === id ? member : m))
          : prev.members.some((m) => m.id === id)
            ? prev.members.map((m) => (m.id === id ? member : m))
            : [member, ...prev.members];
        membersRef.current = nextMembers;
        return {
          ...prev,
          gymProfile: { ...prev.gymProfile, receiptCounter: nextCounter },
          members: nextMembers,
          payments: payment ? [payment, ...prev.payments] : prev.payments,
        };
      };

      if (activeUser) {
        setStore(updater);
      } else {
        commitLocal(updater);
      }

      showToast(existingId ? 'Member updated.' : 'Member added.');
      return { member, payment };
    },
    [
      commitLocal,
      getActiveUser,
      ownerId,
      reportWriteError,
      showToast,
      store.gymProfile.receiptCounter,
      syncGymRootDoc,
    ],
  );

  const deleteMember = useCallback(
    async (memberId: string) => {
      const activeUser = getActiveUser();
      const nextCount = membersRef.current.filter((m) => m.id !== memberId).length;
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/members/${memberId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'member deletion');
        }
        await syncGymRootDoc(activeUser, { totalMembers: nextCount }, 'totalMembers');
      }
      const updater = (prev: LocalStoreState): LocalStoreState => {
        const nextMembers = prev.members.filter((m) => m.id !== memberId);
        membersRef.current = nextMembers;
        return {
          ...prev,
          members: nextMembers,
        };
      };
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Member removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast, syncGymRootDoc],
  );

  const recordPayment = useCallback(
    async (member: Member, amountPaidNow: number, paymentMode: PaymentMode): Promise<Payment> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const cleanAmount = Math.max(1, Math.round(amountPaidNow));
      const newTotalPaid = Math.min(1000000, member.amountPaid + cleanAmount);
      const remainingBalance = Math.max(0, member.totalFee - newTotalPaid);
      const nextCounter = store.gymProfile.receiptCounter + 1;
      const payment: Payment = {
        id: generateId('pay'),
        ownerId: effectiveOwnerId,
        memberId: member.id,
        memberName: member.name,
        memberPhone: member.phone,
        receiptNo: `REC-${nextCounter}`,
        date: getTodayISO(),
        plan: member.plan,
        expiryDate: member.expiryDate,
        totalFee: member.totalFee,
        amountPaidNow: cleanAmount,
        remainingBalance,
        paymentMode,
      };

      if (activeUser) {
        const uid = activeUser.uid;
        const payPath = `gyms/${uid}/payments/${payment.id}`;
        try {
          await setDoc(doc(db, payPath), {
            ownerId: uid,
            memberId: payment.memberId,
            memberName: payment.memberName,
            memberPhone: payment.memberPhone,
            receiptNo: payment.receiptNo,
            date: payment.date,
            plan: payment.plan,
            expiryDate: payment.expiryDate,
            totalFee: payment.totalFee,
            amountPaidNow: payment.amountPaidNow,
            remainingBalance: payment.remainingBalance,
            paymentMode: payment.paymentMode,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          reportWriteError(err, OperationType.CREATE, payPath, 'payment');
        }

        const memPath = `gyms/${uid}/members/${member.id}`;
        try {
          await setDoc(
            doc(db, memPath),
            {
              amountPaid: newTotalPaid,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(err, OperationType.UPDATE, memPath, 'member balance');
        }

        await syncGymRootDoc(activeUser, { receiptCounter: nextCounter }, 'receiptCounter');
      }

      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        gymProfile: { ...prev.gymProfile, receiptCounter: nextCounter },
        members: prev.members.map((m) =>
          m.id === member.id ? { ...m, amountPaid: newTotalPaid } : m,
        ),
        payments: [payment, ...prev.payments],
      });

      if (activeUser) setStore(updater);
      else commitLocal(updater);

      showToast(`Payment saved. Receipt ${payment.receiptNo} ready.`);
      return payment;
    },
    [
      commitLocal,
      getActiveUser,
      ownerId,
      reportWriteError,
      showToast,
      store.gymProfile.receiptCounter,
      syncGymRootDoc,
    ],
  );

  const saveLead = useCallback(
    async (data: Omit<Lead, 'id' | 'ownerId'>, existingId?: string): Promise<Lead> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('lead');
      const lead: Lead = {
        id,
        ownerId: effectiveOwnerId,
        name: data.name.trim(),
        phone: data.phone.trim(),
        goal: data.goal,
        status: data.status,
        nextFollowUpDate: data.nextFollowUpDate,
        notes: data.notes.trim(),
      };
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/leads/${id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              name: lead.name,
              phone: lead.phone,
              goal: lead.goal,
              status: lead.status,
              nextFollowUpDate: lead.nextFollowUpDate,
              notes: lead.notes,
              ...(!existingId ? { createdAt: serverTimestamp() } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(
            err,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            path,
            'lead',
          );
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        leads: existingId ? prev.leads.map((l) => (l.id === id ? lead : l)) : [lead, ...prev.leads],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast(existingId ? 'Lead updated.' : 'Inquiry saved.');
      return lead;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deleteLead = useCallback(
    async (leadId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/leads/${leadId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'lead deletion');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        leads: prev.leads.filter((l) => l.id !== leadId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Lead removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const markLeadStatus = useCallback(
    async (lead: Lead, status: Lead['status']) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/leads/${lead.id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              status,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(err, OperationType.UPDATE, path, 'lead status');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        leads: prev.leads.map((l) => (l.id === lead.id ? { ...l, status } : l)),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
    },
    [commitLocal, getActiveUser, reportWriteError],
  );

  const saveTrainer = useCallback(
    async (data: Omit<Trainer, 'id' | 'ownerId'>, existingId?: string): Promise<Trainer> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('trn');
      const trainer: Trainer = {
        id,
        ownerId: effectiveOwnerId,
        name: data.name.trim(),
        phone: data.phone.trim(),
        role: data.role.trim() || 'Trainer',
        baseSalary: Math.max(0, Math.round(data.baseSalary)),
        workingDaysPerMonth: Math.max(1, Math.min(31, Math.round(data.workingDaysPerMonth))),
        joiningDate: data.joiningDate,
      };
      if (activeUser) {
        const uid = activeUser.uid;
        const payload = {
          ownerId: uid,
          name: trainer.name,
          phone: trainer.phone,
          role: trainer.role,
          baseSalary: trainer.baseSalary,
          workingDaysPerMonth: trainer.workingDaysPerMonth,
          joiningDate: trainer.joiningDate,
          ...(!existingId ? { createdAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        };
        const trainerPath = `gyms/${uid}/trainers/${id}`;
        try {
          await setDoc(doc(db, trainerPath), payload, { merge: true });
        } catch (err) {
          reportWriteError(
            err,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            trainerPath,
            'trainer',
          );
        }
        const staffPath = `gyms/${uid}/staff/${id}`;
        try {
          await setDoc(doc(db, staffPath), payload, { merge: true });
        } catch (err) {
          logFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, staffPath);
          const code = getFirestoreErrorCode(err) || 'error';
          const detail = err instanceof Error ? err.message : String(err);
          showToast(`Firestore error (${code}) saving staff mirror at ${staffPath}: ${detail}`, 'warning');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        trainers: existingId
          ? prev.trainers.map((t) => (t.id === id ? trainer : t))
          : [...prev.trainers, trainer],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast(existingId ? 'Trainer rules updated.' : 'Trainer added.');
      return trainer;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deleteTrainer = useCallback(
    async (trainerId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const uid = activeUser.uid;
        const trainerPath = `gyms/${uid}/trainers/${trainerId}`;
        try {
          await deleteDoc(doc(db, trainerPath));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, trainerPath, 'trainer deletion');
        }
        try {
          await deleteDoc(doc(db, `gyms/${uid}/staff/${trainerId}`));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `gyms/${uid}/staff/${trainerId}`);
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        trainers: prev.trainers.filter((t) => t.id !== trainerId),
        attendance: prev.attendance.filter((a) => a.trainerId !== trainerId),
        ptAssignments: prev.ptAssignments.filter((p) => p.trainerId !== trainerId),
        salaryPayments: prev.salaryPayments.filter((s) => s.trainerId !== trainerId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Trainer removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const setAttendanceStatus = useCallback(
    async (trainerId: string, date: string, status: AttendanceStatus) => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = `${trainerId}_${date}`;
      const month = date.slice(0, 7) || getCurrentMonthISO();
      const record: AttendanceRecord = { id, ownerId: effectiveOwnerId, trainerId, date, month, status };

      if (activeUser) {
        const path = `gyms/${activeUser.uid}/attendance/${id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              trainerId,
              date,
              month,
              status,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(err, OperationType.WRITE, path, 'attendance');
        }
      }

      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        attendance: prev.attendance.some((a) => a.id === id)
          ? prev.attendance.map((a) => (a.id === id ? record : a))
          : [...prev.attendance, record],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError],
  );

  const savePTAssignment = useCallback(
    async (data: Omit<PTAssignment, 'id' | 'ownerId'>, existingId?: string): Promise<PTAssignment> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('pt');
      const pt: PTAssignment = {
        id,
        ownerId: effectiveOwnerId,
        trainerId: data.trainerId,
        clientName: data.clientName.trim(),
        month: data.month,
        ptFee: Math.max(0, Math.round(data.ptFee)),
        commissionType: data.commissionType,
        commissionValue: Math.max(0, Number(data.commissionValue)),
        sessionsCount: Math.max(1, Math.round(data.sessionsCount)),
      };
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/ptAssignments/${id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              trainerId: pt.trainerId,
              clientName: pt.clientName,
              month: pt.month,
              ptFee: pt.ptFee,
              commissionType: pt.commissionType,
              commissionValue: pt.commissionValue,
              sessionsCount: pt.sessionsCount,
              ...(!existingId ? { createdAt: serverTimestamp() } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(
            err,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            path,
            'PT assignment',
          );
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        ptAssignments: existingId
          ? prev.ptAssignments.map((p) => (p.id === id ? pt : p))
          : [pt, ...prev.ptAssignments],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast(existingId ? 'PT plan updated.' : 'PT client assigned.');
      return pt;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deletePTAssignment = useCallback(
    async (ptId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/ptAssignments/${ptId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'PT entry');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        ptAssignments: prev.ptAssignments.filter((p) => p.id !== ptId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('PT entry removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const recordSalaryPayment = useCallback(
    async (data: Omit<SalaryPayment, 'id' | 'ownerId'>): Promise<SalaryPayment> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = generateId('sal');
      const sp: SalaryPayment = {
        id,
        ownerId: effectiveOwnerId,
        trainerId: data.trainerId,
        trainerName: data.trainerName,
        month: data.month,
        date: data.date,
        amount: Math.max(1, Math.round(data.amount)),
        paymentMode: data.paymentMode,
        kind: data.kind,
        notes: data.notes.trim(),
      };
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/salaryPayments/${id}`;
        try {
          await setDoc(doc(db, path), {
            ownerId: activeUser.uid,
            trainerId: sp.trainerId,
            trainerName: sp.trainerName,
            month: sp.month,
            date: sp.date,
            amount: sp.amount,
            paymentMode: sp.paymentMode,
            kind: sp.kind,
            notes: sp.notes,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          reportWriteError(err, OperationType.CREATE, path, 'salary payment');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        salaryPayments: [sp, ...prev.salaryPayments],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Salary payment recorded.');
      return sp;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deleteSalaryPayment = useCallback(
    async (paymentId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/salaryPayments/${paymentId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'salary entry');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        salaryPayments: prev.salaryPayments.filter((s) => s.id !== paymentId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Salary entry removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const saveTemplate = useCallback(
    async (data: Omit<PlanTemplate, 'id' | 'ownerId'>, existingId?: string): Promise<PlanTemplate> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('tpl');
      const tpl: PlanTemplate = {
        id,
        ownerId: effectiveOwnerId,
        title: data.title.trim(),
        category: data.category,
        goal: data.goal.trim() || 'General Fitness',
        content: data.content.trim(),
        isCustom: data.isCustom,
      };

      if (activeUser) {
        const path = `gyms/${activeUser.uid}/templates/${id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              title: tpl.title,
              category: tpl.category,
              goal: tpl.goal,
              content: tpl.content,
              isCustom: tpl.isCustom,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(err, OperationType.WRITE, path, 'template');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        templates: prev.templates.some((t) => t.id === id)
          ? prev.templates.map((t) => (t.id === id ? tpl : t))
          : [tpl, ...prev.templates],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Template saved.');
      return tpl;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deleteTemplate = useCallback(
    async (templateId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/templates/${templateId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'template deletion');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        templates: prev.templates.filter((t) => t.id !== templateId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Template removed.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const saveMembershipPlan = useCallback(
    async (data: Omit<CustomPlan, 'id' | 'ownerId'>, existingId?: string): Promise<CustomPlan> => {
      const activeUser = getActiveUser();
      const effectiveOwnerId = activeUser ? activeUser.uid : ownerId;
      const id = existingId || generateId('plan');
      const plan: CustomPlan = {
        id,
        ownerId: effectiveOwnerId,
        name: data.name.trim().slice(0, SCHEMA_LIMITS.PLAN_NAME_MAX),
        durationDays: Math.max(1, Math.min(1825, Math.round(data.durationDays))),
        price: Math.max(0, Math.min(1000000, Math.round(data.price))),
        tag: data.tag.trim().slice(0, SCHEMA_LIMITS.PLAN_TAG_MAX),
        description: data.description.trim().slice(0, SCHEMA_LIMITS.PLAN_DESC_MAX),
      };

      if (activeUser) {
        const path = `gyms/${activeUser.uid}/plans/${id}`;
        try {
          await setDoc(
            doc(db, path),
            {
              ownerId: activeUser.uid,
              name: plan.name,
              durationDays: plan.durationDays,
              price: plan.price,
              tag: plan.tag,
              description: plan.description,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (err) {
          reportWriteError(err, OperationType.WRITE, path, 'membership plan');
        }
      }

      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        membershipPlans: prev.membershipPlans.some((p) => p.id === id)
          ? prev.membershipPlans.map((p) => (p.id === id ? plan : p))
          : [...prev.membershipPlans, plan],
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast(existingId ? 'Membership plan updated.' : 'Membership plan created.');
      return plan;
    },
    [commitLocal, getActiveUser, ownerId, reportWriteError, showToast],
  );

  const deleteMembershipPlan = useCallback(
    async (planId: string) => {
      const activeUser = getActiveUser();
      if (activeUser) {
        const path = `gyms/${activeUser.uid}/plans/${planId}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (err) {
          reportWriteError(err, OperationType.DELETE, path, 'membership plan deletion');
        }
      }
      const updater = (prev: LocalStoreState): LocalStoreState => ({
        ...prev,
        membershipPlans: prev.membershipPlans.filter((p) => p.id !== planId),
      });
      if (activeUser) setStore(updater);
      else commitLocal(updater);
      showToast('Membership plan deleted.');
    },
    [commitLocal, getActiveUser, reportWriteError, showToast],
  );

  const clearAllData = useCallback(async () => {
    const activeUser = getActiveUser();
    if (activeUser) {
      const uid = activeUser.uid;
      try {
        const docRefs = [
          ...store.members.map((m) => doc(db, `gyms/${uid}/members/${m.id}`)),
          ...store.payments.map((p) => doc(db, `gyms/${uid}/payments/${p.id}`)),
          ...store.leads.map((l) => doc(db, `gyms/${uid}/leads/${l.id}`)),
          ...store.trainers.map((t) => doc(db, `gyms/${uid}/trainers/${t.id}`)),
          ...store.trainers.map((t) => doc(db, `gyms/${uid}/staff/${t.id}`)),
          ...store.attendance.map((a) => doc(db, `gyms/${uid}/attendance/${a.id}`)),
          ...store.ptAssignments.map((p) => doc(db, `gyms/${uid}/ptAssignments/${p.id}`)),
          ...store.salaryPayments.map((s) => doc(db, `gyms/${uid}/salaryPayments/${s.id}`)),
        ];
        // Chunk deletes into batches of 400 to respect Firestore's 500-op batch limit
        for (let i = 0; i < docRefs.length; i += 400) {
          const chunk = docRefs.slice(i, i + 400);
          const batch = writeBatch(db);
          chunk.forEach((ref) => batch.delete(ref));
          await batch.commit();
        }
        await syncGymRootDoc(activeUser, { totalMembers: 0 }, 'totalMembers');
      } catch (err) {
        reportWriteError(err, OperationType.DELETE, `gyms/${uid}`, 'workspace clear');
      }
    }
    membersRef.current = [];
    const updater = (prev: LocalStoreState): LocalStoreState => ({
      ...prev,
      members: [],
      payments: [],
      leads: [],
      trainers: [],
      attendance: [],
      ptAssignments: [],
      salaryPayments: [],
    });
    if (activeUser) setStore(updater);
    else commitLocal(updater);
    showToast('Workspace cleared.');
  }, [
    commitLocal,
    getActiveUser,
    reportWriteError,
    showToast,
    store.attendance,
    store.leads,
    store.members,
    store.payments,
    store.ptAssignments,
    store.salaryPayments,
    store.trainers,
    syncGymRootDoc,
  ]);

  const value = useMemo<GymContextValue>(
    () => ({
      authReady,
      user,
      storageMode,
      loadingData,
      gymProfile: store.gymProfile,
      members: store.members,
      payments: store.payments,
      leads: store.leads,
      trainers: store.trainers,
      attendance: store.attendance,
      ptAssignments: store.ptAssignments,
      salaryPayments: store.salaryPayments,
      templates: store.templates,
      membershipPlans: store.membershipPlans,
      toasts,
      showToast,
      dismissToast,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      signOut,
      enterLocalMode,
      needsEmailVerification,
      updateGymProfile,
      saveMember,
      deleteMember,
      recordPayment,
      saveLead,
      deleteLead,
      markLeadStatus,
      saveTrainer,
      deleteTrainer,
      setAttendanceStatus,
      savePTAssignment,
      deletePTAssignment,
      recordSalaryPayment,
      deleteSalaryPayment,
      saveTemplate,
      deleteTemplate,
      saveMembershipPlan,
      deleteMembershipPlan,
      clearAllData,
    }),
    [
      authReady,
      clearAllData,
      deleteLead,
      deleteMember,
      deleteMembershipPlan,
      deletePTAssignment,
      deleteSalaryPayment,
      deleteTemplate,
      deleteTrainer,
      dismissToast,
      enterLocalMode,
      loadingData,
      markLeadStatus,
      needsEmailVerification,
      recordPayment,
      recordSalaryPayment,
      saveLead,
      saveMember,
      saveMembershipPlan,
      savePTAssignment,
      saveTemplate,
      saveTrainer,
      sendPasswordReset,
      setAttendanceStatus,
      showToast,
      signInWithEmail,
      signOut,
      signUpWithEmail,
      storageMode,
      store,
      toasts,
      updateGymProfile,
      user,
    ],
  );

  return <GymContext.Provider value={value}>{children}</GymContext.Provider>;
}

export function useGym(): GymContextValue {
  const ctx = useContext(GymContext);
  if (!ctx) throw new Error('useGym must be used within GymProvider');
  return ctx;
}
