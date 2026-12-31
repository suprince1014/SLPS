import { api } from './api.js';
import { initAuth, playSignOutAndExit } from './auth.js';
import {
  clearSession,
  initTheme,
  isFullAdmin,
  loadSavedSession,
  store,
  syncAllData,
  toggleTheme,
} from './store.js';
import { esc, formatName, getInitials, showToast } from './ui.js';
import { renderCurrentView, ROUTE_META } from './views.js';

function updateChrome() {
  const userCard = document.getElementById('sidebar-user-card');
  const footerId = document.getElementById('footer-member-id');
  const authBtn = document.getElementById('btn-auth-action');
  const adminGroup = document.getElementById('nav-group-admin');
  const apiStatus = document.getElementById('api-status');
  const apiText = document.getElementById('api-status-text');

  if (userCard) {
    if (store.user) {
      const name = formatName(store.user);
      userCard.innerHTML = `
        <div class="user-avatar">${esc(getInitials(name))}</div>
        <div class="user-meta">
          <div class="user-name">${esc(name)}</div>
          <div class="user-role">${esc(store.user.role || 'member')} • ${esc(store.user.id)}</div>
        </div>
      `;
    } else {
      userCard.innerHTML = `
        <div class="user-avatar">G</div>
        <div class="user-meta">
          <div class="user-name">Guest Visitor</div>
          <div class="user-role">Read-Only Desktop</div>
        </div>
      `;
    }
  }
  if (store.user) {
    if (footerId) footerId.textContent = `Member ID: ${store.user.id}`;
    authBtn.textContent = 'Sign Out';
  } else {
    if (footerId) footerId.textContent = 'SLPS VAPI DESKTOP';
    authBtn.textContent = 'Sign In';
  }

  document.querySelectorAll('[data-auth-only="true"]').forEach((el) => {
    el.classList.toggle('hidden', !store.user);
  });

  if (adminGroup) {
    adminGroup.classList.toggle('hidden', !isFullAdmin());
  }

  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  const logsNav = document.getElementById('nav-item-logs');
  if (logsNav) {
    logsNav.classList.toggle('hidden', !isChief);
  }
  const notifierNav = document.getElementById('nav-item-notifier');
  if (notifierNav) {
    notifierNav.classList.toggle('hidden', !isChief);
  }
  const userActivityNav = document.getElementById('nav-item-user-activity');
  if (userActivityNav) {
    userActivityNav.classList.toggle('hidden', !isFullAdmin());
  }

  const verEl = document.getElementById('sidebar-app-version');
  if (verEl) {
    const v = store.data.appVersion;
    const latestLabel = v?.latest_version
      ? ` • Store v${v.latest_version} (${v.latest_build || 9})`
      : '';
    verEl.textContent = `SLPS PC v1.2.0${latestLabel}`;
  }

  const approvalsBadge = document.getElementById('nav-approvals-badge');
  if (approvalsBadge) {
    const pendingCount = (store.data.members || []).filter(
      (m) => (m.verification_status || '').toLowerCase() === 'pending'
    ).length;
    approvalsBadge.textContent = String(pendingCount);
    approvalsBadge.classList.toggle('hidden', pendingCount === 0);
  }

  if (apiStatus && apiText) {
    apiStatus.classList.toggle('online', store.apiOnline);
    apiStatus.classList.toggle('error', !store.apiOnline);
    apiText.textContent = store.apiOnline
      ? `Live API (${store.apiVersion || 'Online'})`
      : 'API Offline';
  }
}

function navigate(route) {
  store.route = route;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });
  const meta = ROUTE_META[route] || ROUTE_META.dashboard;
  document.getElementById('page-title').textContent = meta.title;
  document.getElementById('page-subtitle').textContent = meta.subtitle;

  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.remove('open');

  renderCurrentView(navigate);
}

let liveSyncTimer = null;
let lastDataSignature = '';

function computeDataSignature() {
  try {
    return JSON.stringify({
      m: (store.data.members || []).length,
      e: (store.data.events || []).length,
      n: (store.data.notices || []).length,
      b: (store.data.businesses || []).length,
      j: (store.data.jobs || []).length,
      mt: (store.data.matrimonial || []).length,
      a: (store.data.ads || []).length,
      sf: (store.data.socialFeed || []).length,
      v: store.data.appVersion?.latest_version || '',
      vb: store.data.appVersion?.latest_build || '',
      tp: store.data.termsPolicy?.lastUpdated || '',
      al: (store.data.auditLogs || []).length,
      raw: JSON.stringify(store.data).length,
    });
  } catch {
    return String(Date.now());
  }
}

