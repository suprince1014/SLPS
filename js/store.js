import { api } from './api.js';

const USER_STORAGE_KEY = 'slps_pc_user';
const GUEST_STORAGE_KEY = 'slps_pc_guest';
const THEME_STORAGE_KEY = 'slps_pc_theme';

export const store = {
  user: null,
  guestMode: false,
  route: 'dashboard',
  searchQuery: '',
  apiOnline: false,
  apiVersion: '',
  loading: false,
  data: {
    kpis: {},
    members: [],
    family: [],
    events: [],
    notices: [],
    businesses: [],
    jobs: [],
    matrimonial: [],
    trustees: [],
    ads: [],
    socialFeed: [],
    socialSettings: null,
    appVersion: null,
    termsPolicy: null,
    auditLogs: [],
  },
};

export function initTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  return saved;
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_STORAGE_KEY, next);
  return next;
}

export function loadSavedSession() {
  try {
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    if (rawUser) {
      store.user = JSON.parse(rawUser);
    }
    store.guestMode = false;
    localStorage.removeItem(GUEST_STORAGE_KEY);
  } catch {
    store.user = null;
    store.guestMode = false;
  }
}

export function setUserSession(member) {
  store.user = member;
  store.guestMode = false;
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(member));
  localStorage.removeItem(GUEST_STORAGE_KEY);
}

export function setGuestSession() {
  store.user = null;
  store.guestMode = true;
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.setItem(GUEST_STORAGE_KEY, 'true');
}

export function clearSession() {
  store.user = null;
  store.guestMode = false;
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(GUEST_STORAGE_KEY);
}

export function isAdmin() {
  const role = (store.user?.role || '').toLowerCase();
  return role === 'admin' || role === 'chief_admin' || role === 'committee';
}

export function isFullAdmin() {
  const role = (store.user?.role || '').toLowerCase();
  return role === 'admin' || role === 'chief_admin';
}

export async function syncAllData() {
  store.loading = true;
  try {
    const pingRes = await api.ping();
    store.apiOnline = pingRes?.status === 'success';
    store.apiVersion = pingRes?.version || '';
  } catch {
    store.apiOnline = false;
  }

  const tasks = [
    api.getKPIs().then((r) => (store.data.kpis = r?.data || {})),
    api.getMembers().then((r) => (store.data.members = r?.data || [])),
    api.getEvents().then((r) => (store.data.events = r?.data || [])),
    api.getNotices().then((r) => (store.data.notices = r?.data || [])),
    api.getBusinesses().then((r) => (store.data.businesses = r?.data || [])),
    api.getJobs().then((r) => (store.data.jobs = r?.data || [])),
    api.getMatrimonial().then((r) => (store.data.matrimonial = r?.data || [])),
    api.getTrustees().then((r) => (store.data.trustees = r?.data || [])),
    api.getAds().then((r) => (store.data.ads = r?.data || [])),
    api.getSocialFeed().then((r) => (store.data.socialFeed = r?.data || [])),
    api.getAppVersion().then((r) => (store.data.appVersion = r?.data || null)),
    api.getTermsPolicy().then((r) => {
      if (r?.status === 'success' && r?.data) {
        store.data.termsPolicy = r.data;
        localStorage.setItem('slps_terms_policy', JSON.stringify(r.data));
      }
    }),
  ];

  if (store.user?.id) {
    const headId = store.user.head_member_id || store.user.id;
    tasks.push(
      api.getFamilyMembers(headId).then((r) => (store.data.family = r?.data || []))
    );
  } else {
    store.data.family = [];
  }

  if (isFullAdmin()) {
    tasks.push(
      api.getAuditLogs(store.user?.id || 'SLPS-ADMIN-01').then((r) => (store.data.auditLogs = r?.data || []))
    );
  }

  await Promise.allSettled(tasks);
  store.loading = false;
}
