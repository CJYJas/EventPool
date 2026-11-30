import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import {
  INITIAL_ACCESS_REQUESTS,
  INITIAL_CLUBS,
  INITIAL_EVENTS,
  INITIAL_REQUESTS,
  INITIAL_RESOURCES,
  REFERENCE_TODAY,
} from '../data/seedData';
import type {
  AppView,
  BorrowRequest,
  Club,
  ClubAccessRequest,
  ClubEvent,
  CurrentUser,
  Resource,
  ResourceAvailability,
  ResourceCategory,
} from '../types/eventpool';
import { setUnauthorizedHandler } from '../services/api';
import { describeAuthError, restoreSession, signIn, signOut, type AuthFailureCode } from '../services/auth';
import { checkViewAccess, homeViewFor } from './viewAccess';

const STORAGE_KEY = 'eventpool_um_state_v5';

interface PersistedState {
  clubs: Club[];
  events: ClubEvent[];
  resources: Resource[];
  requests: BorrowRequest[];
  accessRequests: ClubAccessRequest[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (
        parsed &&
        Array.isArray(parsed.clubs) &&
        Array.isArray(parsed.resources) &&
        Array.isArray(parsed.events)
      ) {
        const seedClubMap = new Map(INITIAL_CLUBS.map((c) => [c.id, c]));
        // currentUser is intentionally not restored from storage: identity comes only from the verified backend profile.
        return {
          clubs: parsed.clubs.map((club) => {
            const seed = seedClubMap.get(club.id);
            if (!seed) return club;
            return {
              ...club,
              logoUrl: 'logoUrl' in club ? club.logoUrl : seed.logoUrl,
            };
          }),
          events: parsed.events,
          resources: parsed.resources,
          requests: parsed.requests,
          accessRequests: parsed.accessRequests,
        };
      }
    }
  } catch {
    // Fallback to seed data
  }
  return {
    clubs: INITIAL_CLUBS,
    events: INITIAL_EVENTS,
    resources: INITIAL_RESOURCES,
    requests: INITIAL_REQUESTS,
    accessRequests: INITIAL_ACCESS_REQUESTS,
  };
}

export function getResourceAvailability(
  resource: Resource,
  club?: Club
): ResourceAvailability {
  if (club && club.status === 'Inactive') return 'Unavailable';
  if (resource.manualUnavailable || resource.archived) return 'Unavailable';
  if (resource.availableUnits > 0) return 'Available';
  if (resource.reservedUnits > 0) return 'Reserved';
  if (resource.borrowedUnits > 0) return 'Borrowed';
  return 'Unavailable';
}

export function isRequestOverdue(req: BorrowRequest): boolean {
  if (!['Approved', 'Borrowed', 'Return Pending'].includes(req.status)) {
    return false;
  }
  return req.expectedReturnDate < REFERENCE_TODAY;
}

export function getOverdueDays(req: BorrowRequest): number {
  if (!isRequestOverdue(req)) return 0;
  const due = new Date(req.expectedReturnDate).getTime();
  const today = new Date(REFERENCE_TODAY).getTime();
  return Math.max(1, Math.round((today - due) / (1000 * 60 * 60 * 24)));
}

interface CreateClubInput {
  name: string;
  acronym: string;
  categoryFocus: string;
  description: string;
  storageLocation: string;
  contactEmail: string;
  picPhone: string;
  representativeName: string;
  representativeEmail: string;
  password: string;
}

interface UpdateClubInput {
  name: string;
  acronym: string;
  categoryFocus: string;
  description: string;
  storageLocation: string;
  contactEmail: string;
  picPhone: string;
  representativeName: string;
  representativeEmail: string;
  logoUrl?: string;
}

interface UpdateOwnClubProfileInput {
  name: string;
  description: string;
  contactEmail: string;
  picPhone: string;
  storageLocation: string;
  logoUrl?: string;
}

interface CreateEventInput {
  clubId: string;
  name: string;
  date: string;
  purpose: string;
  description?: string;
}

interface AddResourceInput {
  clubId: string;
  name: string;
  category: ResourceCategory;
  condition: 'Excellent' | 'Good' | 'Fair';
  location: string;
  totalUnits: number;
  description: string;
  remarks: string;
  estimatedUnitCostRM?: number;
  estimatedUnitWeightKg?: number;
  imageUrl: string;
}

interface SubmitBorrowInput {
  resourceId: string;
  eventId?: string;
  eventName: string;
  requestedQuantity: number;
  purpose: string;
  wouldOtherwisePurchase: boolean;
  remarks?: string;
  pickupDate: string;
  expectedReturnDate: string;
}

interface LoginResult {
  ok: boolean;
  error?: string;
  code?: AuthFailureCode;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  blocked?: boolean;
}