function isUserInteractingWithForm() {
  const modal = document.getElementById('modal-backdrop');
  if (modal && !modal.classList.contains('hidden')) return true;
  const active = document.activeElement;
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
    const main = document.getElementById('main-content');
    if (main && main.contains(active)) return true;
  }
  return false;
}

async function runLiveSyncTick() {
  if (!store.user || store.loading) return;
  if (document.visibilityState !== 'visible') return;
  if (isUserInteractingWithForm()) return;

  await syncAllData();
  const nextSig = computeDataSignature();
  if (nextSig !== lastDataSignature) {
    lastDataSignature = nextSig;
    if (!isUserInteractingWithForm()) {
      updateChrome();
      renderCurrentView(navigate);
    }
  }
}

function startLiveSync() {
  if (liveSyncTimer) clearInterval(liveSyncTimer);
  liveSyncTimer = setInterval(runLiveSyncTick, 2000);
}

async function enterApp(withTransition = false) {
  const authShell = document.getElementById('auth-shell');
  const appShell = document.getElementById('app-shell');
  authShell.classList.add('hidden');
  appShell.classList.remove('hidden');

  if (withTransition) {
    appShell.classList.remove('entering');
    void appShell.offsetWidth;
    appShell.classList.add('entering');
    setTimeout(() => appShell.classList.remove('entering'), 600);
  }

  updateChrome();
  navigate('dashboard');

  if (store.user) {
    api
      .appendAuditLog({
        log_action: 'DESKTOP_DASHBOARD_ACCESS',
        performed_by: store.user.id || store.user.phone || 'Desktop User',
        details: `Desktop session accessed dashboard (${store.user.first_name || ''} ${store.user.last_name || ''} • ${store.user.role || 'member'})`,
        category: 'auth',
      })
      .catch(() => {});
  }

  await syncAllData();
  lastDataSignature = computeDataSignature();
  updateChrome();
  renderCurrentView(navigate);
  startLiveSync();
}

function enterAuth() {
  if (liveSyncTimer) {
    clearInterval(liveSyncTimer);
    liveSyncTimer = null;
  }
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-shell').classList.remove('hidden');
  initAuth(enterApp);
}

function bindGlobalEvents() {
  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  document.getElementById('global-search').addEventListener('input', (e) => {
    store.searchQuery = e.target.value;
    renderCurrentView(navigate);
  });

  document.getElementById('btn-refresh').addEventListener('click', async () => {
    const btn = document.getElementById('btn-refresh');
    btn.disabled = true;
    btn.textContent = 'Syncing...';
    await syncAllData();
    updateChrome();
    renderCurrentView(navigate);
    btn.disabled = false;
    btn.textContent = '↻ Refresh';
    showToast('Synced latest data from server', 'success');
  });

  const themeBtn = document.getElementById('btn-theme-toggle');
  const updateThemeIcon = (theme) => {
    themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
  };
  updateThemeIcon(document.documentElement.getAttribute('data-theme'));
  themeBtn.addEventListener('click', () => {
    const next = toggleTheme();
    updateThemeIcon(next);
  });

  document.getElementById('btn-auth-action').addEventListener('click', () => {
    const currentUser = store.user;
    if (currentUser) {
      playSignOutAndExit(currentUser, () => {
        clearSession();
        enterAuth();
      });
    } else {
      clearSession();
      enterAuth();
    }
  });

  const sidebar = document.getElementById('sidebar');
  document.getElementById('btn-sidebar-open').onclick = () => sidebar.classList.add('open');
  document.getElementById('btn-sidebar-close').onclick = () => sidebar.classList.remove('open');

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runLiveSyncTick();
    }
  });
}

let deferredInstallPrompt = null;

function setupPwaInstall() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const installBtns = [
    document.getElementById('btn-install-app'),
    document.getElementById('btn-install-app-auth'),
  ].filter(Boolean);

  const toggleInstallButtons = (visible) => {
    installBtns.forEach((btn) => btn.classList.toggle('hidden', !visible));
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    toggleInstallButtons(true);
  });

  installBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      toggleInstallButtons(false);
      if (outcome === 'accepted') {
        showToast('Installing SLPS Vapi Desktop...', 'success');
      }
    });
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    toggleInstallButtons(false);
    showToast('SLPS Vapi Desktop installed on your laptop!', 'success');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadSavedSession();
  bindGlobalEvents();
  setupPwaInstall();

  if (store.user) {
    enterApp();
  } else {
    enterAuth();
  }
});
