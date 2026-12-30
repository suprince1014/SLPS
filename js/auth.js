import { api } from './api.js';
import { setUserSession } from './store.js';
import { esc, showToast } from './ui.js';

const REMEMBER_KEY = 'slps_pc_remembered_admin_v1';

function getRememberedAdmin() {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.username && parsed.password) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveRememberedAdmin(username, password) {
  try {
    localStorage.setItem(
      REMEMBER_KEY,
      JSON.stringify({ username, password, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearRememberedAdmin() {
  try {
    localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Ignore
  }
}

function showAuthAlert(message, type = 'error') {
  const box = document.getElementById('auth-alert');
  if (!box) return;
  if (!message) {
    box.className = 'auth-alert hidden';
    box.textContent = '';
    return;
  }
  box.className = `auth-alert ${type}`;
  box.textContent = message;
}

function playSplashAndEnter(member, onAuthenticated) {
  const overlay = document.getElementById('auth-splash-overlay');
  const titleEl = overlay?.querySelector('.splash-title');
  const subtitle = document.getElementById('splash-subtitle');
  if (!overlay) {
    onAuthenticated(true);
    return;
  }

  if (titleEl) {
    titleEl.textContent = 'Authentication Confirmed';
  }
  if (subtitle) {
    subtitle.textContent = `Welcome, ${member.first_name || 'Chief Admin'} • Entering Dashboard...`;
  }

  overlay.classList.remove('hidden', 'fade-out', 'active', 'signout');
  void overlay.offsetWidth;
  overlay.classList.add('active');

  setTimeout(() => {
    onAuthenticated(true);
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.classList.add('hidden');
      overlay.classList.remove('active', 'fade-out');
    }, 450);
  }, 1350);
}

export function playSignOutAndExit(member, onComplete) {
  const overlay = document.getElementById('auth-splash-overlay');
  const titleEl = overlay?.querySelector('.splash-title');
  const subtitle = document.getElementById('splash-subtitle');
  const appShell = document.getElementById('app-shell');

  if (!overlay) {
    onComplete();
    return;
  }

  if (appShell) {
    appShell.classList.add('exiting');
  }
  if (titleEl) {
    titleEl.textContent = 'Signed Out Safely';
  }
  if (subtitle) {
    const name = member?.first_name || 'Admin';
    subtitle.textContent = `Goodbye, ${name} • Closing Session...`;
  }

  overlay.classList.remove('hidden', 'fade-out', 'active', 'signout');
  void overlay.offsetWidth;
  overlay.classList.add('signout', 'active');

  setTimeout(() => {
    if (appShell) {
      appShell.classList.remove('exiting');
    }
    onComplete();
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.classList.add('hidden');
      overlay.classList.remove('active', 'fade-out', 'signout');
    }, 450);
  }, 1150);
}

export function initAuth(onAuthenticated) {
  const container = document.getElementById('auth-form-container');
  const titleEl = document.getElementById('auth-title');
  const descEl = document.getElementById('auth-desc');
  if (!container) return;

  if (titleEl) titleEl.textContent = 'Admin Sign In';
  if (descEl) descEl.textContent = 'Sign in with your Chief Admin credentials to access the dashboard';

  const remembered = getRememberedAdmin();

  container.innerHTML = `
    <div id="auth-alert" class="auth-alert hidden"></div>
    <form id="form-login-admin" autocomplete="off">
      <div class="form-group auth-field-wrap">
        <label for="login-username">Admin Username</label>
        <input id="login-username" class="form-control" type="text" maxlength="64" placeholder="Enter admin username" required autocomplete="off" />
        <div id="remembered-login-pop" class="remembered-pop hidden" role="button" tabindex="0">
          <div class="remembered-pop-main">
            <span class="remembered-pop-avatar">${remembered ? esc(remembered.username.slice(0, 2).toUpperCase()) : 'CA'}</span>
            <div class="remembered-pop-text">
              <strong id="remembered-pop-user">${remembered ? esc(remembered.username) : ''}</strong>
              <span>Tap to sign in with saved credentials</span>
            </div>
          </div>
          <span class="remembered-pop-arrow">→</span>
        </div>
      </div>
      <div class="form-group">
        <label for="login-password">Admin Password</label>
        <input id="login-password" class="form-control" type="password" placeholder="Enter admin password" required autocomplete="new-password" />
      </div>
      <label class="remember-me-row" for="login-remember">
        <input id="login-remember" type="checkbox" ${remembered ? 'checked' : ''} />
        <span>Remember me</span>
      </label>
      <button type="submit" class="btn btn-primary btn-block auth-submit-btn" id="btn-login-submit">Sign In</button>
    </form>
  `;

  const form = document.getElementById('form-login-admin');
  const userInput = document.getElementById('login-username');
  const passInput = document.getElementById('login-password');
  const rememberCheck = document.getElementById('login-remember');
  const submitBtn = document.getElementById('btn-login-submit');
  const pop = document.getElementById('remembered-login-pop');

  // Ensure fields stay empty on initial render
  userInput.value = '';
  passInput.value = '';

  const showPopIfSaved = () => {
    const saved = getRememberedAdmin();
    if (!saved || !pop) return;
    const popUser = document.getElementById('remembered-pop-user');
    if (popUser) popUser.textContent = saved.username;
    pop.classList.remove('hidden');
  };

  const hidePop = () => {
    if (pop) pop.classList.add('hidden');
  };

  userInput.addEventListener('focus', showPopIfSaved);
  userInput.addEventListener('click', showPopIfSaved);
  passInput.addEventListener('focus', showPopIfSaved);
  passInput.addEventListener('click', showPopIfSaved);

  document.addEventListener('click', (e) => {
    if (!form.contains(e.target)) hidePop();
  });

  const performChiefAdminLogin = async (username, password, { fromPop = false } = {}) => {
    showAuthAlert('');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    if (fromPop) {
      // Keep fields empty and Sign In button disabled when signing in via popup
      userInput.value = '';
      passInput.value = '';
      hidePop();
    }

    try {
      const chiefRes = await api.verifyChiefAdminLogin(username, password);
      if (chiefRes.status === 'success') {
        if (rememberCheck.checked) {
          saveRememberedAdmin(username, password);
        } else if (!fromPop) {
          clearRememberedAdmin();
        }

        const adminMember = {
          id: 'SLPS-ADMIN-01',
          first_name: 'Chief Admin',
          last_name: '(SLPS)',
          phone: '6356555500',
          username: chiefRes.username || username,
          role: 'chief_admin',
          verification_status: 'verified',
        };
        setUserSession(adminMember);
        playSplashAndEnter(adminMember, onAuthenticated);
        return;
      }

      const msg = chiefRes.message || 'Incorrect Chief Admin credentials.';
      showAuthAlert(msg, 'error');
      showToast(msg, 'error');
      if (!fromPop) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      } else {
        submitBtn.textContent = 'Sign In';
      }
    } catch (err) {
      const msg = 'Unable to reach Hostinger server: ' + err.message;
      showAuthAlert(msg, 'error');
      showToast(msg, 'error');
      if (!fromPop) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      } else {
        submitBtn.textContent = 'Sign In';
      }
    }
  };

  if (pop) {
    const triggerPopLogin = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const saved = getRememberedAdmin();
      if (!saved) return;
      performChiefAdminLogin(saved.username, saved.password, { fromPop: true });
    };
    pop.addEventListener('click', triggerPopLogin);
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') triggerPopLogin(e);
    });
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const username = userInput.value.trim();
    const password = passInput.value;

    if (!username || !password) {
      showAuthAlert('Please enter both admin username and password.');
      return;
    }

    await performChiefAdminLogin(username, password, { fromPop: false });
  };
}
