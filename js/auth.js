import { api } from './api.js';
import { setUserSession } from './store.js';
import { esc, showToast } from './ui.js';

let currentMode = 'password';
let otpSentPhone = '';

function normalizePhone10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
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

export function initAuth(onAuthenticated) {
  const tabs = document.querySelectorAll('.auth-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      currentMode = tab.dataset.authMode;
      renderAuthForm(onAuthenticated);
    });
  });

  renderAuthForm(onAuthenticated);
}

function renderAuthForm(onAuthenticated) {
  const container = document.getElementById('auth-form-container');
  const titleEl = document.getElementById('auth-title');
  const descEl = document.getElementById('auth-desc');
  if (!container) return;

  if (currentMode === 'password') {
    titleEl.textContent = 'Sign In with Password';
    descEl.textContent = 'Default password is your Date of Birth (DDMMYYYY)';
    container.innerHTML = `
      <div id="auth-alert" class="auth-alert hidden"></div>
      <form id="form-login-password">
        <div class="form-group">
          <label for="login-phone">Mobile Number / Username</label>
          <input id="login-phone" class="form-control" type="text" maxlength="32" placeholder="10-digit mobile or username" required />
        </div>
        <div class="form-group">
          <label for="login-password">Password</label>
          <input id="login-password" class="form-control" type="password" placeholder="Password or DDMMYYYY" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btn-login-submit">Sign In</button>
      </form>
    `;
    document.getElementById('form-login-password').onsubmit = async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const rawInput = document.getElementById('login-phone').value.trim();
      const phone10 = normalizePhone10(rawInput);
      const is10DigitPhone = /^\d{10}$/.test(phone10) && rawInput.replace(/[\s+\-()]/g, '').endsWith(phone10);
      const password = document.getElementById('login-password').value;
      if (!rawInput) {
        showAuthAlert('Please enter your mobile number or username.');
        return;
      }
      const btn = document.getElementById('btn-login-submit');
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        // 1. Check Chief Admin login first if non-10-digit username or Chief Admin phone
        if (!is10DigitPhone || phone10 === '6356555500') {
          const chiefRes = await api.verifyChiefAdminLogin(rawInput, password);
          if (chiefRes.status === 'success') {
            handleMemberLoginResult(
              {
                id: 'SLPS-ADMIN-01',
                first_name: 'Chief Admin',
                last_name: '(SLPS)',
                phone: is10DigitPhone ? phone10 : '6356555500',
                username: chiefRes.username || rawInput,
                role: 'chief_admin',
                verification_status: 'verified',
              },
              onAuthenticated
            );
            return;
          }
          if (!is10DigitPhone || phone10 === '6356555500') {
            const msg = chiefRes.message || 'Incorrect Chief Admin credentials.';
            showAuthAlert(msg, 'error');
            showToast(msg, 'error');
            return;
          }
        }

        // 2. Standard member password login
        const res = await api.loginWithPassword(phone10, password);
        if (res.status === 'success' && res.member) {
          handleMemberLoginResult(res.member, onAuthenticated);
        } else if (res.code === 'MEMBER_NOT_FOUND') {
          // Fallback: in case a custom Chief Admin numeric username was entered
          const chiefRes = await api.verifyChiefAdminLogin(rawInput, password);
          if (chiefRes.status === 'success') {
            handleMemberLoginResult(
              {
                id: 'SLPS-ADMIN-01',
                first_name: 'Chief Admin',
                last_name: '(SLPS)',
                phone: phone10,
                username: chiefRes.username || rawInput,
                role: 'chief_admin',
                verification_status: 'verified',
              },
              onAuthenticated
            );
            return;
          }
          const msg = res.message || 'Invalid mobile number or password.';
          showAuthAlert(msg, 'error');
          showToast(msg, 'error');
        } else {
          const msg = res.message || 'Invalid mobile number or password.';
          showAuthAlert(msg, 'error');
          showToast(msg, 'error');
        }
      } catch (err) {
        const msg = 'Unable to reach Hostinger server: ' + err.message;
        showAuthAlert(msg, 'error');
        showToast(msg, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    };
  } else if (currentMode === 'otp') {
    titleEl.textContent = 'Sign In with SMS OTP';
    descEl.textContent = 'Receive a 6-digit verification code on your mobile';
    container.innerHTML = `
      <div id="auth-alert" class="auth-alert hidden"></div>
      <form id="form-login-otp">
        <div class="form-group">
          <label for="otp-phone">10-Digit Mobile Number</label>
          <div style="display:flex;gap:8px;">
            <input id="otp-phone" class="form-control" type="tel" maxlength="14" value="${esc(otpSentPhone)}" placeholder="e.g. 9876543210" required />
            <button type="button" class="btn btn-secondary" id="btn-send-otp" style="white-space:nowrap;">Get Code</button>
          </div>
        </div>
        <div class="form-group">
          <label for="otp-code">6-Digit OTP</label>
          <input id="otp-code" class="form-control" type="text" maxlength="6" placeholder="Enter OTP" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btn-verify-otp">Verify &amp; Sign In</button>
      </form>
    `;

    document.getElementById('btn-send-otp').onclick = async () => {
      showAuthAlert('');
      const phone10 = normalizePhone10(document.getElementById('otp-phone').value);
      if (phone10 === '6356555500') {
        showAuthAlert('OTP login is disabled for Chief Admin. Please sign in using Password.', 'error');
        return;
      }
      if (phone10.length !== 10) {
        showAuthAlert('Enter a valid 10-digit mobile number.');
        return;
      }
      const btn = document.getElementById('btn-send-otp');
      btn.disabled = true;
      btn.textContent = 'Sending...';
      try {
        const res = await api.sendOtp(phone10);
        if (res.status === 'success') {
          otpSentPhone = phone10;
          const msg = res.message || 'OTP sent to your mobile!';
          showAuthAlert(msg, 'success');
          showToast(msg, 'success');
        } else {
          showAuthAlert(res.message || 'Could not send OTP', 'error');
        }
      } catch (err) {
        showAuthAlert('Network error: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Get Code';
      }
    };

    document.getElementById('form-login-otp').onsubmit = async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const phone10 = normalizePhone10(document.getElementById('otp-phone').value);
      const otp = document.getElementById('otp-code').value.trim();
      const btn = document.getElementById('btn-verify-otp');
      btn.disabled = true;
      btn.textContent = 'Verifying...';
      try {
        const res = await api.verifyOtp(phone10, otp);
        if (res.status === 'success' && res.member) {
          handleMemberLoginResult(res.member, onAuthenticated);
        } else {
          showAuthAlert(res.message || 'Invalid OTP', 'error');
        }
      } catch (err) {
        showAuthAlert('Network error: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Verify & Sign In';
      }
    };
  } else if (currentMode === 'family') {
    titleEl.textContent = 'Family Member Login';
    descEl.textContent = "Use your Family ID (e.g. S1528A) and Family Head's DOB";
    container.innerHTML = `
      <div id="auth-alert" class="auth-alert hidden"></div>
      <form id="form-login-family">
        <div class="form-group">
          <label for="fam-id">Family ID</label>
          <input id="fam-id" class="form-control" type="text" placeholder="e.g. S1528A" required />
        </div>
        <div class="form-group">
          <label for="fam-dob">Family Head DOB (DDMMYYYY)</label>
          <input id="fam-dob" class="form-control" type="password" placeholder="e.g. 15081980" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btn-fam-submit">Sign In as Family Member</button>
      </form>
    `;
    document.getElementById('form-login-family').onsubmit = async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const famId = document.getElementById('fam-id').value.trim().toUpperCase();
      const dob = document.getElementById('fam-dob').value.trim();
      const btn = document.getElementById('btn-fam-submit');
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        const res = await api.loginFamilyMember(famId, dob);
        if (res.status === 'success' && res.member) {
          handleMemberLoginResult(res.member, onAuthenticated);
        } else {
          showAuthAlert(res.message || 'Family login failed', 'error');
        }
      } catch (err) {
        showAuthAlert('Network error: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In as Family Member';
      }
    };
  } else if (currentMode === 'register') {
    titleEl.textContent = 'Register New Member';
    descEl.textContent = 'Fill in your profile details for SLPS Administration approval';
    container.innerHTML = `
      <div id="auth-alert" class="auth-alert hidden"></div>
      <form id="form-register">
        <div class="form-row">
          <div class="form-group">
            <label for="reg-first">First Name *</label>
            <input id="reg-first" class="form-control" type="text" placeholder="e.g. Suprince" required />
          </div>
          <div class="form-group">
            <label for="reg-middle">Middle Name</label>
            <input id="reg-middle" class="form-control" type="text" placeholder="Father/Husband" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="reg-last">Last Name *</label>
            <input id="reg-last" class="form-control" type="text" placeholder="e.g. Kakadiya" required />
          </div>
          <div class="form-group">
            <label for="reg-phone">10-Digit Mobile *</label>
            <input id="reg-phone" class="form-control" type="tel" maxlength="10" placeholder="10-digit number" required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="reg-email">Email</label>
            <input id="reg-email" class="form-control" type="email" placeholder="name@gmail.com" />
          </div>
          <div class="form-group">
            <label for="reg-dob">Date of Birth</label>
            <input id="reg-dob" class="form-control" type="date" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="reg-gender">Gender</label>
            <select id="reg-gender" class="form-control">
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label for="reg-blood">Blood Group</label>
            <select id="reg-blood" class="form-control">
              <option value="">Select</option>
              <option>A+</option><option>A-</option>
              <option>B+</option><option>B-</option>
              <option>O+</option><option>O-</option>
              <option>AB+</option><option>AB-</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="reg-marital">Marital Status</label>
            <select id="reg-marital" class="form-control">
              <option value="">Select</option>
              <option>Single</option>
              <option>Married</option>
              <option>Widowed</option>
              <option>Divorced</option>
            </select>
          </div>
          <div class="form-group">
            <label for="reg-occupation">Occupation</label>
            <input id="reg-occupation" class="form-control" type="text" placeholder="Business / Job" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="reg-qualification">Qualification</label>
            <input id="reg-qualification" class="form-control" type="text" placeholder="e.g. B.Com / B.Tech" />
          </div>
          <div class="form-group">
            <label for="reg-city">City</label>
            <input id="reg-city" class="form-control" type="text" value="Vapi" placeholder="Enter city" />
          </div>
        </div>
        <div class="form-group">
          <label for="reg-native">Native Place</label>
          <input id="reg-native" class="form-control" type="text" placeholder="Enter native place" />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btn-reg-submit">Submit Registration</button>
      </form>
    `;
    document.getElementById('form-register').onsubmit = async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const phone10 = normalizePhone10(document.getElementById('reg-phone').value);
      if (phone10.length !== 10) {
        showAuthAlert('Please enter a valid 10-digit mobile number.');
        return;
      }
      const btn = document.getElementById('btn-reg-submit');
      btn.disabled = true;
      btn.textContent = 'Submitting...';
      try {
        const res = await api.registerMember({
          first_name: document.getElementById('reg-first').value.trim(),
          middle_name: document.getElementById('reg-middle').value.trim(),
          last_name: document.getElementById('reg-last').value.trim(),
          phone: '+91 ' + phone10,
          email: document.getElementById('reg-email').value.trim(),
          dob: document.getElementById('reg-dob').value.trim(),
          gender: document.getElementById('reg-gender').value,
          blood_group: document.getElementById('reg-blood').value,
          marital_status: document.getElementById('reg-marital').value,
          occupation: document.getElementById('reg-occupation').value.trim(),
          qualification: document.getElementById('reg-qualification').value.trim(),
          city: document.getElementById('reg-city').value.trim() || 'Vapi',
          native_place: document.getElementById('reg-native').value.trim(),
          role: 'member',
          admin_created: false,
        });
        if (res.status === 'success') {
          showPendingVerificationView(phone10, onAuthenticated);
        } else {
          showAuthAlert(res.message || 'Registration failed', 'error');
        }
      } catch (err) {
        showAuthAlert('Network error: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Submit Registration';
      }
    };
  }
}