interface AppContextValue {
  clubs: Club[];
  events: ClubEvent[];
  resources: Resource[];
  requests: BorrowRequest[];
  accessRequests: ClubAccessRequest[];
  currentUser: CurrentUser | null;
  currentView: AppView;
  selectedClubId: string | null;
  selectedResourceId: string | null;
  selectedRequestId: string | null;
  marketplaceSearch: string;
  toastMessage: string | null;
  /** False until the stored session (if any) has been checked against the backend. */
  authReady: boolean;
  clubLoading: boolean;
  /** Remember resources/clubs fetched from the API so detail pages can look them up by id. Not persisted. */
  cacheRemoteData: (data: { resources?: Resource[]; clubs?: Club[] }) => void;
  setMarketplaceSearch: (value: string) => void;
  showToast: (msg: string) => void;
  navigate: (
    view: AppView,
    options?: {
      clubId?: string;
      resourceId?: string;
      requestId?: string;
      search?: string;
    }
  ) => void;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => void;
  // Admin club management
  createClubAccount: (input: CreateClubInput) => { ok: boolean; error?: string; club?: Club };
  updateClubDetails: (clubId: string, input: UpdateClubInput) => void;
  updateOwnClubProfile: (clubId: string, input: UpdateOwnClubProfileInput) => { ok: boolean; error?: string };
  deactivateClub: (clubId: string) => void;
  reactivateClub: (clubId: string) => void;
  processAccessRequest: (id: string, action: 'approve' | 'decline') => void;
  // Events
  createEvent: (input: CreateEventInput) => ClubEvent;
  updateEvent: (eventId: string, input: Omit<CreateEventInput, 'clubId'>) => void;
  deleteEvent: (eventId: string) => { ok: boolean; error?: string };
  // Public access request
  submitClubAccessRequest: (input: {
    clubName: string;
    representativeName: string;
    email: string;
  }) => void;
  // Borrowing & inventory lifecycle
  submitBorrowRequest: (input: SubmitBorrowInput) => ActionResult;
  approveBorrowRequest: (requestId: string) => Promise<ActionResult>;
  rejectBorrowRequest: (requestId: string, reason?: string) => Promise<ActionResult>;
  cancelBorrowRequest: (requestId: string, reason?: string) => Promise<ActionResult>;
  markPickedUp: (requestId: string) => Promise<ActionResult>;
  markReturned: (requestId: string) => Promise<ActionResult>;
  confirmReturnVerification: (
    requestId: string,
    counts: { reusable: number; damaged: number; missing: number }
  ) => Promise<ActionResult>;
  addResource: (input: AddResourceInput) => Promise<{ ok: boolean; error?: string; resource?: Resource }>;
  editResourceQuantity: (resourceId: string, newTotal: number) => Promise<ActionResult>;
  updateResource: (resourceId: string, input: Partial<AddResourceInput>) => Promise<ActionResult>;
  uploadResourceImage: (resourceId: string, file: File) => Promise<ActionResult>;
  toggleResourceAvailability: (resourceId: string) => Promise<ActionResult>;
  archiveResource: (resourceId: string) => Promise<ActionResult>;
  resetDemoData: () => Promise<void>;
  getClubById: (id?: string | null) => Club | undefined;
  fetchClubById: (clubId: string) => Promise<Club | undefined>;
  getResourceById: (id?: string | null) => Resource | undefined;
  getRequestById: (id?: string | null) => BorrowRequest | undefined;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function mapApiClub(c: any): Club {
  return {
    id: c.clubId,
    name: c.clubName,
    acronym:
      c.acronym || c.clubName.split(' ').map((w: string) => w[0]).join('').slice(0, 6).toUpperCase(),
    categoryFocus: c.categoryFocus || 'Student Activity',
    description: c.description || '',
    storageLocation: c.storageLocation || 'UM Campus',
    contactEmail: c.contactEmail || '',
    picPhone: c.picContactNum || '',
    representativeName: c.representativeName || `${c.clubName} Rep`,
    representativeEmail: c.contactEmail || '',
    password: '',
    status: c.isActive === false ? 'Inactive' : 'Active',
    logoUrl: c.logoUrl || c.logoURL || undefined,
    createdAt: c.createdAt || new Date().toISOString(),
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [marketplaceSearch, setMarketplaceSearch] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [clubLoading, setClubLoading] = useState(false);
  const [remoteResources, setRemoteResources] = useState<Resource[]>([]);
  const [remoteClubs, setRemoteClubs] = useState<Club[]>([]);

  const cacheRemoteData: AppContextValue['cacheRemoteData'] = useCallback((data) => {
    const merge = <T extends { id: string }>(prev: T[], incoming: T[]) => {
      const byId = new Map(prev.map((x) => [x.id, x]));
      incoming.forEach((x) => byId.set(x.id, x));
      return Array.from(byId.values());
    };
    if (data.resources?.length) setRemoteResources((prev) => merge(prev, data.resources!));
    if (data.clubs?.length) setRemoteClubs((prev) => merge(prev, data.clubs!));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Synchronize with backend API when backend is running
  const refreshBackendData = useCallback(async () => {
    try {
      const health = await api.health();
      if (!health.success) return;

      const [clubsRes, resourcesRes, eventsRes, borrowingRes] = await Promise.all([
        api.clubs.getAll(),
        api.resources.getAll({ limit: 100 }),
        api.events.getAll(),
        api.borrowing.getAll({ limit: 100 }),
      ]);

      setState((prev) => {
        let updatedClubs = [...prev.clubs];
        if (clubsRes.success && Array.isArray(clubsRes.data) && clubsRes.data.length > 0) {
          const apiClubs: Club[] = clubsRes.data.map(mapApiClub);
          const apiClubIds = new Set(apiClubs.map((c) => c.id));
          updatedClubs = [...apiClubs, ...prev.clubs.filter((c) => !apiClubIds.has(c.id))];
        }

        let updatedResources = [...prev.resources];
        if (resourcesRes.success && resourcesRes.data?.items) {
          const apiResources: Resource[] = resourcesRes.data.items.map((r: any) => ({
            id: r.resourceId,
            clubId: r.clubId,
            name: r.itemName,
            category: (r.category || 'Electronics') as ResourceCategory,
            totalUnits: r.totalQuantity,
            availableUnits: r.availableQuantity,
            reservedUnits: r.reservedQuantity || 0,
            borrowedUnits: r.borrowedQuantity || 0,
            condition: (r.condition || 'Good') as any,
            location: r.location || '',
            description: r.description || '',
            remarks: r.remarks || '',
            images: r.imageURL ? [r.imageURL] : [],
            archived: r.isArchived || false,
            manualUnavailable: r.isTemporarilyUnavailable || false,
            estimatedUnitCostRM: r.estimatedUnitCost,
            estimatedUnitWeightKg: r.estimatedUnitWeight,
            createdAt: r.createdAt || new Date().toISOString(),
          }));
          const apiResIds = new Set(apiResources.map((r) => r.id));
          updatedResources = [...apiResources, ...prev.resources.filter((r) => !apiResIds.has(r.id))];
        }

        let updatedEvents = [...prev.events];
        if (eventsRes.success && Array.isArray(eventsRes.data)) {
          const apiEvents: ClubEvent[] = eventsRes.data.map((e: any) => ({
            id: e.eventId,
            clubId: e.clubId,
            name: e.eventName,
            date: e.eventDate,
            purpose: e.purpose,
            description: e.description,
            createdAt: e.createdAt,
          }));
          const apiEventIds = new Set(apiEvents.map((e) => e.id));
          updatedEvents = [...apiEvents, ...prev.events.filter((e) => !apiEventIds.has(e.id))];
        }

        let updatedRequests = [...prev.requests];
        const rawData = borrowingRes.success ? (borrowingRes.data as any) : null;
        const rawReqs = rawData?.requests || rawData?.items || (Array.isArray(rawData) ? rawData : []);
        if (rawReqs && rawReqs.length > 0) {
          const apiRequests: BorrowRequest[] = rawReqs.map((r: any) => {
            const event = updatedEvents.find((e) => e.id === r.eventId);
            return {
              id: r.requestId || r.id,
              resourceId: r.resourceId,
              ownerClubId: r.ownerClubId,
              borrowerClubId: r.requesterClubId || r.borrowerClubId,
              eventId: r.eventId,
              eventName: event?.name || r.eventName || 'Club Event',
              requestedQuantity: r.quantity ?? r.requestedQuantity ?? 1,
              purpose: r.purpose || '',
              wouldOtherwisePurchase: Boolean(r.wouldHavePurchased ?? r.wouldOtherwisePurchase),
              remarks: r.remarks || '',
              pickupDate: r.pickupDate,
              expectedReturnDate: r.expectedReturnDate,
              status: r.status,
              createdAt: r.createdAt,
              updatedAt: r.updatedAt || r.createdAt,
              returnedDate: r.actualReturnDate || r.returnedDate,
              verification:
                r.usableQuantity !== undefined || r.verification
                  ? {
                      reusable: r.usableQuantity ?? r.verification?.reusable ?? 0,
                      damaged: r.damagedQuantity ?? r.verification?.damaged ?? 0,
                      missing: r.missingQuantity ?? r.verification?.missing ?? 0,
                      verifiedAt: r.updatedAt || r.createdAt || '',
                    }
                  : undefined,
              rejectionReason: r.rejectionRemarks || r.rejectionReason,
            };
          });
          const apiReqIds = new Set(apiRequests.map((r) => r.id));
          updatedRequests = [...apiRequests, ...prev.requests.filter((r) => !apiReqIds.has(r.id))];
        }

        return {
          ...prev,
          clubs: updatedClubs,
          resources: updatedResources,
          events: updatedEvents,
          requests: updatedRequests,
        };
      });
    } catch {
      // Fallback silently to local state when backend is offline
    }
  }, []);

  // P0 (BUG-005): Fetch GET /api/clubs/:clubId, cache in remoteClubs & state, never fall back to a fixture club
  const fetchClubById = useCallback(async (clubId: string): Promise<Club | undefined> => {
    if (!clubId) return undefined;
    setClubLoading(true);
    try {
      const res = await api.clubs.getById(clubId);
      if (res.success && res.data) {
        const club = mapApiClub(res.data);
        setRemoteClubs((prev) => [club, ...prev.filter((x) => x.id !== club.id)]);
        setState((prev) => ({
          ...prev,
          clubs: [club, ...prev.clubs.filter((x) => x.id !== club.id)],
        }));
        return club;
      }
    } catch {
      // Do not substitute a fixture club
    } finally {
      setClubLoading(false);
    }
    return undefined;
  }, []);

  useEffect(() => {
    refreshBackendData();
  }, [refreshBackendData]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Restore the session from a stored token by asking the backend who it belongs to.
  useEffect(() => {
    let cancelled = false;
    restoreSession().then(async (user) => {
      if (cancelled) return;
      if (user) {
        setCurrentUser(user);
        if (user.clubId) {
          await fetchClubById(user.clubId);
        }
        await refreshBackendData();
      }
      if (!cancelled) setAuthReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchClubById, refreshBackendData]);

  useEffect(() => {
    if (currentUser?.clubId) {
      fetchClubById(currentUser.clubId);
    }
  }, [currentUser?.clubId, fetchClubById]);

  // Any API call rejected as expired/disabled signs the user out.
  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      setCurrentUser(null);
      setCurrentView('home');
      setToastMessage(
        reason === 'disabled'
          ? 'Your account has been disabled. Contact UM Admin.'
          : 'Your session has expired. Please log in again.'
      );
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const showToast = (msg: string) => setToastMessage(msg);

  const navigate: AppContextValue['navigate'] = (view, options) => {
    if (checkViewAccess(view, currentUser) === 'login_required') {
      setCurrentView('home');
      showToast('Please log in to continue.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (options?.clubId !== undefined) setSelectedClubId(options.clubId);
    if (options?.resourceId !== undefined) setSelectedResourceId(options.resourceId);
    if (options?.requestId !== undefined) setSelectedRequestId(options.requestId);
    if (options?.search !== undefined) setMarketplaceSearch(options.search);
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const login: AppContextValue['login'] = async (email, password) => {
    try {
      const user = await signIn(email, password);
      setCurrentUser(user);
      if (user.clubId) {
        await fetchClubById(user.clubId);
      }
      setCurrentView(homeViewFor(user));
      showToast(`Signed in as ${user.name}.`);
      await refreshBackendData();
      return { ok: true };
    } catch (err) {
      const failure = describeAuthError(err);
      return { ok: false, code: failure.code, error: failure.message };
    }
  };

  const logout = () => {
    signOut();
    setCurrentUser(null);
    setCurrentView('home');
    showToast('Signed out of EventPool.');
  };

  const createClubAccount: AppContextValue['createClubAccount'] = (input) => {
    const cleanEmail = input.representativeEmail.trim().toLowerCase();
    const duplicate = state.clubs.some(
      (c) => c.representativeEmail.toLowerCase() === cleanEmail
    );
    if (duplicate) {
      return {
        ok: false,
        error: 'A club account with this UM representative email already exists.',
      };
    }

    const newClub: Club = {
      id: `club-${Date.now()}`,
      name: input.name.trim(),
      acronym: input.acronym.trim(),
      categoryFocus: input.categoryFocus.trim() || 'Student Organization',
      description: input.description.trim(),
      storageLocation: input.storageLocation.trim(),
      contactEmail: (input.contactEmail || input.representativeEmail).trim(),
      picPhone: input.picPhone.trim() || '+60 12-000 0000',
      representativeName: input.representativeName.trim(),
      representativeEmail: input.representativeEmail.trim(),
      password: input.password || 'password123',
      status: 'Active',
      createdAt: REFERENCE_TODAY,
    };

    setState((prev) => ({
      ...prev,
      clubs: [newClub, ...prev.clubs],
    }));
    showToast(`Club account "${newClub.acronym}" created and activated.`);
    return { ok: true, club: newClub };
  };

  const updateClubDetails: AppContextValue['updateClubDetails'] = (clubId, input) => {
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId
          ? {
              ...c,
              name: input.name.trim(),
              acronym: input.acronym.trim(),
              categoryFocus: input.categoryFocus.trim(),
              description: input.description.trim(),
              storageLocation: input.storageLocation.trim(),
              contactEmail: input.contactEmail.trim(),
              picPhone: input.picPhone.trim(),
              representativeName: input.representativeName.trim(),
              representativeEmail: input.representativeEmail.trim(),
              ...(input.logoUrl !== undefined
                ? { logoUrl: input.logoUrl }
                : {}),
            }
          : c
      ),
    }));
    showToast('Club details updated.');
  };

  const updateOwnClubProfile: AppContextValue['updateOwnClubProfile'] = (
    clubId,
    input
  ) => {
    if (
      currentUser?.role !== 'club_rep' ||
      currentUser.clubId !== clubId
    ) {
      return {
        ok: false,
        error: 'Only this club’s authorized representative can update its profile.',
      };
    }
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId
          ? {
              ...c,
              name: input.name.trim(),
              description: input.description.trim(),
              contactEmail: input.contactEmail.trim(),
              picPhone: input.picPhone.trim(),
              storageLocation: input.storageLocation.trim(),
              ...(input.logoUrl !== undefined
                ? { logoUrl: input.logoUrl }
                : {}),
            }
          : c
      ),
    }));
    showToast('Club profile saved.');
    return { ok: true };
  };

  const deactivateClub: AppContextValue['deactivateClub'] = (clubId) => {
    const club = state.clubs.find((c) => c.id === clubId);
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId ? { ...c, status: 'Inactive' } : c
      ),
    }));
    showToast(`${club?.acronym || 'Club'} has been deactivated and set to Inactive.`);
  };

  const reactivateClub: AppContextValue['reactivateClub'] = (clubId) => {
    const club = state.clubs.find((c) => c.id === clubId);
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId ? { ...c, status: 'Active' } : c
      ),
    }));
    showToast(`${club?.acronym || 'Club'} has been reactivated.`);
  };

  const processAccessRequest: AppContextValue['processAccessRequest'] = (id, action) => {
    const target = state.accessRequests.find((r) => r.id === id);
    if (!target) return;

    if (action === 'decline') {
      setState((prev) => ({
        ...prev,
        accessRequests: prev.accessRequests.map((r) =>
          r.id === id ? { ...r, status: 'Declined' } : r
        ),
      }));
      showToast(`Declined club access request from ${target.clubName}.`);
      return;
    }

    const acronym =
      target.clubName
        .split(' ')
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 8) || target.clubName.slice(0, 8);

    const createdClub: Club = {
      id: `club-${Date.now()}`,
      name: target.clubName,
      acronym,
      categoryFocus: 'Student Organization',
      description: `Verified Universiti Malaya student organization represented by ${target.representativeName}.`,
      storageLocation: 'UM Student Activity Centre',
      contactEmail: target.email,
      picPhone: '+60 12-000 0000',
      representativeName: target.representativeName,
      representativeEmail: target.email,
      password: 'password123',
      status: 'Active',
      createdAt: REFERENCE_TODAY,
    };

    setState((prev) => ({
      ...prev,
      accessRequests: prev.accessRequests.map((r) =>
        r.id === id ? { ...r, status: 'Approved' } : r
      ),
      clubs: [createdClub, ...prev.clubs],
    }));
    showToast(`Approved access request and activated ${target.clubName}.`);
  };

  const createEvent: AppContextValue['createEvent'] = (input) => {
    const newEvt: ClubEvent = {
      id: `evt-${Date.now()}`,
      clubId: input.clubId,
      name: input.name.trim(),
      date: input.date,
      purpose: input.purpose.trim(),
      description: input.description?.trim() || undefined,
      createdAt: REFERENCE_TODAY,
    };
    setState((prev) => ({
      ...prev,
      events: [newEvt, ...prev.events],
    }));
    showToast(`Event "${newEvt.name}" created.`);
    return newEvt;
  };

  const updateEvent: AppContextValue['updateEvent'] = (eventId, input) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              name: input.name.trim(),
              date: input.date,
              purpose: input.purpose.trim(),
              description: input.description?.trim() || undefined,
            }
          : ev
      ),
    }));
    showToast('Event updated.');
  };

  const deleteEvent: AppContextValue['deleteEvent'] = (eventId) => {
    const linkedRequest = state.requests.find(
      (r) => r.eventId === eventId && !['returned', 'rejected', 'cancelled'].includes(r.status)
    );
    if (linkedRequest) {
      const resName = state.resources.find((r) => r.id === linkedRequest.resourceId)?.name || 'resource';
      const msg = `Cannot delete event: it is associated with an active borrow request (${resName}).`;
      showToast(msg);
      return { ok: false, error: msg };
    }
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== eventId),
    }));
    showToast('Event deleted.');
    return { ok: true };
  };

  const submitClubAccessRequest: AppContextValue['submitClubAccessRequest'] = (input) => {
    const newReq: ClubAccessRequest = {
      id: `acc-${Date.now()}`,
      clubName: input.clubName.trim(),
      representativeName: input.representativeName.trim(),
      email: input.email.trim(),
      status: 'Pending',
      submittedAt: REFERENCE_TODAY,
    };
    setState((prev) => ({
      ...prev,
      accessRequests: [newReq, ...prev.accessRequests],
    }));
  };

  const submitBorrowRequest: AppContextValue['submitBorrowRequest'] = (input) => {
    const resource = state.resources.find((r) => r.id === input.resourceId);
    if (!resource) return { ok: false, error: 'Resource not found.' };

    const borrowerClubId = currentUser?.clubId;
    if (!borrowerClubId) {
      return { ok: false, error: 'Your account is not linked to a club yet.' };
    }
    if (borrowerClubId === resource.clubId) {
      return { ok: false, error: 'You cannot borrow equipment owned by your own club.' };
    }
    if (input.requestedQuantity < 1 || input.requestedQuantity > resource.availableUnits) {
      return {
        ok: false,
        error: `Requested quantity must be between 1 and ${resource.availableUnits}.`,
      };
    }
    if (input.expectedReturnDate <= input.pickupDate) {
      return {
        ok: false,
        error: 'Expected return date must be after the pickup date.',
      };
    }

    const newReq: BorrowRequest = {
      id: `req-${Date.now()}`,
      resourceId: resource.id,
      ownerClubId: resource.clubId,
      borrowerClubId,
      eventId: input.eventId,
      eventName: input.eventName.trim(),
      requestedQuantity: input.requestedQuantity,
      purpose: input.purpose.trim(),
      wouldOtherwisePurchase: input.wouldOtherwisePurchase,
      remarks: input.remarks?.trim() || undefined,
      pickupDate: input.pickupDate,
      expectedReturnDate: input.expectedReturnDate,
      status: 'Pending',
      createdAt: REFERENCE_TODAY,
      updatedAt: REFERENCE_TODAY,
    };

    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
    }));
    showToast('Borrowing request submitted (Pending owner approval).');
    return { ok: true };
  };

  // ── P0: Owner & Lifecycle Actions (Strictly API-backed, NO fake local fallbacks) ──

  const approveBorrowRequest: AppContextValue['approveBorrowRequest'] = async (requestId) => {
    const res = await api.borrowing.approve(requestId);
    if (res.success) {
      showToast('Borrowing request approved. Stock has been reserved.');
      await refreshBackendData();
      return { ok: true };
    }
    const code = res.error?.code;
    const errMsg =
      code === 'HTTP_409' || code === 'QUANTITY_CONFLICT' || code === 'INVALID_STATUS_TRANSITION'
        ? res.message || 'Conflict (409): Insufficient stock or request status already changed.'
        : res.message || 'Failed to approve borrowing request.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  const rejectBorrowRequest: AppContextValue['rejectBorrowRequest'] = async (requestId, reason) => {
    const res = await api.borrowing.reject(requestId, reason);
    if (res.success) {
      showToast('Borrowing request rejected and saved to history.');
      await refreshBackendData();
      return { ok: true };
    }
    const code = res.error?.code;
    const errMsg =
      code === 'HTTP_409' || code === 'INVALID_STATUS_TRANSITION'
        ? res.message || 'Conflict (409): This request can no longer be rejected.'
        : res.message || 'Failed to reject borrowing request.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  const cancelBorrowRequest: AppContextValue['cancelBorrowRequest'] = async (requestId, reason) => {
    const res = await api.borrowing.cancel(requestId, reason);
    if (res.success) {
      showToast('Borrowing request cancelled and saved to history.');
      await refreshBackendData();
      return { ok: true };
    }
    const code = res.error?.code;
    const errMsg =
      code === 'HTTP_409' || code === 'INVALID_STATUS_TRANSITION'
        ? res.message || 'Conflict (409): Request status has already changed and cannot be cancelled.'
        : res.message || 'Failed to cancel borrowing request.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  const markPickedUp: AppContextValue['markPickedUp'] = async (requestId) => {
    const res = await api.borrowing.markBorrowed(requestId);
    if (res.success) {
      showToast('Marked as Borrowed (picked up).');
      await refreshBackendData();
      return { ok: true };
    }
    const code = res.error?.code;
    const errMsg =
      code === 'HTTP_409' || code === 'INVALID_STATUS_TRANSITION'
        ? res.message || 'Conflict (409): Request must be Approved before marking as picked up.'
        : res.message || 'Failed to mark request as picked up.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  const markReturned: AppContextValue['markReturned'] = async (requestId) => {
    const res = await api.borrowing.submitReturn(requestId, {
      actualReturnDate: new Date().toISOString().slice(0, 10),
      remarks: 'Item returned by borrower',
    });
    if (res.success) {
      showToast('Return submitted. Awaiting owner verification.');
      await refreshBackendData();
      return { ok: true };
    }
    const code = res.error?.code;
    const errMsg = res.message || 'Failed to submit return.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  const confirmReturnVerification: AppContextValue['confirmReturnVerification'] = async (
    requestId,
    counts
  ) => {
    const req = state.requests.find((r) => r.id === requestId);
    const total = counts.reusable + counts.damaged + counts.missing;
    if (req && total !== req.requestedQuantity) {
      return {
        ok: false,
        error: `Reusable (${counts.reusable}) + Damaged (${counts.damaged}) + Missing (${counts.missing}) must equal ${req.requestedQuantity} borrowed units.`,
      };
    }

    const res = await api.borrowing.complete(requestId, {
      returnedQuantity: counts.reusable + counts.damaged,
      usableQuantity: counts.reusable,
      damagedQuantity: counts.damaged,
      missingQuantity: counts.missing,
      returnCondition: counts.damaged > 0 ? 'Damaged' : 'Good',
      remarks: 'Return verified by club owner',
    });

    if (res.success) {
      showToast(
        `Return verified & completed. ${counts.reusable} reusable unit${counts.reusable === 1 ? '' : 's'} returned to stock.`
      );
      await refreshBackendData();
      return { ok: true };
    }

    const code = res.error?.code;
    const errMsg =
      code === 'HTTP_409' || code === 'INVALID_STATUS_TRANSITION'
        ? res.message || 'Conflict (409): Unable to verify return due to a status or count conflict.'
        : res.message || 'Failed to verify return.';
    showToast(errMsg);
    await refreshBackendData();
    return { ok: false, error: errMsg, code };
  };

  // ── P1: Resource CRUD, Availability & Archive (API-backed with conflict handling) ──

  const addResource: AppContextValue['addResource'] = async (input) => {
    const res = await api.resources.create({
      itemName: input.name.trim(),
      category: input.category,
      description: input.description.trim(),
      totalQuantity: input.totalUnits,
      condition: input.condition,
      location: input.location.trim(),
      remarks: input.remarks.trim(),
      estimatedUnitCost: input.estimatedUnitCostRM,
      estimatedUnitWeight: input.estimatedUnitWeightKg,
    });

    if (!res.success) {
      const errMsg = res.message || 'Failed to create resource.';
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }

    await refreshBackendData();
    showToast(`Added "${input.name.trim()}" to club inventory.`);
    return { ok: true };
  };

  const editResourceQuantity: AppContextValue['editResourceQuantity'] = async (
    resourceId,
    newTotal
  ) => {
    const res = await api.resources.update(resourceId, { totalQuantity: newTotal });
    if (!res.success) {
      const code = res.error?.code;
      const errMsg =
        code === 'QUANTITY_CONFLICT' || code === 'HTTP_409'
          ? res.message || 'QUANTITY_CONFLICT: Cannot reduce total quantity below reserved or borrowed units.'
          : res.message || 'Failed to update resource quantity.';
      showToast(errMsg);
      await refreshBackendData();
      return { ok: false, error: errMsg, code };
    }

    await refreshBackendData();
    showToast(`Updated resource quantity to ${newTotal} units.`);
    return { ok: true };
  };

  const updateResource: AppContextValue['updateResource'] = async (resourceId, input) => {
    const payload: any = {};
    if (input.name) payload.itemName = input.name.trim();
    if (input.category) payload.category = input.category;
    if (input.description !== undefined) payload.description = input.description.trim();
    if (input.condition) payload.condition = input.condition;
    if (input.location !== undefined) payload.location = input.location.trim();
    if (input.remarks !== undefined) payload.remarks = input.remarks.trim();
    if (input.totalUnits !== undefined) payload.totalQuantity = input.totalUnits;
    if (input.estimatedUnitCostRM !== undefined) payload.estimatedUnitCost = input.estimatedUnitCostRM;
    if (input.estimatedUnitWeightKg !== undefined) payload.estimatedUnitWeight = input.estimatedUnitWeightKg;

    const res = await api.resources.update(resourceId, payload);
    if (!res.success) {
      const code = res.error?.code;
      const errMsg =
        code === 'QUANTITY_CONFLICT' || code === 'HTTP_409'
          ? res.message || 'QUANTITY_CONFLICT: Cannot reduce total quantity below reserved or borrowed units.'
          : res.message || 'Failed to update resource.';
      showToast(errMsg);
      await refreshBackendData();
      return { ok: false, error: errMsg, code };
    }

    await refreshBackendData();
    showToast(`Resource "${input.name?.trim() || 'item'}" updated successfully.`);
    return { ok: true };
  };

  const uploadResourceImage: AppContextValue['uploadResourceImage'] = async (
    resourceId,
    file
  ) => {
    const response = await api.resources.uploadImage(resourceId, file);
    const imageURL = response.data?.imageURL;
    if (!response.success || !imageURL) {
      return {
        ok: false,
        error: response.message || 'Failed to upload resource photo.',
      };
    }

    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((resource) =>
        resource.id === resourceId ? { ...resource, images: [imageURL] } : resource
      ),
    }));
    await refreshBackendData();
    return { ok: true };
  };

  const toggleResourceAvailability: AppContextValue['toggleResourceAvailability'] = async (
    resourceId
  ) => {
    const existing = state.resources.find((r) => r.id === resourceId);
    if (!existing) return { ok: false, error: 'Resource not found.' };
    const newUnavailable = !existing.manualUnavailable;

    const res = await api.resources.updateAvailability(resourceId, {
      isTemporarilyUnavailable: newUnavailable,
    });
    if (!res.success) {
      const errMsg = res.message || 'Failed to update resource availability.';
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }

    await refreshBackendData();
    showToast(
      newUnavailable
        ? `"${existing.name}" marked Unavailable for new requests.`
        : `"${existing.name}" is now visible as Available.`
    );
    return { ok: true };
  };

  const archiveResource: AppContextValue['archiveResource'] = async (resourceId) => {
    const res = await api.resources.archive(resourceId);
    if (!res.success) {
      const code = res.error?.code;
      const isConflict =
        code === 'RESOURCE_HAS_ACTIVE_BORROWINGS' || code === 'HTTP_409';
      const errMsg = isConflict
        ? res.message ||
          'RESOURCE_HAS_ACTIVE_BORROWINGS: Cannot archive resource while it has pending or active borrowings.'
        : res.message || 'Failed to archive resource.';
      showToast(errMsg);
      await refreshBackendData();
      return { ok: false, blocked: isConflict, error: errMsg, code };
    }

    await refreshBackendData();
    showToast('Resource archived. Historical records are preserved.');
    return { ok: true };
  };

  const resetDemoData = async () => {
    try {
      await fetch('/api/dev/reset-demo', { method: 'POST' });
    } catch (err) {
      console.warn('Backend reset skipped or failed:', err);
    }
    const fresh: PersistedState = {
      clubs: INITIAL_CLUBS,
      events: INITIAL_EVENTS,
      resources: INITIAL_RESOURCES,
      requests: INITIAL_REQUESTS,
      accessRequests: INITIAL_ACCESS_REQUESTS,
    };
    setState(fresh);
    await refreshBackendData();
    showToast('Demo data restored to initial state.');
  };

  const clubMap = useMemo(
    () => new Map([...state.clubs, ...remoteClubs].map((c) => [c.id, c])),
    [state.clubs, remoteClubs]
  );

  const resourceMap = useMemo(
    () => new Map([...state.resources, ...remoteResources].map((r) => [r.id, r])),
    [state.resources, remoteResources]
  );

  const requestMap = useMemo(
    () => new Map(state.requests.map((r) => [r.id, r])),
    [state.requests]
  );

  const getClubById = (id?: string | null) => {
    if (!id) return undefined;
    const direct = clubMap.get(id);
    if (direct) return direct;
    return Array.from(clubMap.values()).find(
      (c) => c.id.toLowerCase() === id.toLowerCase() || c.acronym.toLowerCase() === id.toLowerCase()
    );
  };
  const getResourceById = (id?: string | null) => (id ? resourceMap.get(id) : undefined);
  const getRequestById = (id?: string | null) => (id ? requestMap.get(id) : undefined);

  return (
    <AppContext.Provider
      value={{
        clubs: state.clubs,
        events: state.events,
        resources: state.resources,
        requests: state.requests,
        accessRequests: state.accessRequests,
        currentUser,
        currentView,
        selectedClubId,
        selectedResourceId,
        selectedRequestId,
        marketplaceSearch,
        toastMessage,
        authReady,
        clubLoading,
        cacheRemoteData,
        setMarketplaceSearch,
        showToast,
        navigate,
        login,
        logout,
        createClubAccount,
        updateClubDetails,
        updateOwnClubProfile,
        deactivateClub,
        reactivateClub,
        processAccessRequest,
        createEvent,
        updateEvent,
        deleteEvent,
        submitClubAccessRequest,
        submitBorrowRequest,
        approveBorrowRequest,
        rejectBorrowRequest,
        cancelBorrowRequest,
        markPickedUp,
        markReturned,
        confirmReturnVerification,
        addResource,
        editResourceQuantity,
        updateResource,
        uploadResourceImage,
        toggleResourceAvailability,
        archiveResource,
        resetDemoData,
        getClubById,
        fetchClubById,
        getResourceById,
        getRequestById,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