function showPendingVerificationView(phone10, onAuthenticated) {
  const container = document.getElementById('auth-form-container');
  const titleEl = document.getElementById('auth-title');
  const descEl = document.getElementById('auth-desc');
  if (!container) return;

  titleEl.textContent = 'Pending Verification';
  descEl.textContent = 'Your profile is awaiting SLPS Admin approval';
  container.innerHTML = `
    <div id="auth-alert" class="auth-alert info">
      Registered mobile: +91 ${esc(phone10)}. Contact SLPS Administration on WhatsApp for faster approval.
    </div>
    <div style="display:grid;gap:10px;">
      <a href="https://wa.me/919408191506" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block" style="text-decoration:none;">
        Contact Admin on WhatsApp (+91 9408191506)
      </a>
      <button type="button" class="btn btn-secondary btn-block" id="btn-check-approval">
        Check Approval Status
      </button>
      <button type="button" class="btn btn-secondary btn-block" id="btn-back-login">
        Back to Sign In
      </button>
    </div>
  `;

  document.getElementById('btn-check-approval').onclick = async () => {
    try {
      const res = await api.getMember({ phone: phone10 });
      if (res.status === 'success' && res.member) {
        const st = (res.member.verification_status || '').toLowerCase();
        if (st === 'verified') {
          setUserSession(res.member);
          showToast('Account approved! Welcome.', 'success');
          onAuthenticated();
        } else {
          showAuthAlert(`Current status: ${st || 'pending'}. Please check again shortly.`, 'info');
        }
      } else {
        showAuthAlert(res.message || 'Could not check status.', 'error');
      }
    } catch (err) {
      showAuthAlert('Network error: ' + err.message, 'error');
    }
  };

  document.getElementById('btn-back-login').onclick = () => {
    document.querySelector('[data-auth-mode="password"]').click();
  };
}

function handleMemberLoginResult(member, onAuthenticated) {
  const status = (member.verification_status || 'verified').toLowerCase();
  if (status === 'pending') {
    showPendingVerificationView(normalizePhone10(member.phone), onAuthenticated);
    return;
  }
  if (status === 'rejected') {
    showAuthAlert(
      'Your account was not approved. Contact SLPS Admin (+91 9408191506) on WhatsApp.',
      'error'
    );
    return;
  }
  setUserSession(member);
  showToast(`Welcome, ${member.first_name || 'Member'}!`, 'success');
  onAuthenticated();
}
