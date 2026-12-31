import { api } from './api.js';
import { isFullAdmin, store, syncAllData, toggleTheme } from './store.js';
import {
  closeModal,
  confirmDeleteModal,
  downloadCsv,
  esc,
  formatName,
  getInitials,
  openModal,
  showToast,
} from './ui.js';

export const ROUTE_META = {
  dashboard: { title: 'Overview', subtitle: 'Live community overview & quick stats' },
  members: { title: 'Members', subtitle: 'View and manage community members' },
  approvals: { title: 'Approvals', subtitle: 'Pending member registrations awaiting verification' },
  trustees: { title: 'Trustees', subtitle: 'Board of Trustees (auto-synced from Trustee role)' },
  events: { title: 'Events', subtitle: 'Community events, attendance & management' },
  notices: { title: 'Notice Board', subtitle: 'Official circulars & announcements' },
  businesses: { title: 'Business', subtitle: 'Community-owned businesses' },
  jobs: { title: 'Jobs', subtitle: 'Community job openings' },
  matrimonial: { title: 'Matrimonial', subtitle: 'Verified biodata profiles' },
  samaj_social_feed: { title: 'Samaj Social Feed', subtitle: 'Latest community social updates' },
  social_media: { title: 'Social Media', subtitle: 'Connect & publish to official social channels' },
  manage_ads: { title: 'Manage Ads', subtitle: 'Community banners & promotional ads' },
  notifier: { title: 'Notifier', subtitle: 'Chief Admin custom notifications & repeatable templates' },
  logs: { title: 'System Logs', subtitle: 'Application & desktop activity audit trail' },
  settings: { title: 'Settings', subtitle: 'Credentials, app version & preferences' },
};

function buildMemberQrPayload(m) {
  return `SLPS-MEMBER:${m.id || ''}:${formatName(m)}:${m.blood_group || ''}`;
}

function buildFamilyQrPayload(f, headMember) {
  const fName =
    f.name ||
    [f.first_name, f.middle_name, f.last_name].filter(Boolean).join(' ') ||
    'Family Member';
  return (
    'SLPS-FAMILY:' +
    JSON.stringify({
      v: 1,
      type: 'family_member',
      id: f.id || '',
      head_id: f.head_member_id || headMember?.id || '',
      head_name: f.head_member_name || (headMember ? formatName(headMember) : ''),
      name: fName,
      relation: f.relation || '',
      dob: f.dob || '',
      gender: f.gender || '',
      marital_status: f.marital_status || '',
      blood_group: f.blood_group || '',
      phone: f.phone || '',
      email: f.email || '',
      maternal_surname: f.maternal_surname || '',
      occupation: f.occupation || '',
      qualification: f.qualification || '',
      native_place: f.native_place || headMember?.native_place || '',
      role: f.role || 'Family Member',
    })
  );
}

function renderQrToCanvas(canvas, qrData, size = 210) {
  if (!canvas) return false;
  if (typeof window.qrcode === 'function') {
    const qr = window.qrcode(0, 'M');
    qr.addData(qrData);
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 2;
    const total = count + quiet * 2;
    const scale = Math.max(2, Math.floor(size / total));
    const finalSize = total * scale;
    canvas.width = finalSize;
    canvas.height = finalSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, finalSize, finalSize);
    ctx.fillStyle = '#0D2246';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return true;
  }
  return false;
}

function openQrPassModal(title, qrData, subtitleLines, filePrefix) {
  openModal(
    title,
    `
    <div style="display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.6px;color:var(--primary);text-transform:uppercase;">
        SLPS VAPI • DIGITAL ID
      </div>
      <div class="qr-frame" id="member-qr-frame" style="border:1px solid var(--line);background:#ffffff;padding:12px;border-radius:12px;">
        <canvas id="member-qr-canvas" width="210" height="210" style="display:block;width:210px;height:210px;"></canvas>
      </div>
      <div class="entity-meta" style="display:grid;gap:4px;">
        ${subtitleLines.map((line) => `<div>${line}</div>`).join('')}
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="btn-dl-member-qr">⬇ Download QR</button>
    </div>`
  );
  const canvas = document.getElementById('member-qr-canvas');
  const drewCanvas = renderQrToCanvas(canvas, qrData, 210);
  if (!drewCanvas) {
    const frame = document.getElementById('member-qr-frame');
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&color=0D2246&data=${encodeURIComponent(qrData)}`;
    if (frame) {
      frame.innerHTML = `<img id="member-qr-img" src="${qrUrl}" alt="QR Code" style="display:block;width:210px;height:210px;" />`;
    }
    document.getElementById('btn-dl-member-qr').onclick = () => {
      window.open(qrUrl, '_blank', 'noopener,noreferrer');
    };
  } else {
    document.getElementById('btn-dl-member-qr').onclick = () => {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${filePrefix || 'slps'}_qr.png`;
      a.click();
    };
  }
}

function matchesQuery(obj, fields) {
  const q = store.searchQuery.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(obj?.[f] || '').toLowerCase().includes(q));
}

export function renderCurrentView(navigate) {
  const main = document.getElementById('main-content');
  if (!main) return;

  switch (store.route) {
    case 'dashboard':
      renderDashboard(main, navigate);
      break;
    case 'members':
      renderMembers(main);
      break;
    case 'approvals':
      renderApprovals(main);
      break;
    case 'trustees':
      renderTrustees(main);
      break;
    case 'events':
      renderEvents(main);
      break;
    case 'notices':
      renderNotices(main);
      break;
    case 'businesses':
      renderBusinesses(main);
      break;
    case 'jobs':
      renderJobs(main);
      break;
    case 'matrimonial':
      renderMatrimonial(main);
      break;
    case 'samaj_social_feed':
      renderSamajSocialFeed(main);
      break;
    case 'social_media':
      renderSocialMedia(main);
      break;
    case 'manage_ads':
      renderManageAds(main);
      break;
    case 'notifier':
      renderNotifier(main);
      break;
    case 'logs':
      renderLogs(main);
      break;
    case 'settings':
      renderSettings(main);
      break;
    default:
      renderDashboard(main, navigate);
  }
}

function renderDashboard(main, navigate) {
  const u = store.user;
  const members = store.data.members || [];
  const totalMembers = members.length || store.data.kpis?.total_members || 0;
  const verifiedMembers = members.filter(
    (m) => (m.verification_status || 'verified').toLowerCase() === 'verified'
  ).length;
  const committeeMembers = members.filter(
    (m) => (m.role || '').toLowerCase() === 'committee'
  ).length;
  const pendingMembers = members.filter(
    (m) => (m.verification_status || '').toLowerCase() === 'pending'
  ).length;

  const bloodCounts = {};
  let totalDonors = 0;
  members.forEach((m) => {
    const bg = (m.blood_group || '').trim().toUpperCase();
    if (bg && bg !== 'UNKNOWN' && bg !== 'N/A' && bg !== '-') {
      bloodCounts[bg] = (bloodCounts[bg] || 0) + 1;
      totalDonors++;
    }
  });
  const bloodGroupsOrder = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];
  const sortedBloodGroups = Object.keys(bloodCounts).sort((a, b) => {
    const ia = bloodGroupsOrder.indexOf(a);
    const ib = bloodGroupsOrder.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const recentNotices = (store.data.notices || []).slice(0, 4);
  const recentAds = (store.data.ads || []).slice(0, 3);

  const heroTitle = u ? `Welcome, ${formatName(u)}` : 'Welcome to SLPS VAPI DESKTOP';
  const heroSub = u
    ? `Member ID: ${u.id || 'N/A'} • Role: ${(u.role || 'member').toUpperCase()}`
    : 'SLPS Vapi Community Portal';

  main.innerHTML = `
    <div class="hero-banner">
      <div>
        <h2>Welcome, Saurashtra Leuva Patel Samaj</h2>
      </div>
      <button class="btn btn-secondary" id="btn-hero-add-member">+ Add Member</button>
    </div>

    <!-- Interactive Portal Details Card -->
    <div class="portal-card">
      <div class="portal-card-head">
        <div>
          <h3>Portal Details &amp; Live Overview</h3>
          <p class="entity-meta">Click any metric to inspect or filter live records</p>
        </div>
        <span class="badge-pill badge-success">● Live Database</span>
      </div>

      <div class="portal-stats-grid">
        <div class="portal-stat-tile" data-nav="members">
          <div class="portal-stat-label"><span>Total Members</span><span>👥</span></div>
          <div class="portal-stat-val">${totalMembers}</div>
        </div>
        <div class="portal-stat-tile" data-nav="members">
          <div class="portal-stat-label"><span>Verified Members</span><span>✅</span></div>
          <div class="portal-stat-val">${verifiedMembers}</div>
        </div>
        <div class="portal-stat-tile" data-nav="members">
          <div class="portal-stat-label"><span>Committee Members</span><span>🏛️</span></div>
          <div class="portal-stat-val">${committeeMembers}</div>
        </div>
        <div class="portal-stat-tile" data-nav="approvals">
          <div class="portal-stat-label"><span>Pending Approvals</span><span>⏳</span></div>
          <div class="portal-stat-val">${pendingMembers}</div>
        </div>
      </div>

      <div class="blood-donors-bar">
        <div>
          <strong style="font-size:14px;">🩸 Blood Donors Directory (${totalDonors})</strong>
          <div class="entity-meta">Click a blood group to view matching donors</div>
        </div>
        <div class="blood-pills">
          ${
            sortedBloodGroups.length === 0
              ? '<span class="entity-meta">No blood group data yet</span>'
              : sortedBloodGroups
                  .map(
                    (bg) =>
                      `<button type="button" class="blood-pill" data-blood-view="${esc(bg)}">${esc(bg)} (${bloodCounts[bg]})</button>`
                  )
                  .join('')
          }
        </div>
      </div>

      <div class="portal-card-footer">
        <span class="entity-meta">Need to onboard a new member directly?</span>
        <button type="button" class="btn btn-primary" id="btn-portal-add-member">+ Add Member</button>
      </div>
    </div>

    <!-- Live Application Modules Summary -->
    <div class="kpi-grid">
      <div class="kpi-card" data-nav="businesses">
        <div class="kpi-top"><span class="kpi-label">Business Directory</span><span class="kpi-icon">💼</span></div>
        <div class="kpi-value">${esc(store.data.businesses.length)}</div>
      </div>
      <div class="kpi-card" data-nav="jobs">
        <div class="kpi-top"><span class="kpi-label">Job Portal</span><span class="kpi-icon">🧑‍💻</span></div>
        <div class="kpi-value">${esc(store.data.jobs.length)}</div>
      </div>
      <div class="kpi-card" data-nav="matrimonial">
        <div class="kpi-top"><span class="kpi-label">Matrimonial</span><span class="kpi-icon">💍</span></div>
        <div class="kpi-value">${esc(store.data.matrimonial.length)}</div>
      </div>
      <div class="kpi-card" data-nav="manage_ads">
        <div class="kpi-top"><span class="kpi-label">Active Ads</span><span class="kpi-icon">🖼️</span></div>
        <div class="kpi-value">${esc(store.data.ads.length)}</div>
      </div>
    </div>

    <div class="section-grid-2">
      <div class="panel">
        <div class="panel-header">
          <h3>📢 Latest Notices</h3>
          <button class="btn btn-secondary btn-sm" data-nav="notices">View All</button>
        </div>
        ${
          recentNotices.length === 0
            ? '<p class="entity-meta">No notices posted yet.</p>'
            : recentNotices
                .map(
                  (n) => `
              <div style="padding:10px 0;border-bottom:1px solid var(--line);">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${n.pinned ? '📌 ' : ''}${esc(n.title || 'Notice')}</strong>
                  <span class="badge-pill">${esc(n.category || 'General')}</span>
                </div>
                <p class="entity-meta" style="margin-top:4px;">${esc(((n.description || n.content) || '').slice(0, 120))}${((n.description || n.content) || '').length > 120 ? '...' : ''}</p>
              </div>`
                )
                .join('')
        }
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>📰 Social Feed &amp; Ads Snapshot</h3>
          <button class="btn btn-secondary btn-sm" data-nav="samaj_social_feed">Open Feed</button>
        </div>
        <div style="display:grid;gap:10px;">
          <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line);">
            <span>Social Feed Posts</span>
            <strong>${esc((store.data.socialFeed || []).length)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line);">
            <span>Published Notices</span>
            <strong>${esc((store.data.notices || []).length)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:8px 0;">
            <span>Active Ad Banners</span>
            <strong>${esc(recentAds.length)} / ${esc((store.data.ads || []).length)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  main.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  main.querySelectorAll('[data-blood-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bg = btn.dataset.bloodView;
      const donors = members.filter((m) => (m.blood_group || '').trim().toUpperCase() === bg);
      openModal(
        `🩸 Blood Group ${bg} Donors (${donors.length})`,
        donors.length === 0
          ? '<p class="entity-meta">No donors found.</p>'
          : `<div class="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Mobile</th><th>City</th></tr></thead>
                <tbody>
                  ${donors
                    .map(
                      (d) => `
                    <tr>
                      <td><strong>${esc(formatName(d))}</strong></td>
                      <td>${esc(d.phone || '—')}</td>
                      <td>${esc(d.city || 'Vapi')}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      );
    });
  });

  const openAddMemberModal = () => {
    openModal(
      'Add New Member',
      `
      <form id="form-overview-add-member">
        <div class="form-row">
          <div class="form-group"><label>First Name *</label><input id="om-first" class="form-control" required /></div>
          <div class="form-group"><label>Middle Name</label><input id="om-middle" class="form-control" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Last Name *</label><input id="om-last" class="form-control" required /></div>
          <div class="form-group"><label>10-Digit Mobile *</label><input id="om-phone" class="form-control" maxlength="10" required /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Date of Birth</label><input id="om-dob" class="form-control" type="date" /></div>
          <div class="form-group"><label>Blood Group</label>
            <select id="om-blood" class="form-control">
              <option value="">Select</option>
              <option>A+</option><option>A-</option><option>B+</option><option>B-</option>
              <option>O+</option><option>O-</option><option>AB+</option><option>AB-</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>City</label><input id="om-city" class="form-control" value="Vapi" /></div>
          <div class="form-group"><label>Native Place</label><input id="om-native" class="form-control" /></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btn-om-save">Save Member</button>
      </form>`
    );

    document.getElementById('form-overview-add-member').onsubmit = async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('btn-om-save');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        const res = await api.registerMember({
          first_name: document.getElementById('om-first').value.trim(),
          middle_name: document.getElementById('om-middle').value.trim(),
          last_name: document.getElementById('om-last').value.trim(),
          phone: document.getElementById('om-phone').value.trim(),
          dob: document.getElementById('om-dob').value.trim(),
          blood_group: document.getElementById('om-blood').value,
          city: document.getElementById('om-city').value.trim() || 'Vapi',
          native_place: document.getElementById('om-native').value.trim(),
          role: 'member',
          admin_created: isFullAdmin(),
          admin_id: store.user?.id || '',
        });
        if (res.status === 'success') {
          showToast('Member added successfully!', 'success');
          closeModal();
          await syncAllData();
          renderDashboard(main, navigate);
        } else {
          showToast(res.message || 'Failed to add member', 'error');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Member';
      }
    };
  };

  document.getElementById('btn-hero-add-member')?.addEventListener('click', openAddMemberModal);
  document.getElementById('btn-portal-add-member')?.addEventListener('click', openAddMemberModal);
}

function renderMembers(main) {
  let activeTab = 'all';
  let localSearch = '';
  let sortBy = 'name_asc';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const allMembers = store.data.members || [];
    const counts = {
      all: allMembers.length,
      verified: allMembers.filter((m) => (m.verification_status || 'verified').toLowerCase() === 'verified').length,
      pending: allMembers.filter((m) => (m.verification_status || '').toLowerCase() === 'pending').length,
      trustee: allMembers.filter((m) => (m.role || '').toLowerCase() === 'trustee').length,
      committee: allMembers.filter((m) => (m.role || '').toLowerCase() === 'committee').length,
      admin: allMembers.filter((m) => (m.role || '').toLowerCase().includes('admin')).length,
    };

    const q = (localSearch || store.searchQuery || '').trim().toLowerCase();

    let list = allMembers.filter((m) => {
      const role = (m.role || 'member').toLowerCase();
      const status = (m.verification_status || 'verified').toLowerCase();
      if (activeTab === 'verified' && status !== 'verified') return false;
      if (activeTab === 'pending' && status !== 'pending') return false;
      if (activeTab === 'trustee' && role !== 'trustee') return false;
      if (activeTab === 'committee' && role !== 'committee') return false;
      if (activeTab === 'admin' && !role.includes('admin')) return false;

      if (!q) return true;
      return [
        m.id,
        formatName(m),
        m.phone,
        m.city,
        m.native_place,
        m.occupation,
        m.business_name,
        m.blood_group,
      ].some((v) => String(v || '').toLowerCase().includes(q));
    });

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return formatName(a).localeCompare(formatName(b));
      if (sortBy === 'name_desc') return formatName(b).localeCompare(formatName(a));
      if (sortBy === 'id_asc') return String(a.id || '').localeCompare(String(b.id || ''));
      if (sortBy === 'id_desc') return String(b.id || '').localeCompare(String(a.id || ''));
      return 0;
    });

    const tabs = [
      { key: 'all', label: `All (${counts.all})` },
      { key: 'verified', label: `Verified (${counts.verified})` },
      { key: 'pending', label: `Pending (${counts.pending})` },
      { key: 'trustee', label: `Trustee (${counts.trustee})` },
      { key: 'committee', label: `Committee (${counts.committee})` },
      { key: 'admin', label: `Admin (${counts.admin})` },
    ];

    main.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters" style="flex:1;">
          <input
            type="search"
            id="member-local-search"
            class="form-control"
            style="min-width:260px;flex:1;max-width:380px;"
            placeholder="Search by name, ID, phone, blood group, business..."
            value="${esc(localSearch)}"
          />
          <select id="member-sort" class="form-control">
            <option value="name_asc" ${sortBy === 'name_asc' ? 'selected' : ''}>Sort: Name (A–Z)</option>
            <option value="name_desc" ${sortBy === 'name_desc' ? 'selected' : ''}>Sort: Name (Z–A)</option>
            <option value="id_asc" ${sortBy === 'id_asc' ? 'selected' : ''}>Sort: ID (Ascending)</option>
            <option value="id_desc" ${sortBy === 'id_desc' ? 'selected' : ''}>Sort: ID (Descending)</option>
          </select>
        </div>
        <button class="btn btn-secondary btn-sm" id="btn-export-members">⬇ Export CSV</button>
      </div>

      <div class="member-filter-tabs">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="filter-tab ${activeTab === t.key ? 'active' : ''}" data-tab="${t.key}">${t.label}</button>`
          )
          .join('')}
      </div>

      ${
        list.length === 0
          ? '<div class="empty-state">No matching members found.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((m) => {
                  const name = formatName(m);
                  const photo = m.avatar || m.photo_url || m.profile_photo || m.image_url || '';
                  const role = (m.role || 'member').toLowerCase();
                  const roleGlowClass =
                    role === 'admin' || role === 'chief_admin'
                      ? 'role-glow-admin'
                      : role === 'committee'
                      ? 'role-glow-committee'
                      : role === 'trustee'
                      ? 'role-glow-trustee'
                      : '';
                  const isVerified = (m.verification_status || 'verified').toLowerCase() === 'verified';
                  const business = m.business_name || m.occupation || '—';
                  return `
                  <div class="member-card ${roleGlowClass}" data-card-id="${esc(m.id)}">
                    <div class="member-card-top">
                      ${
                        photo
                          ? `<img src="${esc(photo)}" alt="${esc(name)}" class="member-avatar-img" />`
                          : `<div class="member-avatar-fallback">${esc(getInitials(name))}</div>`
                      }
                      <div class="member-card-title">
                        <h4 title="${esc(name)}">${esc(name)}</h4>
                        <div class="member-card-id">ID: ${esc(m.id)} • ${isVerified ? 'Verified' : 'Pending'}</div>
                      </div>
                    </div>

                    <select class="member-role-select" data-role-for="${esc(m.id)}" ${!isFullAdmin() ? 'disabled' : ''}>
                      <option value="member" ${role === 'member' ? 'selected' : ''}>Member</option>
                      <option value="committee" ${role === 'committee' ? 'selected' : ''}>Committee Member</option>
                      <option value="trustee" ${role === 'trustee' ? 'selected' : ''}>Trustee</option>
                      <option value="admin" ${role === 'admin' || role === 'chief_admin' ? 'selected' : ''}>Admin</option>
                    </select>

                    <div class="member-transparent-info">
                      <div><span class="lbl">Blood Group :</span><span class="val">${esc(m.blood_group || '—')}</span></div>
                      <div><span class="lbl">Business :</span><span class="val">${esc(business)}</span></div>
                      <div><span class="lbl">Date of Birth :</span><span class="val">${esc(formatDobDMY(m.dob))}</span></div>
                    </div>

                    <div class="member-card-actions">
                      <button type="button" class="member-act-btn" data-act="verify" data-id="${esc(m.id)}" title="${isVerified ? 'Unverify Member' : 'Verify Member'}">
                        ${isVerified ? 'Unverify' : 'Verify'}
                      </button>
                      <button type="button" class="member-act-btn" data-act="family" data-id="${esc(m.id)}" title="View Family">
                        Family
                      </button>
                      <button type="button" class="member-act-btn" data-act="edit" data-id="${esc(m.id)}" title="Edit Member">
                        Edit
                      </button>
                      <button type="button" class="member-act-btn" data-act="qr" data-id="${esc(m.id)}" title="View Member QR">
                        QR
                      </button>
                      <button type="button" class="member-act-btn" data-act="photo" data-id="${esc(m.id)}" title="View / Update Photo">
                        Photo
                      </button>
                      <button type="button" class="member-act-btn" data-act="lock" data-id="${esc(m.id)}" title="Reset Password to DOB">
                        Lock
                      </button>
                      <button type="button" class="member-act-btn" data-act="refresh" data-id="${esc(m.id)}" title="Refresh Member">
                        Refresh
                      </button>
                      <button type="button" class="member-act-btn danger" data-act="delete" data-id="${esc(m.id)}" title="Delete Member">
                        Delete
                      </button>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    const searchInput = document.getElementById('member-local-search');
    searchInput.oninput = (e) => {
      localSearch = e.target.value;
      draw();
      const el = document.getElementById('member-local-search');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };

    document.getElementById('member-sort').onchange = (e) => {
      sortBy = e.target.value;
      draw();
    };

    main.querySelectorAll('.filter-tab').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        draw();
      };
    });

    document.getElementById('btn-export-members').onclick = () => {
      downloadCsv('slps_members.csv', list, [
        { key: 'id', label: 'Member ID' },
        { key: 'first_name', label: 'First Name' },
        { key: 'last_name', label: 'Last Name' },
        { key: 'phone', label: 'Phone' },
        { key: 'blood_group', label: 'Blood Group' },
        { key: 'occupation', label: 'Business' },
        { key: 'dob', label: 'DOB' },
        { key: 'role', label: 'Role' },
      ]);
    };

    main.querySelectorAll('[data-role-for]').forEach((sel) => {
      sel.onchange = async (e) => {
        const memberId = sel.dataset.roleFor;
        const newRole = e.target.value;
        const res = await api.updateRole(memberId, newRole, adminId);
        if (res.status === 'success') {
          showToast(`Role updated to ${newRole}`, 'success');
          await syncAllData();
          draw();
        } else {
          showToast(res.message || 'Role update failed', 'error');
          draw();
        }
      };
    });

    main.querySelectorAll('.member-act-btn').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const member = allMembers.find((x) => x.id === id);
        if (!member) return;

        if (act === 'verify') {
          const isVerified = (member.verification_status || 'verified').toLowerCase() === 'verified';
          const nextStatus = isVerified ? 'pending' : 'verified';
          const res = await api.updateVerification(id, nextStatus, adminId);
          if (res.status === 'success') {
            showToast(`Member marked ${nextStatus}`, 'success');
            await syncAllData();
            draw();
          } else {
            showToast(res.message || 'Failed', 'error');
          }
        } else if (act === 'family') {
          const openFamilyManager = async () => {
            openModal(`Family — ${formatName(member)}`, '<p class="entity-meta">Loading family members...</p>');
            const headId = member.head_member_id || member.id;
            const res = await api.getFamilyMembers(headId);
            const fam = res?.data || [];

            openModal(
              `Family — ${formatName(member)} (${fam.length})`,
              `
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                <span class="entity-meta">Head ID: <strong>${esc(headId)}</strong></span>
                <button type="button" class="btn btn-primary btn-sm" id="btn-modal-add-fam">+ Add Family Member</button>
              </div>
              ${
                fam.length === 0
                  ? '<p class="entity-meta">No family members linked to this profile.</p>'
                  : `<div style="display:grid;gap:10px;">
                      ${fam
                        .map((f) => {
                          const fName = f.name || [f.first_name, f.middle_name, f.last_name].filter(Boolean).join(' ') || 'Family Member';
                          return `
                          <div style="border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
                            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                              ${
                                f.photo
                                  ? `<img src="${esc(f.photo)}" alt="${esc(fName)}" class="member-avatar-img" style="width:42px;height:42px;" />`
                                  : `<div class="member-avatar-fallback" style="width:42px;height:42px;font-size:13px;">${esc(getInitials(fName))}</div>`
                              }
                              <div style="min-width:0;">
                                <div style="font-weight:700;font-size:14px;">${esc(fName)} <span class="entity-meta">(${esc(f.id)})</span></div>
                                <div class="entity-meta">
                                  ${esc(f.relation || '—')} • Blood: ${esc(f.blood_group || '—')} • DOB: ${esc(formatDobDMY(f.dob))}
                                </div>
                                <div class="entity-meta">
                                  ${f.phone ? '📞 ' + esc(f.phone) + ' • ' : ''}${esc(f.occupation || '')} ${f.qualification ? '• ' + esc(f.qualification) : ''}
                                </div>
                              </div>
                            </div>
                            <div style="display:flex;gap:6px;flex-shrink:0;">
                              <button type="button" class="member-act-btn" data-fam-qr="${esc(f.id)}">QR</button>
                              <button type="button" class="member-act-btn" data-fam-edit="${esc(f.id)}">Edit</button>
                              <button type="button" class="member-act-btn danger" data-fam-del="${esc(f.id)}">Delete</button>
                            </div>
                          </div>`;
                        })
                        .join('')}
                    </div>`
              }`
            );

            const openFamForm = (existingFam) => {
              const isEdit = Boolean(existingFam);
              const existingFullName =
                existingFam?.name ||
                [existingFam?.first_name, existingFam?.middle_name, existingFam?.last_name]
                  .filter(Boolean)
                  .join(' ');
              const relations = [
                'Spouse',
                'Wife',
                'Husband',
                'Son',
                'Daughter',
                'Father',
                'Mother',
                'Brother',
                'Sister',
                'Grandfather',
                'Grandmother',
                'Grandson',
                'Granddaughter',
                'Father-in-law',
                'Mother-in-law',
                'Son-in-law',
                'Daughter-in-law',
                'Brother-in-law',
                'Sister-in-law',
                'Uncle',
                'Aunt',
                'Nephew',
                'Niece',
                'Cousin',
                'Other',
              ];
              const curRel = existingFam?.relation || '';
              if (curRel && !relations.includes(curRel)) relations.unshift(curRel);

              const famRoles = [
                'Family Member',
                'Family Head',
                'Committee Member',
                'Trustee',
                'Admin',
              ];
              const curFamRole = existingFam?.role || 'Family Member';
              if (curFamRole && !famRoles.includes(curFamRole)) famRoles.unshift(curFamRole);

              openModal(
                isEdit ? `Edit Family Member — ${existingFullName}` : `Add Family Member — ${formatName(member)}`,
                `
                <form id="form-fam-upsert">
                  <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
                    ${
                      existingFam?.photo
                        ? `<img id="fam-photo-prev" src="${esc(existingFam.photo)}" class="member-avatar-img" style="width:54px;height:54px;" />`
                        : `<div class="member-avatar-fallback" style="width:54px;height:54px;font-size:16px;">${esc(getInitials(existingFullName || 'FM'))}</div>`
                    }
                    <div style="flex:1;display:grid;gap:6px;">
                      <input id="fm-photo-url" class="form-control" type="url" placeholder="Photo URL (https://...)" value="${esc(existingFam?.photo || '')}" />
                      <input id="fm-photo-file" class="form-control" type="file" accept="image/*" />
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group"><label>Full Name *</label><input id="fm-fullname" class="form-control" value="${esc(existingFullName)}" required /></div>
                    <div class="form-group">
                      <label>Relationship *</label>
                      <select id="fm-rel" class="form-control" required>
                        <option value="">Select Relationship</option>
                        ${relations.map((r) => `<option value="${esc(r)}" ${curRel === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group"><label>Date of Birth (DD-MM-YYYY)</label><input id="fm-dob" class="form-control" placeholder="DD-MM-YYYY" value="${esc(existingFam?.dob ? formatDobDMY(existingFam.dob) : '')}" /></div>
                    <div class="form-group"><label>Gender</label>
                      <select id="fm-gender" class="form-control">
                        ${['Male', 'Female', 'Other'].map((g) => `<option value="${g}" ${(existingFam?.gender || 'Male') === g ? 'selected' : ''}>${g}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group"><label>Blood Group</label>
                      <select id="fm-blood" class="form-control">
                        <option value="">Select</option>
                        ${['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => `<option value="${bg}" ${(existingFam?.blood_group || '') === bg ? 'selected' : ''}>${bg}</option>`).join('')}
                      </select>
                    </div>
                    <div class="form-group"><label>Marital Status</label>
                      <select id="fm-marital" class="form-control">
                        <option value="">Select</option>
                        ${['Single', 'Married', 'Widowed', 'Divorced'].map((ms) => `<option value="${ms}" ${(existingFam?.marital_status || '') === ms ? 'selected' : ''}>${ms}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group"><label>Occupation</label><input id="fm-occ" class="form-control" value="${esc(existingFam?.occupation || '')}" /></div>
                    <div class="form-group"><label>Qualification</label><input id="fm-qual" class="form-control" value="${esc(existingFam?.qualification || '')}" /></div>
                  </div>
                  <div class="form-row">
                    <div class="form-group"><label>Phone Number</label><input id="fm-phone" class="form-control" value="${esc(existingFam?.phone || '')}" /></div>
                    <div class="form-group"><label>Maternal Surname</label><input id="fm-maternal" class="form-control" value="${esc(existingFam?.maternal_surname || '')}" /></div>
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label>Role</label>
                      <select id="fm-role" class="form-control">
                        ${famRoles.map((rl) => `<option value="${esc(rl)}" ${curFamRole === rl ? 'selected' : ''}>${esc(rl)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="form-group"><label>Email Address</label><input id="fm-email" class="form-control" type="email" value="${esc(existingFam?.email || '')}" /></div>
                  </div>
                  <div style="display:flex;gap:10px;margin-top:8px;">
                    <button type="button" class="btn btn-secondary" id="btn-fam-back">← Back</button>
                    <button type="submit" class="btn btn-primary" style="flex:1;" id="btn-fam-save">${isEdit ? 'Save Family Member' : 'Add Family Member'}</button>
                  </div>
                </form>`
              );

              let famPhotoDataUrl = '';
              document.getElementById('fm-photo-file')?.addEventListener('change', (ev) => {
                const file = ev.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  famPhotoDataUrl = String(reader.result || '');
                  const prev = document.getElementById('fam-photo-prev');
                  if (prev) prev.src = famPhotoDataUrl;
                };
                reader.readAsDataURL(file);
              });

              document.getElementById('btn-fam-back').onclick = openFamilyManager;
              document.getElementById('form-fam-upsert').onsubmit = async (e) => {
                e.preventDefault();
                const saveBtn = document.getElementById('btn-fam-save');
                saveBtn.disabled = true;
                const fullName = document.getElementById('fm-fullname').value.trim();
                const parts = fullName.split(/\s+/).filter(Boolean);
                const first = parts[0] || '';
                const last = parts.length > 1 ? parts[parts.length - 1] : '';
                const middle = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';

                const payload = {
                  id: existingFam?.id || '',
                  head_member_id: headId,
                  head_member_name: formatName(member),
                  first_name: first,
                  middle_name: middle,
                  last_name: last,
                  name: fullName,
                  relation: document.getElementById('fm-rel').value,
                  dob: normalizeDobForSave(document.getElementById('fm-dob').value),
                  gender: document.getElementById('fm-gender').value,
                  blood_group: document.getElementById('fm-blood').value,
                  marital_status: document.getElementById('fm-marital').value,
                  occupation: document.getElementById('fm-occ').value.trim(),
                  qualification: document.getElementById('fm-qual').value.trim(),
                  phone: document.getElementById('fm-phone').value.trim(),
                  maternal_surname: document.getElementById('fm-maternal').value.trim(),
                  role: document.getElementById('fm-role').value,
                  email: document.getElementById('fm-email').value.trim(),
                  native_place: existingFam?.native_place || member.native_place || '',
                  photo: famPhotoDataUrl || document.getElementById('fm-photo-url').value.trim(),
                };
                const saveRes = await api.upsertFamilyMember(payload);
                if (saveRes.status === 'success') {
                  showToast('Family member saved!', 'success');
                  await openFamilyManager();
                } else {
                  showToast(saveRes.message || 'Save failed', 'error');
                  saveBtn.disabled = false;
                }
              };
            };

            document.getElementById('btn-modal-add-fam')?.addEventListener('click', () => openFamForm(null));
            document.querySelectorAll('[data-fam-qr]').forEach((b) => {
              b.onclick = () => {
                const target = fam.find((x) => x.id === b.dataset.famQr);
                if (!target) return;
                const fName = target.name || [target.first_name, target.middle_name, target.last_name].filter(Boolean).join(' ') || 'Family Member';
                openQrPassModal(
                  `Family QR — ${fName}`,
                  buildFamilyQrPayload(target, member),
                  [
                    `<strong>Family ID:</strong> ${esc(target.id)}`,
                    `<strong>Relation:</strong> ${esc(target.relation || '—')}`,
                    `<strong>Head ID:</strong> ${esc(headId)}`,
                  ],
                  target.id
                );
              };
            });
            document.querySelectorAll('[data-fam-edit]').forEach((b) => {
              b.onclick = () => {
                const target = fam.find((x) => x.id === b.dataset.famEdit);
                if (target) openFamForm(target);
              };
            });
            document.querySelectorAll('[data-fam-del]').forEach((b) => {
              b.onclick = () => {
                const fid = b.dataset.famDel;
                confirmDeleteModal(
                  'Delete Family Member',
                  `Are you sure you want to remove family member ${fid}?`,
                  async () => {
                    const delRes = await api.deleteFamilyMember(fid);
                    if (delRes.status === 'success') {
                      showToast('Family member deleted.', 'info');
                      await openFamilyManager();
                    } else {
                      showToast(delRes.message || 'Delete failed', 'error');
                    }
                  }
                );
              };
            });
          };
          await openFamilyManager();
        } else if (act === 'edit') {
          const perm = member.permanent_address || {};
          const nat = member.native_address || {};
          const curAvatar = member.avatar || member.photo_url || member.profile_photo || '';
          const curRole = (member.role || 'member').toLowerCase();
          const curMemType = member.membership_type || 'General Member';

          openModal(
            `Edit Member — ${formatName(member)}`,
            `
            <form id="form-edit-member-card">
              <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px;">
                ${
                  curAvatar
                    ? `<img id="em-avatar-preview" src="${esc(curAvatar)}" alt="Avatar" class="member-avatar-img" style="width:64px;height:64px;" />`
                    : `<div id="em-avatar-fallback" class="member-avatar-fallback" style="width:64px;height:64px;font-size:20px;">${esc(getInitials(formatName(member)))}</div>`
                }
                <div style="flex:1;display:grid;gap:8px;">
                  <input id="em-avatar-url" class="form-control" type="url" placeholder="Profile Image URL (https://...)" value="${esc(curAvatar)}" />
                  <input id="em-avatar-file" class="form-control" type="file" accept="image/*" />
                </div>
              </div>

              <div class="form-row">
                <div class="form-group"><label>First Name *</label><input id="em-first" class="form-control" value="${esc(member.first_name)}" required /></div>
                <div class="form-group"><label>Middle Name</label><input id="em-middle" class="form-control" value="${esc(member.middle_name)}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>Last Name *</label><input id="em-last" class="form-control" value="${esc(member.last_name)}" required /></div>
                <div class="form-group"><label>Phone Number</label><input id="em-phone" class="form-control" value="${esc(member.phone)}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>Email Address</label><input id="em-email" class="form-control" type="email" value="${esc(member.email)}" /></div>
                <div class="form-group"><label>Date of Birth (DD-MM-YYYY)</label><input id="em-dob" class="form-control" value="${esc(member.dob ? formatDobDMY(member.dob) : '')}" placeholder="DD-MM-YYYY" /></div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Gender</label>
                  <select id="em-gender" class="form-control">
                    ${['Male', 'Female', 'Other'].map((g) => `<option value="${g}" ${(member.gender || 'Male') === g ? 'selected' : ''}>${g}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Marital Status</label>
                  <select id="em-marital" class="form-control">
                    <option value="">Select</option>
                    ${['Single', 'Married', 'Widowed', 'Divorced'].map((ms) => `<option value="${ms}" ${(member.marital_status || '') === ms ? 'selected' : ''}>${ms}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Blood Group</label>
                  <select id="em-blood" class="form-control">
                    <option value="">Select</option>
                    ${['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => `<option value="${bg}" ${(member.blood_group || '') === bg ? 'selected' : ''}>${bg}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group"><label>Qualification</label><input id="em-qual" class="form-control" value="${esc(member.qualification)}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>Occupation</label><input id="em-occ" class="form-control" value="${esc(member.occupation)}" /></div>
                <div class="form-group"><label>Native Place / Village</label><input id="em-native" class="form-control" value="${esc(member.native_place)}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Samaj Role</label>
                  <select id="em-role" class="form-control">
                    <option value="member" ${curRole === 'member' ? 'selected' : ''}>Member</option>
                    <option value="committee" ${curRole === 'committee' ? 'selected' : ''}>Committee Member</option>
                    <option value="trustee" ${curRole === 'trustee' ? 'selected' : ''}>Trustee</option>
                    <option value="admin" ${curRole === 'admin' || curRole === 'chief_admin' ? 'selected' : ''}>Admin</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Membership Type</label>
                  <select id="em-memtype" class="form-control">
                    ${['General Member', 'Life Member', 'Patron', 'Trustee', 'Youth'].map((mt) => `<option value="${mt}" ${curMemType === mt ? 'selected' : ''}>${mt}</option>`).join('')}
                  </select>
                </div>
              </div>

              <h4 style="margin:14px 0 8px;font-size:13px;color:var(--muted);text-transform:uppercase;">Permanent Address</h4>
              <div class="form-row">
                <div class="form-group"><label>House / Flat</label><input id="em-p-house" class="form-control" value="${esc(perm.house || '')}" /></div>
                <div class="form-group"><label>Street</label><input id="em-p-street" class="form-control" value="${esc(perm.street || '')}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>City</label><input id="em-p-city" class="form-control" value="${esc(perm.city || member.city || '')}" /></div>
                <div class="form-group"><label>District</label><input id="em-p-dist" class="form-control" value="${esc(perm.district || member.district || '')}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>State</label><input id="em-p-state" class="form-control" value="${esc(perm.state || member.state || 'Gujarat')}" /></div>
                <div class="form-group"><label>Pincode</label><input id="em-p-pin" class="form-control" value="${esc(perm.pincode || member.pincode || '')}" /></div>
              </div>

              <h4 style="margin:14px 0 8px;font-size:13px;color:var(--muted);text-transform:uppercase;">Native Address</h4>
              <div class="form-row">
                <div class="form-group"><label>House / Faliyu</label><input id="em-n-house" class="form-control" value="${esc(nat.house || '')}" /></div>
                <div class="form-group"><label>Street</label><input id="em-n-street" class="form-control" value="${esc(nat.street || '')}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>City / Village</label><input id="em-n-city" class="form-control" value="${esc(nat.city || member.native_place || '')}" /></div>
                <div class="form-group"><label>District</label><input id="em-n-dist" class="form-control" value="${esc(nat.district || '')}" /></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>State</label><input id="em-n-state" class="form-control" value="${esc(nat.state || 'Gujarat')}" /></div>
                <div class="form-group"><label>Pincode</label><input id="em-n-pin" class="form-control" value="${esc(nat.pincode || '')}" /></div>
              </div>

              <button type="submit" class="btn btn-primary btn-block" id="btn-em-save">Save Changes</button>
            </form>`
          );

          let uploadedAvatarDataUrl = '';
          const avatarFileInput = document.getElementById('em-avatar-file');
          if (avatarFileInput) {
            avatarFileInput.onchange = (ev) => {
              const f = ev.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => {
                uploadedAvatarDataUrl = String(reader.result || '');
                const prev = document.getElementById('em-avatar-preview');
                if (prev) prev.src = uploadedAvatarDataUrl;
              };
              reader.readAsDataURL(f);
            };
          }

          document.getElementById('form-edit-member-card').onsubmit = async (e) => {
            e.preventDefault();
            const saveBtn = document.getElementById('btn-em-save');
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            const permAddress = {
              house: document.getElementById('em-p-house').value.trim(),
              street: document.getElementById('em-p-street').value.trim(),
              city: document.getElementById('em-p-city').value.trim(),
              district: document.getElementById('em-p-dist').value.trim(),
              state: document.getElementById('em-p-state').value.trim(),
              pincode: document.getElementById('em-p-pin').value.trim(),
            };
            const natAddress = {
              house: document.getElementById('em-n-house').value.trim(),
              street: document.getElementById('em-n-street').value.trim(),
              city: document.getElementById('em-n-city').value.trim(),
              district: document.getElementById('em-n-dist').value.trim(),
              state: document.getElementById('em-n-state').value.trim(),
              pincode: document.getElementById('em-n-pin').value.trim(),
            };
            const newRole = document.getElementById('em-role').value;
            const newAvatar = uploadedAvatarDataUrl || document.getElementById('em-avatar-url').value.trim();

            try {
              const res = await api.updateMember({
                member_id: member.id,
                id: member.id,
                avatar: newAvatar,
                first_name: document.getElementById('em-first').value.trim(),
                middle_name: document.getElementById('em-middle').value.trim(),
                last_name: document.getElementById('em-last').value.trim(),
                phone: document.getElementById('em-phone').value.trim(),
                email: document.getElementById('em-email').value.trim(),
                dob: normalizeDobForSave(document.getElementById('em-dob').value),
                gender: document.getElementById('em-gender').value,
                marital_status: document.getElementById('em-marital').value,
                blood_group: document.getElementById('em-blood').value,
                qualification: document.getElementById('em-qual').value.trim(),
                occupation: document.getElementById('em-occ').value.trim(),
                native_place: document.getElementById('em-native').value.trim(),
                membership_type: document.getElementById('em-memtype').value,
                city: permAddress.city,
                district: permAddress.district,
                state: permAddress.state,
                pincode: permAddress.pincode,
                permanent_address: permAddress,
                native_address: natAddress,
              });
              if (newRole !== curRole && isFullAdmin()) {
                await api.updateRole(member.id, newRole, adminId);
              }
              if (res.status === 'success') {
                showToast('Member updated!', 'success');
                closeModal();
                await syncAllData();
                draw();
              } else {
                showToast(res.message || 'Update failed', 'error');
              }
            } catch (err) {
              showToast(err.message, 'error');
            } finally {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Changes';
            }
          };
        } else if (act === 'qr') {
          openQrPassModal(
            `QR Pass — ${formatName(member)}`,
            buildMemberQrPayload(member),
            [
              `<strong>Member ID:</strong> ${esc(member.id)}`,
              `<strong>Blood Group:</strong> ${esc(member.blood_group || '—')}`,
              `<strong>Mobile:</strong> ${esc(member.phone || '—')}`,
            ],
            member.id
          );
        } else if (act === 'photo') {
          const currentPhoto = member.avatar || member.photo_url || member.profile_photo || member.image_url || '';
          openModal(
            `Profile Photo — ${formatName(member)}`,
            `
            <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
              ${
                currentPhoto
                  ? `<img id="photo-preview-img" src="${esc(currentPhoto)}" alt="${esc(formatName(member))}" style="width:140px;height:140px;border-radius:50%;object-fit:cover;border:2px solid var(--line);" />`
                  : `<div id="photo-preview-fallback" class="member-avatar-fallback" style="width:140px;height:140px;font-size:38px;">${esc(getInitials(formatName(member)))}</div>`
              }
              <form id="form-member-photo" style="width:100%;">
                <div class="form-group">
                  <label>Photo URL</label>
                  <input id="mp-url" class="form-control" type="url" value="${esc(currentPhoto)}" placeholder="https://..." />
                </div>
                <div class="form-group">
                  <label>Or Upload Image File</label>
                  <input id="mp-file" class="form-control" type="file" accept="image/*" />
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="btn-mp-save">Save Photo</button>
              </form>
            </div>`
          );
          let pendingDataUrl = '';
          const fileInput = document.getElementById('mp-file');
          if (fileInput) {
            fileInput.onchange = (ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                pendingDataUrl = String(reader.result || '');
              };
              reader.readAsDataURL(file);
            };
          }
          document.getElementById('form-member-photo').onsubmit = async (e) => {
            e.preventDefault();
            const urlVal = pendingDataUrl || document.getElementById('mp-url').value.trim();
            if (!urlVal) {
              showToast('Please enter a photo URL or choose an image.', 'error');
              return;
            }
            const res = await api.updateMember({ ...member, avatar: urlVal, photo_url: urlVal });
            if (res.status === 'success') {
              showToast('Profile photo updated!', 'success');
              closeModal();
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Failed to update photo', 'error');
            }
          };
        } else if (act === 'lock') {
          if (!confirm(`Reset password for ${formatName(member)} back to their DOB (DDMMYYYY)?`)) return;
          const res = await api.resetMemberPassword(id, adminId);
          if (res.status === 'success') {
            showToast(res.message || 'Password reset to default DOB.', 'success');
          } else {
            showToast(res.message || 'Reset failed', 'error');
          }
        } else if (act === 'refresh') {
          btn.textContent = '...';
          await syncAllData();
          showToast(`Refreshed ${formatName(member)}`, 'success');
          draw();
        } else if (act === 'delete') {
          confirmDeleteModal(
            'Delete Member',
            `Are you sure you want to permanently delete ${formatName(member)} (${id})? This action cannot be undone.`,
            async () => {
              const res = await api.deleteMember(id, adminId);
              if (res.status === 'success') {
                showToast('Member deleted.', 'info');
                await syncAllData();
                draw();
              } else {
                showToast(res.message || 'Delete failed', 'error');
              }
            }
          );
        }
      };
    });
  };
  draw();
}

function renderFamily(main) {
  if (!store.user) {
    main.innerHTML = '<div class="empty-state">Please sign in to view your family members.</div>';
    return;
  }
  const list = store.data.family;
  main.innerHTML = `
    <div class="toolbar">
      <span class="badge-pill">Family Head ID: ${esc(store.user.head_member_id || store.user.id)}</span>
      <button class="btn btn-primary btn-sm" id="btn-add-family">+ Add Family Member</button>
    </div>
    ${
      list.length === 0
        ? '<div class="empty-state">No family members linked yet. Click "+ Add Family Member" to add one.</div>'
        : `<div class="card-grid-3">
            ${list
              .map(
                (f) => `
              <div class="entity-card">
                <div class="entity-card-head">
                  <h4>${esc(f.name || f.first_name || 'Family Member')}</h4>
                  <span class="badge-pill">${esc(f.id || '')}</span>
                </div>
                <div class="entity-meta">
                  <div>Relation: <strong>${esc(f.relation || '—')}</strong></div>
                  <div>Gender: ${esc(f.gender || '—')} • Blood: ${esc(f.blood_group || '—')}</div>
                  <div>DOB: ${esc(f.dob || '—')}</div>
                  <div>Phone: ${esc(f.phone || '—')}</div>
                </div>
              </div>`
              )
              .join('')}
          </div>`
    }
  `;

  document.getElementById('btn-add-family').onclick = () => {
    openModal(
      'Add Family Member',
      `
      <form id="form-add-family">
        <div class="form-group">
          <label>Full Name *</label>
          <input id="fm-name" class="form-control" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Relation *</label>
            <input id="fm-relation" class="form-control" placeholder="e.g. Spouse, Son, Daughter" required />
          </div>
          <div class="form-group">
            <label>Gender</label>
            <select id="fm-gender" class="form-control"><option>Male</option><option>Female</option></select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>DOB (DDMMYYYY)</label>
            <input id="fm-dob" class="form-control" placeholder="15082005" />
          </div>
          <div class="form-group">
            <label>Blood Group</label>
            <input id="fm-blood" class="form-control" placeholder="O+" />
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Save Family Member</button>
      </form>`
    );
    document.getElementById('form-add-family').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api.upsertFamilyMember({
          head_member_id: store.user.head_member_id || store.user.id,
          name: document.getElementById('fm-name').value.trim(),
          relation: document.getElementById('fm-relation').value.trim(),
          gender: document.getElementById('fm-gender').value,
          dob: document.getElementById('fm-dob').value.trim(),
          blood_group: document.getElementById('fm-blood').value.trim(),
        });
        if (res.status === 'success') {
          showToast('Family member saved!', 'success');
          closeModal();
          await syncAllData();
          renderFamily(main);
        } else {
          showToast(res.message || 'Failed to save', 'error');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  };
}

function renderEvents(main) {
  let statusFilter = 'all';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const allEvents = store.data.events || [];
    const list = allEvents.filter((ev) => {
      const st = (ev.status || 'active').toLowerCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      return matchesQuery(ev, ['event_id', 'title', 'name', 'location', 'venue', 'description', 'status']);
    });

    const tabs = [
      { key: 'all', label: `All (${allEvents.length})` },
      { key: 'active', label: `Active (${allEvents.filter((e) => (e.status || 'active').toLowerCase() === 'active').length})` },
      { key: 'upcoming', label: `Upcoming (${allEvents.filter((e) => (e.status || '').toLowerCase() === 'upcoming').length})` },
      { key: 'completed', label: `Completed (${allEvents.filter((e) => (e.status || '').toLowerCase() === 'completed').length})` },
    ];

    main.innerHTML = `
      <div class="toolbar">
        <div class="member-filter-tabs" style="margin-bottom:0;">
          ${tabs
            .map(
              (t) =>
                `<button type="button" class="filter-tab ${statusFilter === t.key ? 'active' : ''}" data-evt-tab="${t.key}">${t.label}</button>`
            )
            .join('')}
        </div>
        ${
          isFullAdmin()
            ? '<button type="button" class="btn btn-primary btn-sm" id="btn-create-event">+ Create Event</button>'
            : ''
        }
      </div>

      ${
        list.length === 0
          ? '<div class="empty-state">No events found.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((ev) => {
                  const id = ev.event_id || ev.id || '';
                  const st = (ev.status || 'active').toLowerCase();
                  const isLocked = st === 'upcoming' || st === 'completed';
                  const attCount = ev.attendance_count ?? (ev.attendees || []).length ?? 0;
                  return `
                  <div class="entity-card">
                    <div class="entity-card-head">
                      <h4>${esc(ev.title || ev.name || 'Community Event')}</h4>
                      <span class="badge-pill ${st === 'active' ? 'badge-success' : st === 'completed' ? 'badge-warning' : ''}">
                        ${esc(st.toUpperCase())}
                      </span>
                    </div>
                    <div class="entity-meta">
                      <div>🗓️ ${esc(ev.date || ev.event_date || 'TBA')} ${ev.time || ev.event_time ? '• ' + esc(ev.time || ev.event_time) : ''}</div>
                      <div>📍 ${esc(ev.location || ev.venue || 'SLPS Bhavan, Vapi')}</div>
                      <div>👥 Attendance: <strong>${attCount}</strong></div>
                      ${ev.description ? `<p style="margin-top:8px;">${esc(ev.description)}</p>` : ''}
                    </div>
                    <div class="entity-actions">
                      <button type="button" class="member-act-btn" data-evt-act="attendees" data-evt-id="${esc(id)}">Attendees (${attCount})</button>
                      <button type="button" class="member-act-btn" data-evt-act="checkin" data-evt-id="${esc(id)}" ${isLocked ? 'title="Scanner locked for upcoming/completed events"' : ''}>
                        ${isLocked ? '🔒 Locked' : '✓ Check-In'}
                      </button>
                      ${
                        isFullAdmin()
                          ? `<button type="button" class="member-act-btn" data-evt-act="edit" data-evt-id="${esc(id)}">Edit</button>
                             <button type="button" class="member-act-btn danger" data-evt-act="delete" data-evt-id="${esc(id)}">Delete</button>`
                          : ''
                      }
                    </div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    main.querySelectorAll('[data-evt-tab]').forEach((btn) => {
      btn.onclick = () => {
        statusFilter = btn.dataset.evtTab;
        draw();
      };
    });

    const createBtn = document.getElementById('btn-create-event');
    if (createBtn) {
      createBtn.onclick = () => openEventFormModal(null, adminId, async () => {
        await syncAllData();
        draw();
      });
    }

    main.querySelectorAll('[data-evt-act]').forEach((btn) => {
      btn.onclick = async () => {
        const eid = btn.dataset.evtId;
        const act = btn.dataset.evtAct;
        const ev = allEvents.find((x) => (x.event_id || x.id) === eid);
        if (!ev) return;

        if (act === 'attendees') {
          const attendees = ev.attendees || [];
          const renderRows = (rows) =>
            rows.length === 0
              ? '<tr><td colspan="4" style="text-align:center;padding:18px;">No matching attendees found.</td></tr>'
              : rows
                  .map(
                    (a) => `
                  <tr>
                    <td>${esc(a.member_id)}</td>
                    <td>${esc(a.member_name || '—')}</td>
                    <td>${esc(a.check_in_time || '—')}</td>
                    <td>${esc(a.marked_by_name || '—')}</td>
                  </tr>`
                  )
                  .join('');

          openModal(
            `Attendees — ${ev.title || 'Event'} (${attendees.length})`,
            `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
              <input type="search" id="att-search-input" class="form-control" style="flex:1;" placeholder="Search by Member ID, name, time, or marked by..." />
              ${attendees.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-dl-att-csv" style="white-space:nowrap;">⬇ Export CSV</button>' : ''}
            </div>
            ${
              attendees.length === 0
                ? '<p class="entity-meta">No members checked in yet.</p>'
                : `<div class="table-wrap">
                    <table>
                      <thead><tr><th>Member ID</th><th>Name</th><th>Time</th><th>Marked By</th></tr></thead>
                      <tbody id="att-table-body">
                        ${renderRows(attendees)}
                      </tbody>
                    </table>
                  </div>`
            }`
          );

          let filteredAttendees = attendees;
          const attSearch = document.getElementById('att-search-input');
          if (attSearch) {
            attSearch.oninput = (e) => {
              const q = e.target.value.trim().toLowerCase();
              filteredAttendees = !q
                ? attendees
                : attendees.filter((a) =>
                    [a.member_id, a.member_name, a.check_in_time, a.marked_by_name].some((v) =>
                      String(v || '').toLowerCase().includes(q)
                    )
                  );
              const tbody = document.getElementById('att-table-body');
              if (tbody) tbody.innerHTML = renderRows(filteredAttendees);
            };
          }

          const dlBtn = document.getElementById('btn-dl-att-csv');
          if (dlBtn) {
            dlBtn.onclick = () => {
              downloadCsv(`${eid}_attendance.csv`, filteredAttendees, [
                { key: 'member_id', label: 'Member ID' },
                { key: 'member_name', label: 'Name' },
                { key: 'check_in_time', label: 'Check-In Time' },
                { key: 'marked_by_name', label: 'Marked By' },
              ]);
            };
          }
        } else if (act === 'checkin') {
          const st = (ev.status || 'active').toLowerCase();
          if (st === 'upcoming' || st === 'completed') {
            showToast(`Check-in is locked because this event is ${st}.`, 'error');
            return;
          }
          openModal(
            `Mark Attendance — ${ev.title || 'Event'}`,
            `
            <form id="form-mark-att">
              <div class="form-group">
                <label>Member ID or QR Code *</label>
                <input id="att-member-id" class="form-control" placeholder="e.g. SLPS-2026-1001" required />
              </div>
              <button type="submit" class="btn btn-primary btn-block">Mark Present</button>
            </form>`
          );
          document.getElementById('form-mark-att').onsubmit = async (e) => {
            e.preventDefault();
            const res = await api.markAttendance({
              event_id: eid,
              member_id: document.getElementById('att-member-id').value.trim(),
              scanned_by_name: formatName(store.user),
              member_role: store.user?.role || 'admin',
            });
            if (res.status === 'success') {
              showToast('Attendance marked!', 'success');
              closeModal();
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Check-in failed', 'error');
            }
          };
        } else if (act === 'edit') {
          openEventFormModal(ev, adminId, async () => {
            await syncAllData();
            draw();
          });
        } else if (act === 'delete') {
          confirmDeleteModal(
            'Delete Event',
            `Are you sure you want to delete event "${ev.title || eid}"?`,
            async () => {
              const res = await api.deleteEvent(eid, adminId);
              if (res.status === 'success') {
                showToast('Event deleted.', 'info');
                await syncAllData();
                draw();
              } else {
                showToast(res.message || 'Delete failed', 'error');
              }
            }
          );
        }
      };
    });
  };
  draw();
}

function openEventFormModal(existing, adminId, onSaved) {
  const isEdit = Boolean(existing);
  const eid = existing?.event_id || existing?.id || '';
  const st = (existing?.status || 'active').toLowerCase();

  openModal(
    isEdit ? `Edit Event — ${existing.title}` : 'Create New Event',
    `
    <form id="form-event-upsert">
      <div class="form-group">
        <label>Event Title *</label>
        <input id="ev-title" class="form-control" value="${esc(existing?.title || '')}" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Date *</label>
          <input id="ev-date" class="form-control" type="date" value="${esc(existing?.date || '')}" required />
        </div>
        <div class="form-group">
          <label>Time</label>
          <input id="ev-time" class="form-control" placeholder="e.g. 10:00 AM" value="${esc(existing?.time || '')}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Location *</label>
          <input id="ev-loc" class="form-control" value="${esc(existing?.location || 'SLPS Bhavan, Vapi')}" required />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select id="ev-status" class="form-control">
            <option value="active" ${st === 'active' ? 'selected' : ''}>Active (Check-in Open)</option>
            <option value="upcoming" ${st === 'upcoming' ? 'selected' : ''}>Upcoming (Locked)</option>
            <option value="completed" ${st === 'completed' ? 'selected' : ''}>Completed (Locked)</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea id="ev-desc" class="form-control" rows="3">${esc(existing?.description || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary btn-block" id="btn-ev-save">
        ${isEdit ? 'Update Event' : 'Create Event'}
      </button>
    </form>`
  );

  document.getElementById('form-event-upsert').onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('btn-ev-save');
    saveBtn.disabled = true;
    const payload = {
      title: document.getElementById('ev-title').value.trim(),
      date: document.getElementById('ev-date').value.trim(),
      time: document.getElementById('ev-time').value.trim(),
      location: document.getElementById('ev-loc').value.trim(),
      status: document.getElementById('ev-status').value,
      description: document.getElementById('ev-desc').value.trim(),
      admin_id: adminId,
      created_by: adminId,
    };
    try {
      const res = isEdit
        ? await api.updateEvent({ ...payload, event_id: eid })
        : await api.createEvent(payload);
      if (res.status === 'success') {
        showToast(isEdit ? 'Event updated!' : 'Event created!', 'success');
        closeModal();
        await onSaved();
      } else {
        showToast(res.message || 'Failed to save event', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  };
}

function renderNotices(main) {
  let statusTab = 'all';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const allNotices = store.data.notices || [];
    const list = allNotices.filter((n) => {
      const st = (n.status || 'published').toLowerCase();
      if (statusTab === 'pinned' && !n.pinned) return false;
      if (statusTab === 'draft' && st !== 'draft') return false;
      if (statusTab === 'published' && st === 'draft') return false;
      return matchesQuery(n, ['title', 'description', 'content', 'priority', 'target_role']);
    });

    list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

    main.innerHTML = `
      <div class="toolbar">
        <div class="member-filter-tabs" style="margin-bottom:0;">
          <button type="button" class="filter-tab ${statusTab === 'all' ? 'active' : ''}" data-nt-tab="all">All (${allNotices.length})</button>
          <button type="button" class="filter-tab ${statusTab === 'pinned' ? 'active' : ''}" data-nt-tab="pinned">📌 Pinned (${allNotices.filter((n) => n.pinned).length})</button>
          <button type="button" class="filter-tab ${statusTab === 'published' ? 'active' : ''}" data-nt-tab="published">Published</button>
          ${isFullAdmin() ? `<button type="button" class="filter-tab ${statusTab === 'draft' ? 'active' : ''}" data-nt-tab="draft">Drafts (${allNotices.filter((n) => (n.status || '').toLowerCase() === 'draft').length})</button>` : ''}
        </div>
        ${isFullAdmin() ? '<button type="button" class="btn btn-primary btn-sm" id="btn-create-notice">+ Publish Notice</button>' : ''}
      </div>

      ${
        list.length === 0
          ? '<div class="empty-state">No notices available.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((n) => {
                  const nid = n.notice_id || n.id || '';
                  const desc = n.description || n.content || '';
                  const priority = (n.priority || 'normal').toLowerCase();
                  const prioClass =
                    priority === 'urgent'
                      ? 'badge-danger'
                      : priority === 'important'
                      ? 'badge-warning'
                      : '';
                  const st = (n.status || 'published').toLowerCase();
                  return `
                  <div class="notice-card" data-notice-id="${esc(nid)}">
                    <div class="entity-card-head">
                      <h4>${n.pinned ? '📌 ' : ''}${esc(n.title || 'Notice')}</h4>
                      <span class="badge-pill ${prioClass}">${esc(priority.toUpperCase())}</span>
                    </div>
                    ${
                      n.image_url
                        ? (() => {
                            const ratios = JSON.parse(localStorage.getItem('slps_notice_ratios') || '{}');
                            const zooms = JSON.parse(localStorage.getItem('slps_notice_zooms') || '{}');
                            const ar = n.image_ratio || ratios[nid] || ratios[n.title] || '16 / 9';
                            const z = n.image_zoom || zooms[nid] || zooms[n.title] || 1;
                            const arStyle = ar === 'auto' ? 'width:100%;max-height:220px;object-fit:contain;' : `width:100%;aspect-ratio:${esc(ar)};object-fit:cover;`;
                            return `<div style="overflow:hidden;border-radius:8px;"><img src="${esc(n.image_url)}" alt="${esc(n.title)}" style="${arStyle}transform:scale(${esc(z)});display:block;" /></div>`;
                          })()
                        : ''
                    }
                    <div class="entity-meta">
                      <p>${esc(desc.slice(0, 150))}${desc.length > 150 ? '...' : ''}</p>
                      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:10px;font-size:12px;">
                        <span>Audience: <strong>${esc(n.target_role || 'all')}</strong></span>
                        ${st === 'draft' ? '<span class="badge-warning">DRAFT</span>' : ''}
                        ${n.attachment ? '<span>📎 PDF Attached</span>' : ''}
                        ${n.link_url ? '<span>🔗 Link</span>' : ''}
                      </div>
                      <div style="margin-top:6px;font-size:12px;">Posted: ${esc(n.created_at || '')}</div>
                    </div>
                    ${
                      isFullAdmin()
                        ? `<div class="entity-actions" onclick="event.stopPropagation()">
                            <button type="button" class="member-act-btn" data-nt-edit="${esc(nid)}">Edit</button>
                            <button type="button" class="member-act-btn danger" data-nt-del="${esc(nid)}">Delete</button>
                          </div>`
                        : ''
                    }
                  </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    main.querySelectorAll('[data-nt-tab]').forEach((b) => {
      b.onclick = () => {
        statusTab = b.dataset.ntTab;
        draw();
      };
    });

    document.getElementById('btn-create-notice')?.addEventListener('click', () => {
      openNoticeFormModal(null, adminId, async () => {
        await syncAllData();
        draw();
      });
    });

    main.querySelectorAll('.notice-card[data-notice-id]').forEach((card) => {
      card.onclick = () => {
        const n = allNotices.find((x) => (x.notice_id || x.id) === card.dataset.noticeId);
        if (!n) return;
        const desc = n.description || n.content || '';
        openModal(
          `${n.pinned ? '📌 ' : ''}${n.title || 'Notice'}`,
          `
          <div style="display:grid;gap:12px;">
            <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12.5px;color:var(--muted);">
              <span>Priority: <strong>${esc((n.priority || 'normal').toUpperCase())}</strong></span>
              <span>Target: <strong>${esc(n.target_role || 'all')}</strong></span>
              <span>Date: <strong>${esc(n.created_at || '')}</strong></span>
            </div>
            ${
              n.image_url
                ? (() => {
                    const ratios = JSON.parse(localStorage.getItem('slps_notice_ratios') || '{}');
                    const zooms = JSON.parse(localStorage.getItem('slps_notice_zooms') || '{}');
                    const nidKey = n.notice_id || n.id;
                    const ar = n.image_ratio || ratios[nidKey] || ratios[n.title] || '16 / 9';
                    const z = n.image_zoom || zooms[nidKey] || zooms[n.title] || 1;
                    const arStyle = ar === 'auto' ? 'width:100%;max-height:360px;object-fit:contain;' : `width:100%;aspect-ratio:${esc(ar)};max-height:360px;object-fit:cover;`;
                    return `<div style="overflow:hidden;border-radius:10px;"><img src="${esc(n.image_url)}" alt="${esc(n.title)}" style="${arStyle}transform:scale(${esc(z)});display:block;" /></div>`;
                  })()
                : ''
            }
            <p style="font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(desc)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:8px;">
              ${
                n.attachment
                  ? `<a href="${esc(n.attachment)}" target="_blank" rel="noopener noreferrer" download="${esc(n.attachment_name || 'notice.pdf')}" class="btn btn-secondary btn-sm" style="text-decoration:none;">📎 ${esc(n.attachment_name || 'View / Download PDF')}</a>`
                  : ''
              }
              ${
                n.link_url
                  ? `<a href="${esc(n.link_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="text-decoration:none;">🔗 Open Link</a>`
                  : ''
              }
            </div>
          </div>`
        );
      };
    });

    main.querySelectorAll('[data-nt-edit]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const n = allNotices.find((x) => (x.notice_id || x.id) === btn.dataset.ntEdit);
        if (n) {
          openNoticeFormModal(n, adminId, async () => {
            await syncAllData();
            draw();
          });
        }
      };
    });

    main.querySelectorAll('[data-nt-del]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const nid = btn.dataset.ntDel;
        confirmDeleteModal(
          'Delete Notice',
          'Are you sure you want to delete this notice?',
          async () => {
            const res = await api.deleteNotice(nid, adminId);
            if (res.status === 'success') {
              showToast('Notice deleted.', 'info');
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };
  draw();
}

function renderNotifier(main) {
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  if (!isChief) {
    main.innerHTML = `
      <div class="panel" style="padding:24px;text-align:center;">
        <p style="color:var(--muted);font-weight:600;">Access Restricted: Only Chief Admin can access Notifier.</p>
      </div>
    `;
    return;
  }

  const actorId = store.user?.id || 'SLPS-ADMIN-01';
  const audienceLabels = {
    all: 'All Members',
    member: 'Members Only',
    committee: 'Committee Members',
    admin_only: 'Admins Only',
  };

  let templates = [];
  let loading = true;
  let editingId = null;
  let draftTitle = '';
  let draftBody = '';
  let draftRole = 'all';

  const loadTemplates = async () => {
    loading = true;
    draw();
    try {
      const res = await api.getCustomNotifications(actorId);
      if (res.status === 'success' && Array.isArray(res.data)) {
        templates = res.data;
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to load custom notifications', 'error');
    } finally {
      loading = false;
      draw();
    }
  };

  const draw = () => {
    main.innerHTML = `
      <div class="panel" style="padding:20px;margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">${editingId ? 'Edit Saved Notification' : 'New Custom Notification'}</h3>
            <p style="margin:4px 0 0;color:var(--muted);font-size:12.5px;">Save a message to send immediately and repeat anytime.</p>
          </div>
          ${editingId ? '<button type="button" id="btn-notifier-new" class="btn btn-secondary btn-sm">+ New Message</button>' : ''}
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-title">Notification Title *</label>
          <input type="text" id="notifier-title" class="form-control" placeholder="e.g. Membership ID Support" value="${esc(draftTitle)}" />
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-body">Notification Message *</label>
          <textarea id="notifier-body" class="form-control" rows="3" placeholder="e.g. Su tame haji membership ID ma problem ave che? Hamna admin ne contact karo.">${esc(draftBody)}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:14px;max-width:260px;">
          <label for="notifier-role">Send To</label>
          <select id="notifier-role" class="form-control">
            ${Object.entries(audienceLabels).map(([val, label]) => `<option value="${val}" ${draftRole === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-notifier-save-send" class="btn btn-primary btn-sm">Save &amp; Send Now</button>
          <button type="button" id="btn-notifier-save-only" class="btn btn-secondary btn-sm">Save Only</button>
        </div>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Saved Messages (${templates.length})</h3>
          <button type="button" id="btn-notifier-refresh" class="btn btn-secondary btn-sm">↻ Refresh</button>
        </div>

        ${loading
          ? '<p style="color:var(--muted);padding:16px 0;">Loading saved notifications...</p>'
          : templates.length === 0
            ? '<p style="color:var(--muted);padding:16px 0;">No saved custom notifications yet. Create one above and click "Save & Send Now".</p>'
            : templates.map((item) => {
                const roleLabel = audienceLabels[item.target_role] || 'All Members';
                const sentCount = Number(item.sent_count || 0);
                const lastDate = item.last_sent_at ? String(item.last_sent_at).split('T')[0] : '';
                return `
                  <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                      <div style="flex:1;">
                        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${esc(item.title || '')}</div>
                        <div style="font-size:13px;color:var(--muted);white-space:pre-wrap;line-height:1.4;">${esc(item.body || '')}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-repeat-notif="${esc(item.id)}">Repeat / Send</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-notif="${esc(item.id)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-del-notif="${esc(item.id)}" style="color:var(--danger,#dc2626);">Delete</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:10px;font-size:11.5px;color:var(--muted);">
                      <span>Audience: <strong>${esc(roleLabel)}</strong></span>
                      <span>•</span>
                      <span>Sent <strong>${sentCount}×</strong>${lastDate ? ` (Last: ${esc(lastDate)})` : ''}</span>
                    </div>
                  </div>
                `;
              }).join('')}
      </div>
    `;

    const titleEl = document.getElementById('notifier-title');
    const bodyEl = document.getElementById('notifier-body');
    const roleEl = document.getElementById('notifier-role');

    titleEl?.addEventListener('input', (e) => { draftTitle = e.target.value; });
    bodyEl?.addEventListener('input', (e) => { draftBody = e.target.value; });
    roleEl?.addEventListener('change', (e) => { draftRole = e.target.value; });

    document.getElementById('btn-notifier-new')?.addEventListener('click', () => {
      editingId = null;
      draftTitle = '';
      draftBody = '';
      draftRole = 'all';
      draw();
    });

    document.getElementById('btn-notifier-refresh')?.addEventListener('click', loadTemplates);

    const handleSave = async (sendNow) => {
      const title = (titleEl?.value || '').trim();
      const body = (bodyEl?.value || '').trim();
      const targetRole = roleEl?.value || 'all';
      if (!title || !body) {
        showToast('Please enter both Notification Title and Message.', 'error');
        return;
      }
      const btnId = sendNow ? 'btn-notifier-save-send' : 'btn-notifier-save-only';
      const btn = document.getElementById(btnId);
      if (btn) btn.disabled = true;
      try {
        const res = await api.saveCustomNotification({
          actor_id: actorId,
          id: editingId || '',
          title,
          body,
          target_role: targetRole,
          send_now: sendNow,
        });
        if (res.status === 'success') {
          showToast(res.message || (sendNow ? 'Notification saved and sent!' : 'Template saved.'), 'success');
          editingId = null;
          draftTitle = '';
          draftBody = '';
          draftRole = 'all';
          await loadTemplates();
        } else {
          showToast(res.message || 'Failed to save notification.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'Failed to save notification.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btn-notifier-save-send')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-notifier-save-only')?.addEventListener('click', () => handleSave(false));

    main.querySelectorAll('[data-repeat-notif]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.repeatNotif;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await api.sendCustomNotification({ actor_id: actorId, id });
          if (res.status === 'success') {
            showToast(res.message || 'Notification sent!', 'success');
            await loadTemplates();
          } else {
            showToast(res.message || 'Send failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Send failed', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Repeat / Send';
        }
      };
    });

    main.querySelectorAll('[data-edit-notif]').forEach((btn) => {
      btn.onclick = () => {
        const item = templates.find((x) => x.id === btn.dataset.editNotif);
        if (!item) return;
        editingId = item.id;
        draftTitle = item.title || '';
        draftBody = item.body || '';
        draftRole = item.target_role || 'all';
        draw();
      };
    });

    main.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delNotif;
        confirmDeleteModal(
          'Delete Notification Template',
          'Are you sure you want to delete this saved notification?',
          async () => {
            const res = await api.deleteCustomNotification({ actor_id: actorId, id });
            if (res.status === 'success') {
              if (editingId === id) {
                editingId = null;
                draftTitle = '';
                draftBody = '';
                draftRole = 'all';
              }
              showToast('Notification template deleted.', 'info');
              await loadTemplates();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };

  loadTemplates();
}

function openNoticeFormModal(existing, adminId, onSaved) {
  const isEdit = Boolean(existing);
  const nid = existing?.notice_id || existing?.id || '';
  const curPrio = (existing?.priority || 'normal').toLowerCase();
  const curTarget = (existing?.target_role || 'all').toLowerCase();
  const isDraft = (existing?.status || '').toLowerCase() === 'draft';

  openModal(
    isEdit ? `Edit Notice — ${existing.title}` : 'Publish New Notice',
    `
    <form id="form-notice-upsert">
      <div class="form-group">
        <label>Title *</label>
        <input id="nt-title" class="form-control" value="${esc(existing?.title || '')}" required />
      </div>
      <div class="form-group">
        <label>Description *</label>
        <textarea id="nt-desc" class="form-control" rows="4" required>${esc(existing?.description || existing?.content || '')}</textarea>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Image URL</label>
          <input id="nt-img-url" class="form-control" type="url" placeholder="https://..." value="${esc(existing?.image_url || '')}" />
        </div>
        <div class="form-group">
          <label>Or Upload Image</label>
          <input id="nt-img-file" class="form-control" type="file" accept="image/*" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Image Size / Frame</label>
          <select id="nt-img-ratio" class="form-control">
            ${(() => {
              const ratios = JSON.parse(localStorage.getItem('slps_notice_ratios') || '{}');
              const curRatio = existing?.image_ratio || ratios[nid] || ratios[existing?.title] || '16 / 9';
              return [
                { val: '16 / 9', label: '16:9 (Widescreen)' },
                { val: '4 / 3', label: '4:3 (Standard)' },
                { val: '1 / 1', label: '1:1 (Square)' },
                { val: '3 / 2', label: '3:2 (Landscape)' },
                { val: '4 / 5', label: '4:5 (Portrait)' },
                { val: 'auto', label: 'Auto (Original Size)' },
              ]
                .map((o) => `<option value="${o.val}" ${curRatio === o.val ? 'selected' : ''}>${o.label}</option>`)
                .join('');
            })()}
          </select>
        </div>
        <div class="form-group">
          ${(() => {
            const zooms = JSON.parse(localStorage.getItem('slps_notice_zooms') || '{}');
            const curZoom = Number(existing?.image_zoom || zooms[nid] || zooms[existing?.title] || 1);
            return `
              <label>Zoom (<span id="nt-zoom-label">${curZoom.toFixed(1)}x</span>)</label>
              <input id="nt-img-zoom" class="form-control" type="range" min="0.5" max="2.5" step="0.1" value="${curZoom}" style="padding:6px 0;" />
            `;
          })()}
        </div>
      </div>

      <div id="nt-preview-box" class="preview-frame-box" style="aspect-ratio:16 / 9;">
        <span class="entity-meta" id="nt-preview-placeholder">Image preview will appear here</span>
        <img id="nt-preview-img" class="hidden" alt="Notice image preview" />
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Attach PDF URL</label>
          <input id="nt-pdf-url" class="form-control" type="url" placeholder="https://.../file.pdf" value="${esc(existing?.attachment || '')}" />
        </div>
        <div class="form-group">
          <label>Or Upload PDF File</label>
          <input id="nt-pdf-file" class="form-control" type="file" accept="application/pdf" />
        </div>
      </div>

      <div class="form-group">
        <label>Link (WhatsApp, YouTube, or Other Link)</label>
        <input id="nt-link" class="form-control" type="url" placeholder="https://wa.me/... or https://youtube.com/..." value="${esc(existing?.link_url || '')}" />
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Priority Level</label>
          <select id="nt-priority" class="form-control">
            <option value="normal" ${curPrio === 'normal' ? 'selected' : ''}>Normal</option>
            <option value="urgent" ${curPrio === 'urgent' ? 'selected' : ''}>Urgent</option>
            <option value="important" ${curPrio === 'important' ? 'selected' : ''}>Important</option>
          </select>
        </div>
        <div class="form-group">
          <label>Target Audience</label>
          <select id="nt-target" class="form-control">
            <option value="all" ${curTarget === 'all' ? 'selected' : ''}>All Users</option>
            <option value="committee" ${curTarget === 'committee' ? 'selected' : ''}>Committee Members</option>
            <option value="trustee" ${curTarget === 'trustee' ? 'selected' : ''}>Trustees</option>
            <option value="member" ${curTarget === 'member' ? 'selected' : ''}>Members Only</option>
          </select>
        </div>
      </div>

      <div class="toggle-row">
        <span>📌 Pin to Top</span>
        <label class="switch">
          <input type="checkbox" id="nt-pinned" ${existing?.pinned ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </label>
      </div>

      <div class="toggle-row">
        <span>🔔 Community Notice Alert</span>
        <label class="switch">
          <input type="checkbox" id="nt-alert" checked />
          <span class="switch-slider"></span>
        </label>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:16px;margin:12px 0 16px;font-size:13.5px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="nt-draft" ${isDraft ? 'checked' : ''} /> Save as Draft
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="nt-fb" /> Also post on Facebook
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="nt-ig" /> Also post on Instagram
        </label>
      </div>

      <button type="submit" class="btn btn-primary btn-block" id="btn-nt-save">
        ${isEdit ? 'Update Notice' : 'Publish Notice'}
      </button>
    </form>`
  );

  let imgDataUrl = '';
  let pdfDataUrl = '';
  let pdfFileName = existing?.attachment_name || '';

  const updateNoticeImgPreview = () => {
    const box = document.getElementById('nt-preview-box');
    const img = document.getElementById('nt-preview-img');
    const ph = document.getElementById('nt-preview-placeholder');
    const ratio = document.getElementById('nt-img-ratio').value;
    const zoom = Number(document.getElementById('nt-img-zoom').value || 1);
    const src = imgDataUrl || document.getElementById('nt-img-url').value.trim();

    if (box) box.style.aspectRatio = ratio === 'auto' ? 'auto' : ratio;
    if (src && img && ph) {
      img.src = src;
      img.classList.remove('hidden');
      img.style.transform = `scale(${zoom})`;
      ph.classList.add('hidden');
    } else if (img && ph) {
      img.classList.add('hidden');
      ph.classList.remove('hidden');
    }
  };
  updateNoticeImgPreview();

  document.getElementById('nt-img-url')?.addEventListener('input', () => {
    imgDataUrl = '';
    updateNoticeImgPreview();
  });
  document.getElementById('nt-img-ratio')?.addEventListener('change', updateNoticeImgPreview);
  document.getElementById('nt-img-zoom')?.addEventListener('input', (e) => {
    const z = Number(e.target.value || 1);
    document.getElementById('nt-zoom-label').textContent = `${z.toFixed(1)}x`;
    updateNoticeImgPreview();
  });

  document.getElementById('nt-img-file')?.addEventListener('change', (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      imgDataUrl = String(r.result || '');
      updateNoticeImgPreview();
    };
    r.readAsDataURL(file);
  });

  document.getElementById('nt-pdf-file')?.addEventListener('change', (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    pdfFileName = file.name;
    const r = new FileReader();
    r.onload = () => (pdfDataUrl = String(r.result || ''));
    r.readAsDataURL(file);
  });

  document.getElementById('form-notice-upsert').onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('btn-nt-save');
    saveBtn.disabled = true;

    const imgRatio = document.getElementById('nt-img-ratio').value;
    const imgZoom = Number(document.getElementById('nt-img-zoom').value || 1);
    const payload = {
      title: document.getElementById('nt-title').value.trim(),
      description: document.getElementById('nt-desc').value.trim(),
      image_url: imgDataUrl || document.getElementById('nt-img-url').value.trim(),
      image_ratio: imgRatio,
      image_zoom: imgZoom,
      attachment: pdfDataUrl || document.getElementById('nt-pdf-url').value.trim(),
      attachment_name: pdfFileName || (document.getElementById('nt-pdf-url').value.trim() ? 'attachment.pdf' : ''),
      link_url: document.getElementById('nt-link').value.trim(),
      priority: document.getElementById('nt-priority').value,
      pinned: document.getElementById('nt-pinned').checked,
      community_alert: document.getElementById('nt-alert').checked,
      target_role: document.getElementById('nt-target').value,
      status: document.getElementById('nt-draft').checked ? 'draft' : 'published',
      post_to_facebook: document.getElementById('nt-fb').checked,
      post_to_instagram: document.getElementById('nt-ig').checked,
      published_by: adminId,
      admin_id: adminId,
    };

    try {
      const res = isEdit
        ? await api.updateNotice({ ...payload, notice_id: nid })
        : await api.publishNotice(payload);
      if (res.status === 'success') {
        const ratios = JSON.parse(localStorage.getItem('slps_notice_ratios') || '{}');
        const zooms = JSON.parse(localStorage.getItem('slps_notice_zooms') || '{}');
        if (nid) { ratios[nid] = imgRatio; zooms[nid] = imgZoom; }
        if (res.notice_id) { ratios[res.notice_id] = imgRatio; zooms[res.notice_id] = imgZoom; }
        if (payload.title) { ratios[payload.title] = imgRatio; zooms[payload.title] = imgZoom; }
        localStorage.setItem('slps_notice_ratios', JSON.stringify(ratios));
        localStorage.setItem('slps_notice_zooms', JSON.stringify(zooms));
        showToast(isEdit ? 'Notice updated!' : 'Notice saved!', 'success');
        closeModal();
        await onSaved();
      } else {
        showToast(res.message || 'Failed to save notice', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  };
}

function renderTrustees(main) {
  const adminId = store.user?.id || 'SLPS-ADMIN-01';
  const draw = () => {
    const trusteeByMemberId = {};
    (store.data.trustees || []).forEach((t) => {
      const mid = String(t.member_id || '').trim().toLowerCase();
      if (mid) trusteeByMemberId[mid] = t;
    });

    const list = (store.data.members || [])
      .filter((m) => (m.role || '').toLowerCase() === 'trustee')
      .map((m) => {
        const matched = trusteeByMemberId[String(m.id || '').trim().toLowerCase()];
        return {
          member: m,
          trusteeId: matched?.id || `TR-${m.id}`,
          memberId: m.id,
          name: formatName(m),
          designation: (matched?.designation || '').trim() || 'Trustee',
          photo: m.avatar || m.photo_url || m.profile_photo || '',
        };
      })
      .filter((t) => matchesQuery(t, ['name', 'designation', 'memberId']))
      .sort((a, b) => a.name.localeCompare(b.name));

    main.innerHTML = `
      <div class="toolbar">
        <span class="badge-pill">${list.length} Trustees</span>
        <span class="entity-meta">Assign the "Trustee" role in Members to add someone here automatically.</span>
      </div>
      ${
        list.length === 0
          ? '<div class="empty-state">No trustees yet. Assign the Trustee role to a member in the Members page.</div>'
          : `<div class="member-grid">
              ${list
                .map((t) => {
                  const isDefaultTrustee = t.designation.toLowerCase() === 'trustee';
                  return `
                <div class="member-card role-glow-trustee trustee-card" data-tr-mid="${esc(t.memberId)}" style="cursor:pointer;">
                  <div class="member-card-top">
                    ${
                      t.photo
                        ? `<img src="${esc(t.photo)}" alt="${esc(t.name)}" class="member-avatar" style="width:56px;height:56px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
                        : `<div class="member-avatar-fallback" style="width:56px;height:56px;border-radius:50%;flex-shrink:0;">${esc(getInitials(t.name))}</div>`
                    }
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                        <h4 style="font-size:15px;font-weight:700;margin:0;">${esc(t.name)}</h4>
                        ${
                          isFullAdmin()
                            ? `<button type="button" class="member-act-btn" data-tr-edit="${esc(t.memberId)}" onclick="event.stopPropagation()">Edit</button>`
                            : ''
                        }
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;">
                        ${
                          isDefaultTrustee
                            ? ''
                            : `<span class="entity-meta" style="color:var(--primary);font-weight:700;">${esc(t.designation)}</span>`
                        }
                        <span class="role-badge trustee">TRUSTEE</span>
                      </div>
                    </div>
                  </div>
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    main.querySelectorAll('.trustee-photo-img').forEach((img) => {
      const checkCorners = () => {
        try {
          if (!img.naturalWidth || !img.naturalHeight) return;
          const c = document.createElement('canvas');
          c.width = 16;
          c.height = 16;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 16, 16);
          const d = ctx.getImageData(0, 0, 16, 16).data;
          const cornersTransparent =
            d[3] < 20 &&
            d[(15) * 4 + 3] < 20 &&
            d[(15 * 16) * 4 + 3] < 20 &&
            d[(15 * 16 + 15) * 4 + 3] < 20;
          if (cornersTransparent) {
            img.style.transform = 'scale(1.42)';
            img.style.transformOrigin = 'center center';
          }
        } catch {
          // Ignore cross-origin canvas tainting
        }
      };
      if (img.complete) checkCorners();
      else img.addEventListener('load', checkCorners, { once: true });
    });

    main.querySelectorAll('[data-tr-mid]').forEach((card) => {
      card.onclick = () => {
        const t = list.find((x) => x.memberId === card.dataset.trMid);
        if (!t) return;
        openModal(
          t.name,
          `
          <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;">
            ${
              t.photo
                ? `<img src="${esc(t.photo)}" alt="${esc(t.name)}" class="trustee-modal-img" style="width:220px;height:220px;border-radius:50%;object-fit:cover;border:3px solid var(--surface);box-shadow:0 12px 30px rgba(0,0,0,0.22);" />`
                : `<div class="member-avatar-fallback" style="width:220px;height:220px;border-radius:50%;font-size:56px;">${esc(getInitials(t.name))}</div>`
            }
            <div>
              <h3 style="font-size:18px;font-weight:800;">${esc(t.name)}</h3>
              <div class="entity-meta" style="color:var(--primary);font-weight:700;margin-top:4px;">${esc(t.designation)}</div>
            </div>
          </div>`
        );
      };
    });

    main.querySelectorAll('[data-tr-edit]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const t = list.find((x) => x.memberId === btn.dataset.trEdit);
        if (!t) return;
        openModal(
          `Edit Designation — ${t.name}`,
          `
          <form id="form-tr-desig">
            <div class="form-group">
              <label>Designation *</label>
              <input id="tr-desig-input" class="form-control" value="${esc(t.designation)}" placeholder="e.g. Trustee, President, Vice President, Secretary" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block" id="btn-tr-save">Save Designation</button>
          </form>`
        );
        document.getElementById('form-tr-desig').onsubmit = async (ev) => {
          ev.preventDefault();
          const saveBtn = document.getElementById('btn-tr-save');
          saveBtn.disabled = true;
          const nextDesig = document.getElementById('tr-desig-input').value.trim() || 'Trustee';
          const res = await api.upsertTrustee({
            id: t.trusteeId,
            member_id: t.memberId,
            name: t.name,
            designation: nextDesig,
            photo: t.photo,
            phone: t.member.phone || '',
            email: t.member.email || '',
            admin_id: adminId,
          });
          if (res.status === 'success') {
            showToast(`Updated designation to "${nextDesig}"`, 'success');
            closeModal();
            await syncAllData();
            draw();
          } else {
            showToast(res.message || 'Update failed', 'error');
            saveBtn.disabled = false;
          }
        };
      };
    });
  };
  draw();
}

function renderBusinesses(main) {
  const adminId = store.user?.id || 'SLPS-ADMIN-01';
  let catFilter = '';
  const bizCategories = [
    'Manufacturing & Industrial',
    'Textiles & Garments',
    'Chemicals & Pharma',
    'IT & Software Services',
    'Construction & Real Estate',
    'Retail & Wholesale Trading',
    'Healthcare & Medical',
    'Finance, Accounting & Legal',
    'Food, Hospitality & Catering',
    'Transport & Logistics',
  ];

  const draw = () => {
    const list = (store.data.businesses || []).filter((b) => {
      const okCat =
        !catFilter ||
        (catFilter === '__other__'
          ? !bizCategories.includes(b.category || '')
          : (b.category || '').toLowerCase() === catFilter.toLowerCase());
      const okQ = matchesQuery(b, ['id', 'name', 'business_name', 'holder_name', 'owner_name', 'category', 'city', 'district', 'phone', 'email']);
      return okCat && okQ;
    });
    main.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="filter-biz-cat" class="form-control">
            <option value="">All Categories</option>
            ${bizCategories.map((c) => `<option value="${esc(c)}" ${catFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            <option value="__other__" ${catFilter === '__other__' ? 'selected' : ''}>Other</option>
          </select>
          <span class="badge-pill">${list.length} Businesses</span>
        </div>
        ${store.user ? '<button class="btn btn-primary btn-sm" id="btn-add-biz">+ Add Business</button>' : ''}
      </div>
      ${
        list.length === 0
          ? '<div class="empty-state">No businesses found.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((b) => {
                  const title = b.name || b.business_name || 'Business';
                  const holder = b.holder_name || b.owner_name || '—';
                  return `
                <div class="notice-card" data-biz-id="${esc(b.id)}">
                  <div class="entity-card-head">
                    <h4>${esc(title)}</h4>
                    <span class="badge-pill">${esc(b.category || 'General')}</span>
                  </div>
                  <div class="entity-meta">
                    <div>👤 Holder: <strong>${esc(holder)}</strong></div>
                    <div>📞 ${esc(b.phone || '—')} ${b.email ? '• ' + esc(b.email) : ''}</div>
                    <div>📍 ${esc([b.address, b.city, b.district, b.pincode].filter(Boolean).join(', ') || 'Vapi')}</div>
                  </div>
                  ${
                    isFullAdmin() || (store.user && b.owner_member_id === store.user.id)
                      ? `<div class="entity-actions" onclick="event.stopPropagation()">
                          <button type="button" class="member-act-btn" data-biz-edit="${esc(b.id)}">Edit</button>
                          <button type="button" class="member-act-btn danger" data-biz-del="${esc(b.id)}">Delete</button>
                        </div>`
                      : ''
                  }
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    const openBizModal = (existing) => {
      const isEdit = Boolean(existing);
      const existingCat = existing?.category || '';
      const isCustomCat = existingCat !== '' && !bizCategories.includes(existingCat);
      openModal(
        isEdit ? `Edit Business — ${existing.name || existing.business_name}` : 'Add Business Listing',
        `
        <form id="form-biz-upsert">
          <div class="form-row">
            <div class="form-group"><label>Business Name *</label><input id="bz-name" class="form-control" value="${esc(existing?.name || existing?.business_name || '')}" required /></div>
            <div class="form-group"><label>Owner / Holder Name *</label><input id="bz-holder" class="form-control" value="${esc(existing?.holder_name || existing?.owner_name || formatName(store.user))}" required /></div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Category *</label>
              <select id="bz-cat-select" class="form-control" required>
                <option value="">Select Category</option>
                ${bizCategories.map((c) => `<option value="${esc(c)}" ${existingCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                <option value="Other" ${isCustomCat ? 'selected' : ''}>Other</option>
              </select>
            </div>
            <div class="form-group"><label>Phone *</label><input id="bz-phone" class="form-control" value="${esc(existing?.phone || store.user?.phone || '')}" required /></div>
          </div>
          <div class="form-group ${isCustomCat ? '' : 'hidden'}" id="bz-cat-other-wrap">
            <label>Specify Business Category / Field *</label>
            <input id="bz-cat-other" class="form-control" placeholder="Enter your business field..." value="${esc(isCustomCat ? existingCat : '')}" ${isCustomCat ? 'required' : ''} />
          </div>
          <div class="form-row">
            <div class="form-group"><label>Email</label><input id="bz-email" class="form-control" type="email" value="${esc(existing?.email || '')}" /></div>
            <div class="form-group"><label>City</label><input id="bz-city" class="form-control" value="${esc(existing?.city || 'Vapi')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>District</label><input id="bz-dist" class="form-control" value="${esc(existing?.district || 'Valsad')}" /></div>
            <div class="form-group"><label>Pincode</label><input id="bz-pin" class="form-control" value="${esc(existing?.pincode || '')}" /></div>
          </div>
          <div class="form-group"><label>Full Address</label><textarea id="bz-addr" class="form-control" rows="2">${esc(existing?.address || '')}</textarea></div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Update Business' : 'Publish Business'}</button>
        </form>`
      );

      const catSel = document.getElementById('bz-cat-select');
      const otherWrap = document.getElementById('bz-cat-other-wrap');
      const otherInput = document.getElementById('bz-cat-other');
      catSel.onchange = () => {
        const isOther = catSel.value === 'Other';
        otherWrap.classList.toggle('hidden', !isOther);
        otherInput.required = isOther;
      };

      document.getElementById('form-biz-upsert').onsubmit = async (e) => {
        e.preventDefault();
        const finalCategory =
          catSel.value === 'Other' ? otherInput.value.trim() : catSel.value;
        const res = await api.upsertBusiness({
          id: existing?.id || undefined,
          name: document.getElementById('bz-name').value.trim(),
          holder_name: document.getElementById('bz-holder').value.trim(),
          category: finalCategory,
          phone: document.getElementById('bz-phone').value.trim(),
          email: document.getElementById('bz-email').value.trim(),
          city: document.getElementById('bz-city').value.trim(),
          district: document.getElementById('bz-dist').value.trim(),
          pincode: document.getElementById('bz-pin').value.trim(),
          address: document.getElementById('bz-addr').value.trim(),
          owner_member_id: existing?.owner_member_id || store.user?.id || adminId,
          listed_by_family_id: existing?.listed_by_family_id || store.user?.id || adminId,
        });
        if (res.status === 'success') {
          showToast(isEdit ? 'Business updated!' : 'Business added!', 'success');
          closeModal();
          await syncAllData();
          draw();
        } else {
          showToast(res.message || 'Failed to save business', 'error');
        }
      };
    };

    document.getElementById('filter-biz-cat').onchange = (e) => {
      catFilter = e.target.value;
      draw();
    };

    document.getElementById('btn-add-biz')?.addEventListener('click', () => openBizModal(null));

    main.querySelectorAll('[data-biz-id]').forEach((card) => {
      card.onclick = () => {
        const b = list.find((x) => x.id === card.dataset.bizId);
        if (!b) return;
        openModal(
          b.name || b.business_name || 'Business Details',
          `
          <div style="display:grid;gap:10px;font-size:14px;">
            <div><strong>Business ID:</strong> ${esc(b.id)}</div>
            <div><strong>Category:</strong> ${esc(b.category || '—')}</div>
            <div><strong>Owner / Holder:</strong> ${esc(b.holder_name || b.owner_name || '—')}</div>
            <div><strong>Phone:</strong> ${esc(b.phone || '—')}</div>
            <div><strong>Email:</strong> ${esc(b.email || '—')}</div>
            <div><strong>Address:</strong> ${esc([b.address, b.city, b.district, b.pincode].filter(Boolean).join(', ') || '—')}</div>
          </div>`
        );
      };
    });

    main.querySelectorAll('[data-biz-edit]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const b = list.find((x) => x.id === btn.dataset.bizEdit);
        if (b) openBizModal(b);
      };
    });

    main.querySelectorAll('[data-biz-del]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const bid = btn.dataset.bizDel;
        confirmDeleteModal(
          'Delete Business',
          'Are you sure you want to delete this business listing?',
          async () => {
            const res = await api.deleteBusiness(bid, adminId);
            if (res.status === 'success') {
              showToast('Business deleted.', 'info');
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };
  draw();
}

function renderNotifier(main) {
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  if (!isChief) {
    main.innerHTML = `
      <div class="panel" style="padding:24px;text-align:center;">
        <p style="color:var(--muted);font-weight:600;">Access Restricted: Only Chief Admin can access Notifier.</p>
      </div>
    `;
    return;
  }

  const actorId = store.user?.id || 'SLPS-ADMIN-01';
  const audienceLabels = {
    all: 'All Members',
    member: 'Members Only',
    committee: 'Committee Members',
    admin_only: 'Admins Only',
  };

  let templates = [];
  let loading = true;
  let editingId = null;
  let draftTitle = '';
  let draftBody = '';
  let draftRole = 'all';

  const loadTemplates = async () => {
    loading = true;
    draw();
    try {
      const res = await api.getCustomNotifications(actorId);
      if (res.status === 'success' && Array.isArray(res.data)) {
        templates = res.data;
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to load custom notifications', 'error');
    } finally {
      loading = false;
      draw();
    }
  };

  const draw = () => {
    main.innerHTML = `
      <div class="panel" style="padding:20px;margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">${editingId ? 'Edit Saved Notification' : 'New Custom Notification'}</h3>
            <p style="margin:4px 0 0;color:var(--muted);font-size:12.5px;">Save a message to send immediately and repeat anytime.</p>
          </div>
          ${editingId ? '<button type="button" id="btn-notifier-new" class="btn btn-secondary btn-sm">+ New Message</button>' : ''}
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-title">Notification Title *</label>
          <input type="text" id="notifier-title" class="form-control" placeholder="e.g. Membership ID Support" value="${esc(draftTitle)}" />
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-body">Notification Message *</label>
          <textarea id="notifier-body" class="form-control" rows="3" placeholder="e.g. Su tame haji membership ID ma problem ave che? Hamna admin ne contact karo.">${esc(draftBody)}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:14px;max-width:260px;">
          <label for="notifier-role">Send To</label>
          <select id="notifier-role" class="form-control">
            ${Object.entries(audienceLabels).map(([val, label]) => `<option value="${val}" ${draftRole === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-notifier-save-send" class="btn btn-primary btn-sm">Save &amp; Send Now</button>
          <button type="button" id="btn-notifier-save-only" class="btn btn-secondary btn-sm">Save Only</button>
        </div>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Saved Messages (${templates.length})</h3>
          <button type="button" id="btn-notifier-refresh" class="btn btn-secondary btn-sm">↻ Refresh</button>
        </div>

        ${loading
          ? '<p style="color:var(--muted);padding:16px 0;">Loading saved notifications...</p>'
          : templates.length === 0
            ? '<p style="color:var(--muted);padding:16px 0;">No saved custom notifications yet. Create one above and click "Save & Send Now".</p>'
            : templates.map((item) => {
                const roleLabel = audienceLabels[item.target_role] || 'All Members';
                const sentCount = Number(item.sent_count || 0);
                const lastDate = item.last_sent_at ? String(item.last_sent_at).split('T')[0] : '';
                return `
                  <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                      <div style="flex:1;">
                        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${esc(item.title || '')}</div>
                        <div style="font-size:13px;color:var(--muted);white-space:pre-wrap;line-height:1.4;">${esc(item.body || '')}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-repeat-notif="${esc(item.id)}">Repeat / Send</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-notif="${esc(item.id)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-del-notif="${esc(item.id)}" style="color:var(--danger,#dc2626);">Delete</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:10px;font-size:11.5px;color:var(--muted);">
                      <span>Audience: <strong>${esc(roleLabel)}</strong></span>
                      <span>•</span>
                      <span>Sent <strong>${sentCount}×</strong>${lastDate ? ` (Last: ${esc(lastDate)})` : ''}</span>
                    </div>
                  </div>
                `;
              }).join('')}
      </div>
    `;

    const titleEl = document.getElementById('notifier-title');
    const bodyEl = document.getElementById('notifier-body');
    const roleEl = document.getElementById('notifier-role');

    titleEl?.addEventListener('input', (e) => { draftTitle = e.target.value; });
    bodyEl?.addEventListener('input', (e) => { draftBody = e.target.value; });
    roleEl?.addEventListener('change', (e) => { draftRole = e.target.value; });

    document.getElementById('btn-notifier-new')?.addEventListener('click', () => {
      editingId = null;
      draftTitle = '';
      draftBody = '';
      draftRole = 'all';
      draw();
    });

    document.getElementById('btn-notifier-refresh')?.addEventListener('click', loadTemplates);

    const handleSave = async (sendNow) => {
      const title = (titleEl?.value || '').trim();
      const body = (bodyEl?.value || '').trim();
      const targetRole = roleEl?.value || 'all';
      if (!title || !body) {
        showToast('Please enter both Notification Title and Message.', 'error');
        return;
      }
      const btnId = sendNow ? 'btn-notifier-save-send' : 'btn-notifier-save-only';
      const btn = document.getElementById(btnId);
      if (btn) btn.disabled = true;
      try {
        const res = await api.saveCustomNotification({
          actor_id: actorId,
          id: editingId || '',
          title,
          body,
          target_role: targetRole,
          send_now: sendNow,
        });
        if (res.status === 'success') {
          showToast(res.message || (sendNow ? 'Notification saved and sent!' : 'Template saved.'), 'success');
          editingId = null;
          draftTitle = '';
          draftBody = '';
          draftRole = 'all';
          await loadTemplates();
        } else {
          showToast(res.message || 'Failed to save notification.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'Failed to save notification.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btn-notifier-save-send')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-notifier-save-only')?.addEventListener('click', () => handleSave(false));

    main.querySelectorAll('[data-repeat-notif]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.repeatNotif;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await api.sendCustomNotification({ actor_id: actorId, id });
          if (res.status === 'success') {
            showToast(res.message || 'Notification sent!', 'success');
            await loadTemplates();
          } else {
            showToast(res.message || 'Send failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Send failed', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Repeat / Send';
        }
      };
    });

    main.querySelectorAll('[data-edit-notif]').forEach((btn) => {
      btn.onclick = () => {
        const item = templates.find((x) => x.id === btn.dataset.editNotif);
        if (!item) return;
        editingId = item.id;
        draftTitle = item.title || '';
        draftBody = item.body || '';
        draftRole = item.target_role || 'all';
        draw();
      };
    });

    main.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delNotif;
        confirmDeleteModal(
          'Delete Notification Template',
          'Are you sure you want to delete this saved notification?',
          async () => {
            const res = await api.deleteCustomNotification({ actor_id: actorId, id });
            if (res.status === 'success') {
              if (editingId === id) {
                editingId = null;
                draftTitle = '';
                draftBody = '';
                draftRole = 'all';
              }
              showToast('Notification template deleted.', 'info');
              await loadTemplates();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };

  loadTemplates();
}

function renderJobs(main) {
  const adminId = store.user?.id || 'SLPS-ADMIN-01';
  const draw = () => {
    const list = (store.data.jobs || []).filter((j) =>
      matchesQuery(j, ['id', 'name', 'position', 'title', 'company', 'location', 'occupation', 'qualification', 'phone'])
    );
    main.innerHTML = `
      <div class="toolbar">
        <span class="badge-pill">${list.length} Job Profiles / Openings</span>
        ${store.user ? '<button class="btn btn-primary btn-sm" id="btn-add-job">+ Add Job</button>' : ''}
      </div>
      ${
        list.length === 0
          ? '<div class="empty-state">No job listings found.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((j) => {
                  const title = j.position || j.title || j.occupation || 'Job Profile';
                  const skills = Array.isArray(j.skills) ? j.skills.join(', ') : String(j.skills || '');
                  return `
                <div class="notice-card" data-job-id="${esc(j.id)}">
                  <div class="entity-card-head">
                    <h4>${esc(title)}</h4>
                    <span class="badge-pill">${j.salary ? '₹' + esc(j.salary) : esc(j.job_type || 'Full Time')}</span>
                  </div>
                  <div class="entity-meta">
                    <div>👤 ${esc(j.name || '—')} • 🏢 ${esc(j.company || '—')}</div>
                    <div>📍 ${esc(j.location || 'Vapi')} • 🎓 ${esc(j.qualification || '—')}</div>
                    <div>📞 ${esc(j.phone || j.contact_phone || '—')} • Exp: ${esc(j.experience || '—')}</div>
                    ${skills && skills !== '[]' ? `<div style="margin-top:4px;">Skills: ${esc(skills)}</div>` : ''}
                  </div>
                  ${
                    isFullAdmin() || (store.user && j.owner_member_id === store.user.id)
                      ? `<div class="entity-actions" onclick="event.stopPropagation()">
                          <button type="button" class="member-act-btn" data-job-edit="${esc(j.id)}">Edit</button>
                          <button type="button" class="member-act-btn danger" data-job-del="${esc(j.id)}">Delete</button>
                        </div>`
                      : ''
                  }
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    const openJobModal = (existing) => {
      const isEdit = Boolean(existing);
      const existingSkills = Array.isArray(existing?.skills)
        ? existing.skills.join(', ')
        : String(existing?.skills || '').replace(/[\[\]"]/g, '');

      openModal(
        isEdit ? `Edit Job — ${existing.position || existing.name}` : 'Add Job Listing / Profile',
        `
        <form id="form-job-upsert">
          <div class="form-row">
            <div class="form-group"><label>Candidate / Contact Name *</label><input id="jb-name" class="form-control" value="${esc(existing?.name || formatName(store.user))}" required /></div>
            <div class="form-group"><label>Position / Role *</label><input id="jb-pos" class="form-control" value="${esc(existing?.position || existing?.title || '')}" required /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Company</label><input id="jb-company" class="form-control" value="${esc(existing?.company || '')}" /></div>
            <div class="form-group"><label>Occupation</label><input id="jb-occ" class="form-control" value="${esc(existing?.occupation || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Qualification</label><input id="jb-qual" class="form-control" value="${esc(existing?.qualification || '')}" /></div>
            <div class="form-group"><label>Experience</label><input id="jb-exp" class="form-control" placeholder="e.g. 3 Years" value="${esc(existing?.experience || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Phone *</label><input id="jb-phone" class="form-control" value="${esc(existing?.phone || store.user?.phone || '')}" required /></div>
            <div class="form-group"><label>Email</label><input id="jb-email" class="form-control" type="email" value="${esc(existing?.email || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Location</label><input id="jb-loc" class="form-control" value="${esc(existing?.location || 'Vapi')}" /></div>
            <div class="form-group"><label>Salary (₹)</label><input id="jb-salary" class="form-control" type="number" value="${esc(existing?.salary || 0)}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Job Type</label>
              <select id="jb-type" class="form-control">
                ${['Full Time', 'Part Time', 'Remote', 'Internship', 'Contract'].map((jt) => `<option value="${jt}" ${(existing?.job_type || 'Full Time') === jt ? 'selected' : ''}>${jt}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Availability</label>
              <select id="jb-avail" class="form-control">
                ${(() => {
                  const opts = [
                    'Open to Opportunities',
                    'Immediate Joiner',
                    '15 Days Notice',
                    '1 Month Notice',
                    'Part-Time / Freelance',
                    'Currently Employed',
                    'Not Available',
                  ];
                  const cur = existing?.availability || 'Open to Opportunities';
                  if (cur && !opts.includes(cur)) opts.unshift(cur);
                  return opts
                    .map((a) => `<option value="${esc(a)}" ${cur === a ? 'selected' : ''}>${esc(a)}</option>`)
                    .join('');
                })()}
              </select>
            </div>
          </div>
          <div class="form-group"><label>Skills (comma-separated)</label><input id="jb-skills" class="form-control" value="${esc(existingSkills)}" /></div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Update Job' : 'Save Job'}</button>
        </form>`
      );

      document.getElementById('form-job-upsert').onsubmit = async (e) => {
        e.preventDefault();
        const skillsArr = document
          .getElementById('jb-skills')
          .value.split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const res = await api.upsertJob({
          id: existing?.id || undefined,
          name: document.getElementById('jb-name').value.trim(),
          position: document.getElementById('jb-pos').value.trim(),
          company: document.getElementById('jb-company').value.trim(),
          occupation: document.getElementById('jb-occ').value.trim(),
          qualification: document.getElementById('jb-qual').value.trim(),
          experience: document.getElementById('jb-exp').value.trim(),
          phone: document.getElementById('jb-phone').value.trim(),
          email: document.getElementById('jb-email').value.trim(),
          location: document.getElementById('jb-loc').value.trim(),
          salary: Number(document.getElementById('jb-salary').value || 0),
          job_type: document.getElementById('jb-type').value,
          availability: document.getElementById('jb-avail').value.trim(),
          skills: skillsArr,
          owner_member_id: existing?.owner_member_id || store.user?.id || adminId,
          listed_by_family_id: existing?.listed_by_family_id || store.user?.id || adminId,
        });
        if (res.status === 'success') {
          showToast(isEdit ? 'Job updated!' : 'Job saved!', 'success');
          closeModal();
          await syncAllData();
          draw();
        } else {
          showToast(res.message || 'Failed to save job', 'error');
        }
      };
    };

    document.getElementById('btn-add-job')?.addEventListener('click', () => openJobModal(null));

    main.querySelectorAll('[data-job-id]').forEach((card) => {
      card.onclick = () => {
        const j = list.find((x) => x.id === card.dataset.jobId);
        if (!j) return;
        openModal(
          j.position || j.title || 'Job Details',
          `
          <div style="display:grid;gap:10px;font-size:14px;">
            <div><strong>Name:</strong> ${esc(j.name || '—')}</div>
            <div><strong>Position:</strong> ${esc(j.position || '—')}</div>
            <div><strong>Company:</strong> ${esc(j.company || '—')}</div>
            <div><strong>Qualification:</strong> ${esc(j.qualification || '—')}</div>
            <div><strong>Experience:</strong> ${esc(j.experience || '—')}</div>
            <div><strong>Job Type:</strong> ${esc(j.job_type || '—')} • <strong>Availability:</strong> ${esc(j.availability || '—')}</div>
            <div><strong>Salary:</strong> ₹${esc(j.salary || 0)}</div>
            <div><strong>Location:</strong> ${esc(j.location || '—')}</div>
            <div><strong>Phone:</strong> ${esc(j.phone || '—')} • <strong>Email:</strong> ${esc(j.email || '—')}</div>
          </div>`
        );
      };
    });

    main.querySelectorAll('[data-job-edit]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const j = list.find((x) => x.id === btn.dataset.jobEdit);
        if (j) openJobModal(j);
      };
    });

    main.querySelectorAll('[data-job-del]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const jid = btn.dataset.jobDel;
        confirmDeleteModal(
          'Delete Job Listing',
          'Are you sure you want to delete this job profile/listing?',
          async () => {
            const res = await api.deleteJob(jid, adminId);
            if (res.status === 'success') {
              showToast('Job deleted.', 'info');
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };
  draw();
}

function renderNotifier(main) {
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  if (!isChief) {
    main.innerHTML = `
      <div class="panel" style="padding:24px;text-align:center;">
        <p style="color:var(--muted);font-weight:600;">Access Restricted: Only Chief Admin can access Notifier.</p>
      </div>
    `;
    return;
  }

  const actorId = store.user?.id || 'SLPS-ADMIN-01';
  const audienceLabels = {
    all: 'All Members',
    member: 'Members Only',
    committee: 'Committee Members',
    admin_only: 'Admins Only',
  };

  let templates = [];
  let loading = true;
  let editingId = null;
  let draftTitle = '';
  let draftBody = '';
  let draftRole = 'all';

  const loadTemplates = async () => {
    loading = true;
    draw();
    try {
      const res = await api.getCustomNotifications(actorId);
      if (res.status === 'success' && Array.isArray(res.data)) {
        templates = res.data;
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to load custom notifications', 'error');
    } finally {
      loading = false;
      draw();
    }
  };

  const draw = () => {
    main.innerHTML = `
      <div class="panel" style="padding:20px;margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">${editingId ? 'Edit Saved Notification' : 'New Custom Notification'}</h3>
            <p style="margin:4px 0 0;color:var(--muted);font-size:12.5px;">Save a message to send immediately and repeat anytime.</p>
          </div>
          ${editingId ? '<button type="button" id="btn-notifier-new" class="btn btn-secondary btn-sm">+ New Message</button>' : ''}
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-title">Notification Title *</label>
          <input type="text" id="notifier-title" class="form-control" placeholder="e.g. Membership ID Support" value="${esc(draftTitle)}" />
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-body">Notification Message *</label>
          <textarea id="notifier-body" class="form-control" rows="3" placeholder="e.g. Su tame haji membership ID ma problem ave che? Hamna admin ne contact karo.">${esc(draftBody)}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:14px;max-width:260px;">
          <label for="notifier-role">Send To</label>
          <select id="notifier-role" class="form-control">
            ${Object.entries(audienceLabels).map(([val, label]) => `<option value="${val}" ${draftRole === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-notifier-save-send" class="btn btn-primary btn-sm">Save &amp; Send Now</button>
          <button type="button" id="btn-notifier-save-only" class="btn btn-secondary btn-sm">Save Only</button>
        </div>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Saved Messages (${templates.length})</h3>
          <button type="button" id="btn-notifier-refresh" class="btn btn-secondary btn-sm">↻ Refresh</button>
        </div>

        ${loading
          ? '<p style="color:var(--muted);padding:16px 0;">Loading saved notifications...</p>'
          : templates.length === 0
            ? '<p style="color:var(--muted);padding:16px 0;">No saved custom notifications yet. Create one above and click "Save & Send Now".</p>'
            : templates.map((item) => {
                const roleLabel = audienceLabels[item.target_role] || 'All Members';
                const sentCount = Number(item.sent_count || 0);
                const lastDate = item.last_sent_at ? String(item.last_sent_at).split('T')[0] : '';
                return `
                  <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                      <div style="flex:1;">
                        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${esc(item.title || '')}</div>
                        <div style="font-size:13px;color:var(--muted);white-space:pre-wrap;line-height:1.4;">${esc(item.body || '')}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-repeat-notif="${esc(item.id)}">Repeat / Send</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-notif="${esc(item.id)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-del-notif="${esc(item.id)}" style="color:var(--danger,#dc2626);">Delete</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:10px;font-size:11.5px;color:var(--muted);">
                      <span>Audience: <strong>${esc(roleLabel)}</strong></span>
                      <span>•</span>
                      <span>Sent <strong>${sentCount}×</strong>${lastDate ? ` (Last: ${esc(lastDate)})` : ''}</span>
                    </div>
                  </div>
                `;
              }).join('')}
      </div>
    `;

    const titleEl = document.getElementById('notifier-title');
    const bodyEl = document.getElementById('notifier-body');
    const roleEl = document.getElementById('notifier-role');

    titleEl?.addEventListener('input', (e) => { draftTitle = e.target.value; });
    bodyEl?.addEventListener('input', (e) => { draftBody = e.target.value; });
    roleEl?.addEventListener('change', (e) => { draftRole = e.target.value; });

    document.getElementById('btn-notifier-new')?.addEventListener('click', () => {
      editingId = null;
      draftTitle = '';
      draftBody = '';
      draftRole = 'all';
      draw();
    });

    document.getElementById('btn-notifier-refresh')?.addEventListener('click', loadTemplates);

    const handleSave = async (sendNow) => {
      const title = (titleEl?.value || '').trim();
      const body = (bodyEl?.value || '').trim();
      const targetRole = roleEl?.value || 'all';
      if (!title || !body) {
        showToast('Please enter both Notification Title and Message.', 'error');
        return;
      }
      const btnId = sendNow ? 'btn-notifier-save-send' : 'btn-notifier-save-only';
      const btn = document.getElementById(btnId);
      if (btn) btn.disabled = true;
      try {
        const res = await api.saveCustomNotification({
          actor_id: actorId,
          id: editingId || '',
          title,
          body,
          target_role: targetRole,
          send_now: sendNow,
        });
        if (res.status === 'success') {
          showToast(res.message || (sendNow ? 'Notification saved and sent!' : 'Template saved.'), 'success');
          editingId = null;
          draftTitle = '';
          draftBody = '';
          draftRole = 'all';
          await loadTemplates();
        } else {
          showToast(res.message || 'Failed to save notification.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'Failed to save notification.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btn-notifier-save-send')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-notifier-save-only')?.addEventListener('click', () => handleSave(false));

    main.querySelectorAll('[data-repeat-notif]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.repeatNotif;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await api.sendCustomNotification({ actor_id: actorId, id });
          if (res.status === 'success') {
            showToast(res.message || 'Notification sent!', 'success');
            await loadTemplates();
          } else {
            showToast(res.message || 'Send failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Send failed', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Repeat / Send';
        }
      };
    });

    main.querySelectorAll('[data-edit-notif]').forEach((btn) => {
      btn.onclick = () => {
        const item = templates.find((x) => x.id === btn.dataset.editNotif);
        if (!item) return;
        editingId = item.id;
        draftTitle = item.title || '';
        draftBody = item.body || '';
        draftRole = item.target_role || 'all';
        draw();
      };
    });

    main.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delNotif;
        confirmDeleteModal(
          'Delete Notification Template',
          'Are you sure you want to delete this saved notification?',
          async () => {
            const res = await api.deleteCustomNotification({ actor_id: actorId, id });
            if (res.status === 'success') {
              if (editingId === id) {
                editingId = null;
                draftTitle = '';
                draftBody = '';
                draftRole = 'all';
              }
              showToast('Notification template deleted.', 'info');
              await loadTemplates();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };

  loadTemplates();
}

function parseGalleryPhotos(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      return [];
    }
  }
  return [];
}

function renderMatrimonial(main) {
  let genderFilter = '';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const list = (store.data.matrimonial || []).filter((p) => {
      const okG = !genderFilter || (p.gender || '').toLowerCase() === genderFilter;
      const okQ = matchesQuery(p, ['id', 'name', 'full_name', 'education', 'qualification', 'occupation', 'native_place', 'company']);
      return okG && okQ;
    });

    main.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="filter-mat-gender" class="form-control">
            <option value="">All Genders</option>
            <option value="male" ${genderFilter === 'male' ? 'selected' : ''}>Groom (Male)</option>
            <option value="female" ${genderFilter === 'female' ? 'selected' : ''}>Bride (Female)</option>
          </select>
          <span class="badge-pill">${list.length} Profiles</span>
        </div>
        ${store.user ? '<button class="btn btn-primary btn-sm" id="btn-add-mat">+ Add Biodata</button>' : ''}
      </div>
      ${
        list.length === 0
          ? '<div class="empty-state">No matrimonial profiles found.</div>'
          : `<div class="card-grid-3">
              ${list
                .map((p) => {
                  const pName = p.name || p.full_name || 'Candidate';
                  return `
                <div class="notice-card" data-mat-id="${esc(p.id)}">
                  <div style="display:flex;align-items:center;gap:12px;">
                    ${
                      p.photo
                        ? `<img src="${esc(p.photo)}" alt="${esc(pName)}" class="member-avatar-img" />`
                        : `<div class="member-avatar-fallback">${esc(getInitials(pName))}</div>`
                    }
                    <div style="min-width:0;flex:1;">
                      <h4 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(pName)}</h4>
                      <div class="entity-meta">${esc(p.gender || '—')} • ${esc(p.marital_status || 'Single')}</div>
                    </div>
                  </div>
                  <div class="entity-meta">
                    <div>DOB: ${esc(formatDobDMY(p.dob))} • Height: ${esc(p.height || '—')} • Blood: ${esc(p.blood_group || '—')}</div>
                    <div>🎓 ${esc(p.qualification || p.education || '—')}</div>
                    <div>💼 ${esc(p.occupation || '—')} ${p.company ? 'at ' + esc(p.company) : ''}</div>
                    <div>🏡 ${esc(p.native_place || '—')}</div>
                  </div>
                  ${
                    isFullAdmin() || (store.user && p.owner_member_id === store.user.id)
                      ? `<div class="entity-actions" onclick="event.stopPropagation()">
                          <button type="button" class="member-act-btn" data-mat-edit="${esc(p.id)}">Edit</button>
                          <button type="button" class="member-act-btn danger" data-mat-del="${esc(p.id)}">Delete</button>
                        </div>`
                      : ''
                  }
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    const openMatModal = (existing) => {
      const isEdit = Boolean(existing);
      let profilePhotoDataUrl = existing?.photo || '';
      let galleryList = parseGalleryPhotos(existing?.gallery_photos);

      openModal(
        isEdit ? `Edit Biodata — ${existing.name}` : 'Add Matrimonial Biodata',
        `
        <form id="form-mat-upsert">
          <div style="border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:14px;">
            <h4 style="font-size:12px;text-transform:uppercase;color:var(--primary);margin-bottom:10px;">Profile Photo</h4>
            <div style="display:flex;align-items:center;gap:12px;">
              ${
                profilePhotoDataUrl
                  ? `<img id="mt-profile-prev" src="${esc(profilePhotoDataUrl)}" class="member-avatar-img" style="width:64px;height:64px;" />`
                  : `<img id="mt-profile-prev" src="" class="member-avatar-img hidden" style="width:64px;height:64px;" /><div id="mt-profile-fallback" class="member-avatar-fallback" style="width:64px;height:64px;font-size:20px;">${esc(getInitials(existing?.name || 'M'))}</div>`
              }
              <div style="flex:1;display:grid;gap:6px;">
                <input id="mt-photo" class="form-control" type="url" placeholder="Profile Photo URL (https://...)" value="${esc(existing?.photo || '')}" />
                <input id="mt-photo-file" class="form-control" type="file" accept="image/*" />
              </div>
            </div>
          </div>

          <div style="border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:14px;">
            <h4 style="font-size:12px;text-transform:uppercase;color:var(--primary);margin-bottom:10px;">Other Photos (Gallery)</h4>
            <div class="form-row" style="margin-bottom:8px;">
              <input id="mt-gallery-file" class="form-control" type="file" accept="image/*" multiple />
              <div style="display:flex;gap:6px;">
                <input id="mt-gallery-url" class="form-control" type="url" placeholder="Add photo URL..." />
                <button type="button" class="btn btn-secondary btn-sm" id="btn-mt-add-gurl">Add</button>
              </div>
            </div>
            <div id="mt-gallery-preview" style="display:flex;flex-wrap:wrap;gap:8px;"></div>
          </div>

          <div class="form-row">
            <div class="form-group"><label>Full Name *</label><input id="mt-name" class="form-control" value="${esc(existing?.name || '')}" required /></div>
            <div class="form-group"><label>Gender</label>
              <select id="mt-gender" class="form-control">
                <option value="Male" ${(existing?.gender || 'Male') === 'Male' ? 'selected' : ''}>Male (Groom)</option>
                <option value="Female" ${existing?.gender === 'Female' ? 'selected' : ''}>Female (Bride)</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Date of Birth (DD-MM-YYYY)</label><input id="mt-dob" class="form-control" placeholder="DD-MM-YYYY" value="${esc(existing?.dob ? formatDobDMY(existing.dob) : '')}" /></div>
            <div class="form-group"><label>Height</label><input id="mt-height" class="form-control" value="${esc(existing?.height || '5 ft 6 in')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Weight (kg)</label><input id="mt-weight" class="form-control" type="number" value="${esc(existing?.weight || 60)}" /></div>
            <div class="form-group"><label>Blood Group</label><input id="mt-blood" class="form-control" value="${esc(existing?.blood_group || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Marital Status</label><input id="mt-marital" class="form-control" value="${esc(existing?.marital_status || 'Never Married')}" /></div>
            <div class="form-group"><label>Maternal Surname</label><input id="mt-maternal" class="form-control" value="${esc(existing?.maternal_surname || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Qualification</label><input id="mt-qual" class="form-control" value="${esc(existing?.qualification || '')}" /></div>
            <div class="form-group"><label>Occupation</label><input id="mt-occ" class="form-control" value="${esc(existing?.occupation || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Company</label><input id="mt-comp" class="form-control" value="${esc(existing?.company || '')}" /></div>
            <div class="form-group"><label>Annual Income</label><input id="mt-inc" class="form-control" type="number" value="${esc(existing?.income || 0)}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Father Details</label><input id="mt-father" class="form-control" value="${esc(existing?.father_details || '')}" /></div>
            <div class="form-group"><label>Mother Details</label><input id="mt-mother" class="form-control" value="${esc(existing?.mother_details || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Native Place</label><input id="mt-native" class="form-control" value="${esc(existing?.native_place || '')}" /></div>
            <div class="form-group"><label>Preferred City</label><input id="mt-pref-city" class="form-control" value="${esc(existing?.pref_city || '')}" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Update Biodata' : 'Save Biodata'}</button>
        </form>`
      );

      const renderGalleryPreview = () => {
        const box = document.getElementById('mt-gallery-preview');
        if (!box) return;
        box.innerHTML = galleryList.length === 0
          ? '<span class="entity-meta">No other photos added yet.</span>'
          : galleryList
              .map(
                (src, idx) => `
              <div style="position:relative;width:72px;height:72px;">
                <img src="${esc(src)}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--line);" />
                <button type="button" data-rm-gal="${idx}" style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:none;background:var(--danger);color:#fff;font-size:11px;cursor:pointer;">✕</button>
              </div>`
              )
              .join('');
        box.querySelectorAll('[data-rm-gal]').forEach((b) => {
          b.onclick = () => {
            galleryList.splice(Number(b.dataset.rmGal), 1);
            renderGalleryPreview();
          };
        });
      };
      renderGalleryPreview();

      document.getElementById('mt-photo').oninput = (e) => {
        profilePhotoDataUrl = e.target.value.trim();
        const prev = document.getElementById('mt-profile-prev');
        const fb = document.getElementById('mt-profile-fallback');
        if (profilePhotoDataUrl && prev) {
          prev.src = profilePhotoDataUrl;
          prev.classList.remove('hidden');
          fb?.classList.add('hidden');
        }
      };

      document.getElementById('mt-photo-file').onchange = (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => {
          profilePhotoDataUrl = String(r.result || '');
          const prev = document.getElementById('mt-profile-prev');
          const fb = document.getElementById('mt-profile-fallback');
          if (prev) {
            prev.src = profilePhotoDataUrl;
            prev.classList.remove('hidden');
            fb?.classList.add('hidden');
          }
        };
        r.readAsDataURL(file);
      };

      document.getElementById('mt-gallery-file').onchange = (ev) => {
        const files = Array.from(ev.target.files || []);
        files.forEach((file) => {
          const r = new FileReader();
          r.onload = () => {
            if (r.result) {
              galleryList.push(String(r.result));
              renderGalleryPreview();
            }
          };
          r.readAsDataURL(file);
        });
      };

      document.getElementById('btn-mt-add-gurl').onclick = () => {
        const inp = document.getElementById('mt-gallery-url');
        const val = inp.value.trim();
        if (!val) return;
        galleryList.push(val);
        inp.value = '';
        renderGalleryPreview();
      };

      document.getElementById('form-mat-upsert').onsubmit = async (e) => {
        e.preventDefault();
        const res = await api.upsertMatrimonial({
          id: existing?.id || undefined,
          name: document.getElementById('mt-name').value.trim(),
          gender: document.getElementById('mt-gender').value,
          dob: normalizeDobForSave(document.getElementById('mt-dob').value),
          height: document.getElementById('mt-height').value.trim(),
          weight: Number(document.getElementById('mt-weight').value || 60),
          blood_group: document.getElementById('mt-blood').value.trim(),
          marital_status: document.getElementById('mt-marital').value.trim(),
          maternal_surname: document.getElementById('mt-maternal').value.trim(),
          qualification: document.getElementById('mt-qual').value.trim(),
          occupation: document.getElementById('mt-occ').value.trim(),
          company: document.getElementById('mt-comp').value.trim(),
          income: Number(document.getElementById('mt-inc').value || 0),
          father_details: document.getElementById('mt-father').value.trim(),
          mother_details: document.getElementById('mt-mother').value.trim(),
          native_place: document.getElementById('mt-native').value.trim(),
          pref_city: document.getElementById('mt-pref-city').value.trim(),
          photo: profilePhotoDataUrl || document.getElementById('mt-photo').value.trim(),
          gallery_photos: galleryList,
          owner_member_id: existing?.owner_member_id || store.user?.id || adminId,
          listed_by_family_id: existing?.listed_by_family_id || store.user?.id || adminId,
        });
        if (res.status === 'success') {
          showToast(isEdit ? 'Biodata updated!' : 'Biodata saved!', 'success');
          closeModal();
          await syncAllData();
          draw();
        } else {
          showToast(res.message || 'Failed to save biodata', 'error');
        }
      };
    };

    document.getElementById('filter-mat-gender').onchange = (e) => {
      genderFilter = e.target.value;
      draw();
    };
    document.getElementById('btn-add-mat')?.addEventListener('click', () => openMatModal(null));

    main.querySelectorAll('[data-mat-id]').forEach((card) => {
      card.onclick = () => {
        const p = list.find((x) => x.id === card.dataset.matId);
        if (!p) return;
        const pName = p.name || p.full_name || 'Candidate';
        const gallery = parseGalleryPhotos(p.gallery_photos);
        openModal(
          `Biodata — ${pName}`,
          `
          <div style="display:grid;gap:16px;font-size:14px;">
            <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--line);">
              ${
                p.photo
                  ? `<img src="${esc(p.photo)}" alt="${esc(pName)}" style="width:100%;max-width:360px;aspect-ratio:4 / 3;object-fit:cover;object-position:top center;border-radius:12px;border:1px solid var(--line);" />`
                  : `<div class="member-avatar-fallback" style="width:100%;max-width:360px;aspect-ratio:4 / 3;border-radius:12px;font-size:48px;">${esc(getInitials(pName))}</div>`
              }
              <div>
                <h3 style="font-size:20px;font-weight:800;">${esc(pName)}</h3>
                <div class="entity-meta" style="margin-top:4px;">
                  ${esc(p.gender || '—')} • ${esc(p.marital_status || 'Single')} • ${esc(formatDobDMY(p.dob))}
                </div>
                <div class="entity-meta">ID: ${esc(p.id || '—')}</div>
              </div>
            </div>

            <div style="border:1px solid var(--line);border-radius:10px;padding:14px;">
              <h4 style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--primary);margin-bottom:10px;">Personal Details</h4>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div><strong>Gender:</strong> ${esc(p.gender || '—')}</div>
                <div><strong>Date of Birth:</strong> ${esc(formatDobDMY(p.dob))}</div>
                <div><strong>Height:</strong> ${esc(p.height || '—')}</div>
                <div><strong>Weight:</strong> ${esc(p.weight || '—')} kg</div>
                <div><strong>Blood Group:</strong> ${esc(p.blood_group || '—')}</div>
                <div><strong>Marital Status:</strong> ${esc(p.marital_status || '—')}</div>
                <div><strong>Maternal Surname:</strong> ${esc(p.maternal_surname || '—')}</div>
              </div>
            </div>

            <div style="border:1px solid var(--line);border-radius:10px;padding:14px;">
              <h4 style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--primary);margin-bottom:10px;">Education &amp; Career</h4>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div><strong>Qualification:</strong> ${esc(p.qualification || p.education || '—')}</div>
                <div><strong>Occupation:</strong> ${esc(p.occupation || '—')}</div>
                <div><strong>Company:</strong> ${esc(p.company || '—')}</div>
                <div><strong>Annual Income:</strong> ${p.income ? '₹' + esc(p.income) : '—'}</div>
              </div>
            </div>

            <div style="border:1px solid var(--line);border-radius:10px;padding:14px;">
              <h4 style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--primary);margin-bottom:10px;">Family Background</h4>
              <div style="display:grid;gap:8px;">
                <div><strong>Father:</strong> ${esc(p.father_details || '—')}</div>
                <div><strong>Mother:</strong> ${esc(p.mother_details || '—')}</div>
                <div><strong>Family Members:</strong> ${esc(p.family_members_count || '—')}</div>
                <div><strong>Native Place:</strong> ${esc(p.native_place || '—')}</div>
                ${p.family_address ? `<div><strong>Family Address:</strong> ${esc(p.family_address)}</div>` : ''}
              </div>
            </div>

            <div style="border:1px solid var(--line);border-radius:10px;padding:14px;">
              <h4 style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--primary);margin-bottom:10px;">Partner Preferences</h4>
              <div style="display:grid;gap:8px;">
                <div><strong>Preferred Age:</strong> ${esc(p.pref_age_min || '20')} – ${esc(p.pref_age_max || '28')} yrs</div>
                <div><strong>Preferred City:</strong> ${esc(p.pref_city || '—')}</div>
                ${p.pref_notes ? `<div><strong>Notes:</strong> ${esc(p.pref_notes)}</div>` : ''}
              </div>
            </div>

            ${
              gallery.length > 0
                ? `<div style="border:1px solid var(--line);border-radius:10px;padding:14px;">
                    <h4 style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--primary);margin-bottom:10px;">Other Photos (${gallery.length})</h4>
                    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">
                      ${gallery.map((g) => `<img src="${esc(g)}" alt="Gallery" style="width:100%;aspect-ratio:4 / 3;object-fit:cover;object-position:top center;border-radius:10px;border:1px solid var(--line);" />`).join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>`
        );
      };
    });

    main.querySelectorAll('[data-mat-edit]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const p = list.find((x) => x.id === btn.dataset.matEdit);
        if (p) openMatModal(p);
      };
    });

    main.querySelectorAll('[data-mat-del]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const mid = btn.dataset.matDel;
        confirmDeleteModal(
          'Delete Biodata',
          'Are you sure you want to delete this matrimonial biodata?',
          async () => {
            const res = await api.deleteMatrimonial(mid, adminId);
            if (res.status === 'success') {
              showToast('Biodata deleted.', 'info');
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };
  draw();
}

function renderNotifier(main) {
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  if (!isChief) {
    main.innerHTML = `
      <div class="panel" style="padding:24px;text-align:center;">
        <p style="color:var(--muted);font-weight:600;">Access Restricted: Only Chief Admin can access Notifier.</p>
      </div>
    `;
    return;
  }

  const actorId = store.user?.id || 'SLPS-ADMIN-01';
  const audienceLabels = {
    all: 'All Members',
    member: 'Members Only',
    committee: 'Committee Members',
    admin_only: 'Admins Only',
  };

  let templates = [];
  let loading = true;
  let editingId = null;
  let draftTitle = '';
  let draftBody = '';
  let draftRole = 'all';

  const loadTemplates = async () => {
    loading = true;
    draw();
    try {
      const res = await api.getCustomNotifications(actorId);
      if (res.status === 'success' && Array.isArray(res.data)) {
        templates = res.data;
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to load custom notifications', 'error');
    } finally {
      loading = false;
      draw();
    }
  };

  const draw = () => {
    main.innerHTML = `
      <div class="panel" style="padding:20px;margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">${editingId ? 'Edit Saved Notification' : 'New Custom Notification'}</h3>
            <p style="margin:4px 0 0;color:var(--muted);font-size:12.5px;">Save a message to send immediately and repeat anytime.</p>
          </div>
          ${editingId ? '<button type="button" id="btn-notifier-new" class="btn btn-secondary btn-sm">+ New Message</button>' : ''}
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-title">Notification Title *</label>
          <input type="text" id="notifier-title" class="form-control" placeholder="e.g. Membership ID Support" value="${esc(draftTitle)}" />
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-body">Notification Message *</label>
          <textarea id="notifier-body" class="form-control" rows="3" placeholder="e.g. Su tame haji membership ID ma problem ave che? Hamna admin ne contact karo.">${esc(draftBody)}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:14px;max-width:260px;">
          <label for="notifier-role">Send To</label>
          <select id="notifier-role" class="form-control">
            ${Object.entries(audienceLabels).map(([val, label]) => `<option value="${val}" ${draftRole === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-notifier-save-send" class="btn btn-primary btn-sm">Save &amp; Send Now</button>
          <button type="button" id="btn-notifier-save-only" class="btn btn-secondary btn-sm">Save Only</button>
        </div>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Saved Messages (${templates.length})</h3>
          <button type="button" id="btn-notifier-refresh" class="btn btn-secondary btn-sm">↻ Refresh</button>
        </div>

        ${loading
          ? '<p style="color:var(--muted);padding:16px 0;">Loading saved notifications...</p>'
          : templates.length === 0
            ? '<p style="color:var(--muted);padding:16px 0;">No saved custom notifications yet. Create one above and click "Save & Send Now".</p>'
            : templates.map((item) => {
                const roleLabel = audienceLabels[item.target_role] || 'All Members';
                const sentCount = Number(item.sent_count || 0);
                const lastDate = item.last_sent_at ? String(item.last_sent_at).split('T')[0] : '';
                return `
                  <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                      <div style="flex:1;">
                        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${esc(item.title || '')}</div>
                        <div style="font-size:13px;color:var(--muted);white-space:pre-wrap;line-height:1.4;">${esc(item.body || '')}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-repeat-notif="${esc(item.id)}">Repeat / Send</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-notif="${esc(item.id)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-del-notif="${esc(item.id)}" style="color:var(--danger,#dc2626);">Delete</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:10px;font-size:11.5px;color:var(--muted);">
                      <span>Audience: <strong>${esc(roleLabel)}</strong></span>
                      <span>•</span>
                      <span>Sent <strong>${sentCount}×</strong>${lastDate ? ` (Last: ${esc(lastDate)})` : ''}</span>
                    </div>
                  </div>
                `;
              }).join('')}
      </div>
    `;

    const titleEl = document.getElementById('notifier-title');
    const bodyEl = document.getElementById('notifier-body');
    const roleEl = document.getElementById('notifier-role');

    titleEl?.addEventListener('input', (e) => { draftTitle = e.target.value; });
    bodyEl?.addEventListener('input', (e) => { draftBody = e.target.value; });
    roleEl?.addEventListener('change', (e) => { draftRole = e.target.value; });

    document.getElementById('btn-notifier-new')?.addEventListener('click', () => {
      editingId = null;
      draftTitle = '';
      draftBody = '';
      draftRole = 'all';
      draw();
    });

    document.getElementById('btn-notifier-refresh')?.addEventListener('click', loadTemplates);

    const handleSave = async (sendNow) => {
      const title = (titleEl?.value || '').trim();
      const body = (bodyEl?.value || '').trim();
      const targetRole = roleEl?.value || 'all';
      if (!title || !body) {
        showToast('Please enter both Notification Title and Message.', 'error');
        return;
      }
      const btnId = sendNow ? 'btn-notifier-save-send' : 'btn-notifier-save-only';
      const btn = document.getElementById(btnId);
      if (btn) btn.disabled = true;
      try {
        const res = await api.saveCustomNotification({
          actor_id: actorId,
          id: editingId || '',
          title,
          body,
          target_role: targetRole,
          send_now: sendNow,
        });
        if (res.status === 'success') {
          showToast(res.message || (sendNow ? 'Notification saved and sent!' : 'Template saved.'), 'success');
          editingId = null;
          draftTitle = '';
          draftBody = '';
          draftRole = 'all';
          await loadTemplates();
        } else {
          showToast(res.message || 'Failed to save notification.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'Failed to save notification.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btn-notifier-save-send')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-notifier-save-only')?.addEventListener('click', () => handleSave(false));

    main.querySelectorAll('[data-repeat-notif]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.repeatNotif;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await api.sendCustomNotification({ actor_id: actorId, id });
          if (res.status === 'success') {
            showToast(res.message || 'Notification sent!', 'success');
            await loadTemplates();
          } else {
            showToast(res.message || 'Send failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Send failed', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Repeat / Send';
        }
      };
    });

    main.querySelectorAll('[data-edit-notif]').forEach((btn) => {
      btn.onclick = () => {
        const item = templates.find((x) => x.id === btn.dataset.editNotif);
        if (!item) return;
        editingId = item.id;
        draftTitle = item.title || '';
        draftBody = item.body || '';
        draftRole = item.target_role || 'all';
        draw();
      };
    });

    main.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delNotif;
        confirmDeleteModal(
          'Delete Notification Template',
          'Are you sure you want to delete this saved notification?',
          async () => {
            const res = await api.deleteCustomNotification({ actor_id: actorId, id });
            if (res.status === 'success') {
              if (editingId === id) {
                editingId = null;
                draftTitle = '';
                draftBody = '';
                draftRole = 'all';
              }
              showToast('Notification template deleted.', 'info');
              await loadTemplates();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };

  loadTemplates();
}

function renderProfile(main) {
  const u = store.user;
  if (!u) {
    main.innerHTML = '<div class="empty-state">Sign in to view your Profile &amp; Digital Member ID.</div>';
    return;
  }

  main.innerHTML = `
    <div class="id-card-box" style="margin-bottom:22px;">
      <div>
        <span class="hero-badge" style="display:inline-block;margin-bottom:10px;">SLPS VAPI DIGITAL MEMBER PASS</span>
        <h2 style="font-size:26px;font-weight:800;">${esc(formatName(u))}</h2>
        <p style="margin-top:6px;opacity:0.9;">Member ID: <strong>${esc(u.id)}</strong> • Role: <strong>${esc((u.role || 'member').toUpperCase())}</strong></p>
        <p style="margin-top:4px;opacity:0.85;">Mobile: +91 ${esc(u.phone || '—')} • Blood Group: ${esc(u.blood_group || '—')}</p>
      </div>
      <div class="qr-frame">
        <canvas id="digital-id-qr" width="136" height="136"></canvas>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h3>Edit My Profile</h3>
      </div>
      <form id="form-edit-profile">
        <div class="form-row">
          <div class="form-group"><label>First Name</label><input id="pf-first" class="form-control" value="${esc(u.first_name)}" required /></div>
          <div class="form-group"><label>Last Name</label><input id="pf-last" class="form-control" value="${esc(u.last_name)}" required /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Email</label><input id="pf-email" class="form-control" value="${esc(u.email)}" /></div>
          <div class="form-group"><label>Blood Group</label><input id="pf-blood" class="form-control" value="${esc(u.blood_group)}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Education</label><input id="pf-edu" class="form-control" value="${esc(u.education)}" /></div>
          <div class="form-group"><label>Occupation</label><input id="pf-occ" class="form-control" value="${esc(u.occupation)}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>City</label><input id="pf-city" class="form-control" value="${esc(u.city)}" /></div>
          <div class="form-group"><label>Native Place</label><input id="pf-native" class="form-control" value="${esc(u.native_place)}" /></div>
        </div>
        <button type="submit" class="btn btn-primary">Save Profile Changes</button>
      </form>
    </div>
  `;

  const qrCanvas = document.getElementById('digital-id-qr');
  if (qrCanvas) {
    renderQrToCanvas(qrCanvas, buildMemberQrPayload(u), 136);
  }

  document.getElementById('form-edit-profile').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const updated = {
        ...u,
        first_name: document.getElementById('pf-first').value.trim(),
        last_name: document.getElementById('pf-last').value.trim(),
        email: document.getElementById('pf-email').value.trim(),
        blood_group: document.getElementById('pf-blood').value.trim(),
        education: document.getElementById('pf-edu').value.trim(),
        occupation: document.getElementById('pf-occ').value.trim(),
        city: document.getElementById('pf-city').value.trim(),
        native_place: document.getElementById('pf-native').value.trim(),
      };
      const res = await api.updateMember(updated);
      if (res.status === 'success') {
        store.user = res.member || updated;
        localStorage.setItem('slps_pc_user', JSON.stringify(store.user));
        showToast('Profile updated!', 'success');
      } else {
        showToast(res.message || 'Update failed', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

const DEFAULT_TERMS_POLICY = {
  lastUpdated: 'December 24, 2026',
  contactInfo: 'slpsvapi2268@gmail.com • +91 6356555500, +91 9408191506 • Saurashtra Leuva Patel Samaj, Gunjan, Vapi',
  termsTitle: 'Terms of Use',
  termsBody: `1. Purpose of the App
SLPSVapi is a community management application that may provide features for:
• Member registration and profiles
• Member, family, committee, trustee, and business records
• Job and matrimonial registrations
• Announcements and event information
• Gallery and notifications
• QR-code generation and scanning
• Communication through supported device features
Availability of features can vary based on membership status and account permissions.

2. Eligibility
You must be legally able to enter into a binding agreement and comply with applicable local laws. If you are under the age of legal majority, you may use the app only with the permission and involvement of a parent or legal guardian.

3. Account and Verification
You may need to authenticate through a mobile number or OTP before accessing certain features.
You agree to:
• Provide accurate and current information
• Keep access codes and devices under your control
• Notify the publisher if you believe your account or device access has been compromised
• Accept that membership, profile, or feature access may require approval
The publisher may suspend or revoke access where required for security, misuse prevention, legal compliance, or community administration.

4. Permitted Use
You may use the app only for lawful and legitimate community-management purposes.
You must not:
• Submit false, misleading, offensive, abusive, or infringing information
• Upload content that you do not have the right to use or share
• Attempt to gain unauthorized access to accounts, records, systems, or services
• Interfere with, reverse engineer, disable, or overload the app or its infrastructure
• Use automated tools or malicious code to access or extract data
• Use app data to harass, discriminate against, track, or exploit another person
• Use the app to violate any applicable law or third-party right

5. Profile and Directory Information
Profiles may include personal or sensitive community information. You may view or submit information only if you have a lawful and relevant purpose.
Do not publish or share member information outside the app without the affected person's consent. The publisher does not guarantee that every person who can access the app will use information responsibly; users must follow these terms and applicable privacy laws.

6. User Content
You retain rights you own in content that you submit, such as text and photographs. You grant the publisher the limited rights needed to store, process, display, transmit, and manage that content for the app's functions and administration.
You are responsible for the content you submit and for obtaining any permissions required from the person shown or described in it.

7. QR Codes and Communications
QR codes may contain or enable access to information used for identification or service purposes. Do not alter or share QR codes unless authorized.
Where the app opens WhatsApp, email, telephone, web links, or another external service, that service is governed by its own terms and privacy policy. The app's opening of an external app does not transfer responsibility for that app's actions to the publisher.

8. Fees and Payments
No payment feature is described or guaranteed by this document. If a paid feature is added, the applicable price, billing terms, refund conditions, and provider will be presented before purchase or payment.

9. Intellectual Property
The app, its branding, source code, interfaces, and documentation are owned or licensed by the publisher. These rights are protected by intellectual-property laws. No ownership rights are transferred through use of the app.

10. Availability and Changes
The app is provided on an "as is" and "as available" basis. Features may be changed, suspended, or discontinued. The publisher does not guarantee uninterrupted operation, uninterrupted data availability, or freedom from errors.
To the maximum extent permitted by law, the publisher disclaims warranties of merchantability, fitness for a particular purpose, and non-infringement.

11. Limitation of Liability
To the maximum extent permitted by applicable law, the publisher and its operators will not be liable for indirect, incidental, special, consequential, or punitive damages; loss of data or profits; or unauthorized access, except to the extent liability cannot legally be excluded.
Nothing in these terms excludes liability that cannot validly be excluded under applicable law.

12. Suspension and Termination
The publisher may restrict or terminate access if you violate these terms, misuse the app, present unlawful or harmful information, or where needed to protect users or comply with legal obligations.
You may stop using the app and request deletion of eligible account information through the contact address below.

13. Governing Law
These terms are governed by the laws of India, without regard to conflict-of-law principles, except where mandatory local law provides otherwise.

14. Changes to These Terms
The publisher may update these terms. The last-updated date above will change, and continued use after an update constitutes acceptance of the revised terms where permitted by law.`,
  privacyTitle: 'Privacy Policy',
  privacyBody: `1. Scope
This Privacy Policy explains how SLPSVapi and Saurashtra Leuva Patel Samaj Vapi handle information collected through the app.
It does not replace the privacy notices of Airtable, Firebase, Google, Apple, WhatsApp, mobile carriers, or any other third-party service that is used by or linked from the app.

2. Information the App May Collect
Depending on the features and permissions you use, the app may collect or process:
• Mobile number and OTP verification information
• Name and profile photograph
• Email address
• Birth date, gender, marital status, blood group, and family relationships
• Present and native addresses
• City, district, state, and PIN code
• Occupation, qualification, designation, category, and work details
• Job and matrimonial registration information
• Business details
• Family, committee, trustee, and member information
• Membership status and approval data
• Announcements, gallery content, notes, and uploaded documents or images
• QR-code identifiers and scanned or generated record identifiers
• Device notification tokens
• Device, app, network, and diagnostic information
• Crash reports and usage data

3. How Information Is Used
Information may be used to:
• Create and maintain member and community records
• Authenticate users and verify mobile numbers
• Approve profiles and control feature access
• Provide event, gallery, announcement, and notification features
• Generate and scan QR codes
• Manage businesses, family members, committees, trustees, jobs, and matrimonial records
• Contact members through supported communication features
• Diagnose crashes and improve stability
• Prevent fraud, misuse, unauthorized access, and abuse
• Meet legal or administrative obligations
The app does not need to collect every category for every user. Collection depends on the service or profile you use and the permissions you grant.

4. Permissions
The app may request:
• Camera: to take a profile or content photograph
• Photos and storage: to select or store images
• Notifications: to deliver announcements and other app updates
• Internet and network access: to synchronize records and use app services
• External-app access: to open WhatsApp, email, telephone, web links, or maps
Permissions are used for app features and can be changed in device settings. Denying a permission may disable the related feature.

5. Backend and Third-Party Services
The app uses Airtable as an application API backend and Firebase for app initialization and push notifications. The app source also includes Firebase Crashlytics and messaging integrations.
The app may transmit information to these service providers for authentication, storage, messaging, diagnostics, hosting, or analytics. Their processing is governed by their own terms and privacy policies.
The app may contain links or integrations that launch third-party applications or websites. Any information submitted through those services is subject to those services' policies.

6. Legal Bases
Where applicable law requires a legal basis, the publisher may process information based on one or more of the following:
• Your consent
• Performance of a request or service
• Legitimate community, security, administration, and app-improvement interests
• Compliance with legal obligations
You may withdraw optional consent where applicable, but some features may stop working.

7. Sharing and Disclosure
The app may share information:
• With members or administrators who are authorized to use a relevant app feature
• With Airtable, Firebase, and other infrastructure or communication providers
• When required to comply with law, regulation, legal process, or lawful request
• To protect users, systems, records, rights, property, or safety
• In connection with a merger, acquisition, financing, restructuring, or transfer of the service, where lawful
The app does not intentionally sell personal information. Where "sale," "sharing," or "targeted advertising" has a legal meaning in your jurisdiction, the publisher will apply the required rights and disclosures.

8. Data Retention
The publisher retains information for as long as needed to provide the app, maintain approved records, meet legal duties, resolve disputes, and enforce agreements.
Retention periods depend on the record type and administrative requirements. For example, cancelled or deleted profiles may remain in backup or audit systems for a limited period where required.

9. Security
The publisher uses reasonable administrative and technical safeguards appropriate to the app's services. No system can guarantee absolute security, and users should protect their devices and OTP credentials.
The app should not be used to send passwords, financial credentials, or highly sensitive information unless the applicable feature explicitly supports it and a user has independently assessed the risk.

10. Your Choices and Rights
Subject to applicable law, you may:
• Access or correct your profile
• Request deletion of eligible personal information
• Request an explanation of processing
• Withdraw optional consent
• Opt out of notifications through device settings
• Request a copy of information where legally required
Where required by law, you may also have rights to restrict or object to certain processing or to appeal a privacy decision.
Requests can be sent to slpsvapi2268@gmail.com. We may need to verify identity and may refuse or limit a request where permitted by law.

11. Children
The app is not intended to knowingly collect personal information from a child outside the age permitted under applicable law or without the involvement of a parent or legal guardian. If you believe a child has submitted information improperly, contact slpsvapi2268@gmail.com.

12. International Processing
Data may be processed or stored outside your country or region. By using the app, you understand that information may be transferred to locations with different data-protection laws, subject to applicable safeguards.

13. Changes to This Policy
The publisher may update this Privacy Policy. Material changes should be communicated through the app or another reasonable method where required. The current version is the one with the latest updated date above.

14. Contact
For questions, privacy requests, account removal, or reporting a concern, contact:
• Organization: Saurashtra Leuva Patel Samaj Vapi
• Email: slpsvapi2268@gmail.com
• Phone: +91 6356555500, +91 9408191506
• Address: Saurashtra Leuva Patel Samaj, Gunjan, Vapi`,
};

function getTermsPolicyData() {
  if (store.data.termsPolicy && typeof store.data.termsPolicy === 'object') {
    return { ...DEFAULT_TERMS_POLICY, ...store.data.termsPolicy };
  }
  try {
    const raw = localStorage.getItem('slps_terms_policy');
    if (raw) return { ...DEFAULT_TERMS_POLICY, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_TERMS_POLICY };
}

function openTermsPolicyViewerModal() {
  const tp = getTermsPolicyData();
  let filter = 'all';

  const renderModal = () => {
    openModal(
      'Terms & Privacy Policy',
      `
      <div style="display:grid;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="social-pill-bar">
            <button type="button" class="social-pill-btn ${filter === 'all' ? 'active' : ''}" data-tp-f="all">All</button>
            <button type="button" class="social-pill-btn ${filter === 'terms' ? 'active' : ''}" data-tp-f="terms">Terms of Use</button>
            <button type="button" class="social-pill-btn ${filter === 'privacy' ? 'active' : ''}" data-tp-f="privacy">Privacy Policy</button>
          </div>
          <span class="entity-meta">Updated: ${esc(tp.lastUpdated)}</span>
        </div>

        ${
          filter === 'all' || filter === 'terms'
            ? `<div style="border:1px solid var(--line);border-radius:10px;padding:16px;">
                <h4 style="font-size:15px;font-weight:700;color:var(--primary);margin-bottom:8px;">📜 ${esc(tp.termsTitle)}</h4>
                <p style="font-size:13.5px;line-height:1.65;white-space:pre-wrap;">${esc(tp.termsBody)}</p>
              </div>`
            : ''
        }

        ${
          filter === 'all' || filter === 'privacy'
            ? `<div style="border:1px solid var(--line);border-radius:10px;padding:16px;">
                <h4 style="font-size:15px;font-weight:700;color:var(--primary);margin-bottom:8px;">🔒 ${esc(tp.privacyTitle)}</h4>
                <p style="font-size:13.5px;line-height:1.65;white-space:pre-wrap;">${esc(tp.privacyBody)}</p>
              </div>`
            : ''
        }

        <div class="entity-meta" style="text-align:center;padding-top:4px;">
          ${esc(tp.contactInfo)}
        </div>
      </div>`
    );

    document.querySelectorAll('[data-tp-f]').forEach((b) => {
      b.onclick = () => {
        filter = b.dataset.tpF;
        renderModal();
      };
    });
  };
  renderModal();
}

function renderSettings(main) {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';
  const ver = store.data.appVersion || {};

  main.innerHTML = `
    <div class="section-grid-2">
      ${
        isChief
          ? `<div class="panel">
              <div class="panel-header">
                <h3>🛡️ Chief Admin Credentials Control</h3>
                <span class="badge-pill">Security</span>
              </div>
              <form id="form-chief-creds">
                <div class="form-group">
                  <label>Current Password *</label>
                  <input id="ca-cur-pwd" type="password" class="form-control" required />
                </div>
                <div class="form-group">
                  <label>Username *</label>
                  <input id="ca-username" type="text" class="form-control" minlength="3" value="${esc(store.user?.username || store.user?.phone || '')}" required />
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label>New Password</label>
                    <input id="ca-new-pwd" type="password" class="form-control" minlength="6" placeholder="Min 6 chars (optional)" />
                  </div>
                  <div class="form-group">
                    <label>Confirm Password</label>
                    <input id="ca-confirm-pwd" type="password" class="form-control" minlength="6" placeholder="Re-enter new password" />
                  </div>
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="btn-ca-save">Save Credentials</button>
              </form>
            </div>`
          : store.user
          ? `<div class="panel">
              <div class="panel-header"><h3>🔐 Change Password</h3></div>
              <form id="form-change-pwd">
                <div class="form-group"><label>Current Password</label><input id="cp-old" type="password" class="form-control" required /></div>
                <div class="form-group"><label>New Password (min 6 chars)</label><input id="cp-new" type="password" minlength="6" class="form-control" required /></div>
                <button type="submit" class="btn btn-primary">Update Password</button>
              </form>
            </div>`
          : ''
      }

      ${
        isFullAdmin()
          ? `<div class="panel">
              <div class="panel-header">
                <h3>🚀 Version Update Alert Box</h3>
                <span class="badge-pill badge-success">Current: v${esc(ver.latest_version || '1.0.0')} (${esc(ver.latest_build || 1)})</span>
              </div>
              <form id="form-app-version">
                <div class="form-row">
                  <div class="form-group">
                    <label>Latest Version *</label>
                    <input id="av-version" class="form-control" value="${esc(ver.latest_version || '1.0.0')}" placeholder="e.g. 1.0.6" required />
                  </div>
                  <div class="form-group">
                    <label>Build *</label>
                    <input id="av-build" class="form-control" type="number" min="1" value="${esc(ver.latest_build || 1)}" required />
                  </div>
                </div>
                <div class="form-group">
                  <label>Play Store URL</label>
                  <input id="av-play" class="form-control" type="url" value="${esc(ver.play_store_url || '')}" />
                </div>
                <div class="form-group">
                  <label>App Store URL</label>
                  <input id="av-appstore" class="form-control" type="url" value="${esc(ver.app_store_url || '')}" />
                </div>
                <div class="form-group">
                  <label>Description / Release Notes</label>
                  <textarea id="av-notes" class="form-control" rows="3">${esc(ver.release_notes || '')}</textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="btn-av-publish">Publish Update &amp; Notify Outdated Users</button>
              </form>
            </div>`
          : ''
      }

      <div class="panel">
        <div class="panel-header"><h3>🎨 Appearance</h3></div>
        <p class="entity-meta" style="margin-bottom:14px;">
          Switch between Royal Blue Light and True Black Obsidian Dark mode.
        </p>
        <button class="btn btn-secondary" id="btn-settings-theme">
          ${isDark ? '☀️ Switch to Light Mode' : '🌙 Switch to Dark Mode'}
        </button>
      </div>

      <div class="panel" style="grid-column: 1 / -1;">
        <div class="panel-header">
          <h3>📜 Terms &amp; Policy</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-view-terms-page">👁️ View Full Page</button>
        </div>
        ${
          isChief
            ? (() => {
                const tp = getTermsPolicyData();
                return `
                <form id="form-terms-policy">
                  <div class="form-row">
                    <div class="form-group"><label>Last Updated</label><input id="tp-updated" class="form-control" value="${esc(tp.lastUpdated)}" /></div>
                    <div class="form-group"><label>Contact Info</label><input id="tp-contact" class="form-control" value="${esc(tp.contactInfo)}" /></div>
                  </div>
                  <div class="form-row">
                    <div>
                      <div class="form-group"><label>Terms Heading</label><input id="tp-terms-title" class="form-control" value="${esc(tp.termsTitle)}" required /></div>
                      <div class="form-group"><label>Terms of Use Content (14 Points) *</label><textarea id="tp-terms-body" class="form-control" rows="16" style="min-height:360px;line-height:1.55;" required>${esc(tp.termsBody)}</textarea></div>
                    </div>
                    <div>
                      <div class="form-group"><label>Privacy Policy Heading</label><input id="tp-priv-title" class="form-control" value="${esc(tp.privacyTitle)}" required /></div>
                      <div class="form-group"><label>Privacy Policy Content (14 Points) *</label><textarea id="tp-priv-body" class="form-control" rows="16" style="min-height:360px;line-height:1.55;" required>${esc(tp.privacyBody)}</textarea></div>
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;margin-top:8px;">
                    <button type="submit" class="btn btn-primary" style="flex:1;">Save Terms &amp; Policy</button>
                    <button type="button" class="btn btn-secondary" id="btn-tp-reset">Reset Default</button>
                  </div>
                </form>`;
              })()
            : `<p class="entity-meta" style="margin-bottom:14px;">Review the SLPS Vapi Terms of Use and Privacy Policy.</p>
               <button type="button" class="btn btn-primary" id="btn-view-terms-page-2">Open Terms &amp; Policy</button>`
        }
      </div>
    </div>
  `;

  document.getElementById('btn-view-terms-page')?.addEventListener('click', openTermsPolicyViewerModal);
  document.getElementById('btn-view-terms-page-2')?.addEventListener('click', openTermsPolicyViewerModal);

  const tpForm = document.getElementById('form-terms-policy');
  if (tpForm) {
    tpForm.onsubmit = async (e) => {
      e.preventDefault();
      const updated = {
        admin_id: adminId,
        lastUpdated: document.getElementById('tp-updated').value.trim() || '27-12-2026',
        contactInfo: document.getElementById('tp-contact').value.trim(),
        termsTitle: document.getElementById('tp-terms-title').value.trim(),
        termsBody: document.getElementById('tp-terms-body').value.trim(),
        privacyTitle: document.getElementById('tp-priv-title').value.trim(),
        privacyBody: document.getElementById('tp-priv-body').value.trim(),
      };
      store.data.termsPolicy = updated;
      localStorage.setItem('slps_terms_policy', JSON.stringify(updated));
      try {
        const res = await api.saveTermsPolicy(updated);
        if (res.status === 'success') {
          showToast('Terms & Policy synced to Hostinger!', 'success');
        } else {
          showToast(res.message || 'Saved locally (upload updated api.php to sync)', 'info');
        }
      } catch {
        showToast('Saved locally (sync unavailable)', 'info');
      }
    };
    document.getElementById('btn-tp-reset')?.addEventListener('click', async () => {
      if (!confirm('Reset Terms & Policy to default text?')) return;
      store.data.termsPolicy = { ...DEFAULT_TERMS_POLICY };
      localStorage.setItem('slps_terms_policy', JSON.stringify(DEFAULT_TERMS_POLICY));
      try {
        await api.saveTermsPolicy({ admin_id: adminId, ...DEFAULT_TERMS_POLICY });
      } catch {}
      showToast('Terms & Policy reset to default.', 'info');
      renderSettings(main);
    });
  }

  document.getElementById('btn-settings-theme')?.addEventListener('click', () => {
    toggleTheme();
    renderSettings(main);
  });

  const chiefForm = document.getElementById('form-chief-creds');
  if (chiefForm) {
    chiefForm.onsubmit = async (e) => {
      e.preventDefault();
      const newPwd = document.getElementById('ca-new-pwd').value;
      const confirmPwd = document.getElementById('ca-confirm-pwd').value;
      if (newPwd !== '' && newPwd !== confirmPwd) {
        showToast('New Password and Confirm Password do not match.', 'error');
        return;
      }
      const btn = document.getElementById('btn-ca-save');
      btn.disabled = true;
      try {
        const newUsername = document.getElementById('ca-username').value.trim();
        const res = await api.updateChiefAdminCredentials({
          admin_id: adminId,
          current_password: document.getElementById('ca-cur-pwd').value,
          new_username: newUsername,
          new_password: newPwd,
        });
        if (res.status === 'success') {
          store.user.username = res.username || newUsername;
          localStorage.setItem('slps_pc_user', JSON.stringify(store.user));
          showToast('Chief Admin credentials saved!', 'success');
          chiefForm.reset();
          document.getElementById('ca-username').value = store.user.username;
        } else {
          showToast(res.message || 'Failed to update credentials', 'error');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    };
  }

  const verForm = document.getElementById('form-app-version');
  if (verForm) {
    verForm.onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-av-publish');
      btn.disabled = true;
      btn.textContent = 'Publishing...';
      try {
        const res = await api.publishAppUpdate({
          admin_id: adminId,
          latest_version: document.getElementById('av-version').value.trim(),
          latest_build: Number(document.getElementById('av-build').value || 1),
          play_store_url: document.getElementById('av-play').value.trim(),
          app_store_url: document.getElementById('av-appstore').value.trim(),
          release_notes: document.getElementById('av-notes').value.trim(),
        });
        if (res.status === 'success') {
          showToast(res.message || 'Update published & outdated users notified!', 'success');
          await syncAllData();
          const verEl = document.getElementById('sidebar-app-version');
          if (verEl && store.data.appVersion?.latest_version) {
            verEl.textContent = `App v${store.data.appVersion.latest_version} (Build ${store.data.appVersion.latest_build || 1})`;
          }
          renderSettings(main);
        } else {
          showToast(res.message || 'Failed to publish update', 'error');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Publish Update & Notify Outdated Users';
      }
    };
  }

  const pwdForm = document.getElementById('form-change-pwd');
  if (pwdForm) {
    pwdForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api.changePassword(
          store.user.phone,
          document.getElementById('cp-old').value,
          document.getElementById('cp-new').value
        );
        if (res.status === 'success') {
          showToast('Password updated!', 'success');
          pwdForm.reset();
        } else {
          showToast(res.message || 'Failed to update password', 'error');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }
}

function renderLogs(main) {
  if ((store.user?.role || '').toLowerCase() !== 'chief_admin') {
    main.innerHTML = '<div class="empty-state">Only Chief Admin can view system logs.</div>';
    return;
  }

  let catFilter = 'all';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const allLogs = store.data.auditLogs || [];
    const logs = allLogs.filter((l) => {
      if (catFilter === 'suspicious' && !l.suspicious) return false;
      if (catFilter !== 'all' && catFilter !== 'suspicious' && (l.category || '').toLowerCase() !== catFilter) {
        return false;
      }
      return matchesQuery(l, ['action', 'actor', 'details', 'category', 'timestamp']);
    });

    main.innerHTML = `
      <div class="toolbar">
        <div class="member-filter-tabs" style="margin-bottom:0;">
          <button type="button" class="filter-tab ${catFilter === 'all' ? 'active' : ''}" data-log-tab="all">All (${allLogs.length})</button>
          <button type="button" class="filter-tab ${catFilter === 'auth' ? 'active' : ''}" data-log-tab="auth">Auth</button>
          <button type="button" class="filter-tab ${catFilter === 'security' ? 'active' : ''}" data-log-tab="security">Security</button>
          <button type="button" class="filter-tab ${catFilter === 'suspicious' ? 'active' : ''}" data-log-tab="suspicious">⚠️ Suspicious (${allLogs.filter((x) => x.suspicious).length})</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-refresh-logs">↻ Refresh Logs</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>Actor</th>
              <th>Category</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            ${
              logs.length === 0
                ? '<tr><td colspan="5" style="text-align:center;padding:24px;">No matching logs found.</td></tr>'
                : logs
                    .slice(0, 200)
                    .map(
                      (log) => `
                  <tr>
                    <td style="white-space:nowrap;">${esc(formatDateTimeDMY(log.iso_timestamp || log.timestamp || log.created_at))}</td>
                    <td><span class="badge-pill ${log.suspicious ? 'badge-danger' : ''}">${esc(log.action || '—')}</span></td>
                    <td>${esc(log.actor || '—')}</td>
                    <td>${esc(log.category || 'system')}</td>
                    <td>${esc(log.details || '—')}</td>
                  </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;

    main.querySelectorAll('[data-log-tab]').forEach((b) => {
      b.onclick = () => {
        catFilter = b.dataset.logTab;
        draw();
      };
    });

    document.getElementById('btn-refresh-logs').onclick = async () => {
      const btn = document.getElementById('btn-refresh-logs');
      btn.disabled = true;
      btn.textContent = 'Refreshing...';
      try {
        const res = await api.getAuditLogs(adminId);
        store.data.auditLogs = res?.data || [];
        showToast('Logs refreshed!', 'success');
        draw();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '↻ Refresh Logs';
      }
    };
  };
  draw();
}

function renderAdmin(main) {
  if (!isFullAdmin()) {
    main.innerHTML = '<div class="empty-state">Admin privileges required.</div>';
    return;
  }

  const pending = store.data.members.filter(
    (m) => (m.verification_status || '').toLowerCase() === 'pending'
  );

  main.innerHTML = `
    <div class="section-grid-2">
      <div class="panel">
        <div class="panel-header">
          <h3>Pending Member Approvals (${pending.length})</h3>
        </div>
        ${
          pending.length === 0
            ? '<p class="entity-meta">No pending registrations.</p>'
            : pending
                .map(
                  (m) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);">
                <div>
                  <strong>${esc(formatName(m))}</strong>
                  <div class="entity-meta">+91 ${esc(m.phone)} • ${esc(m.city || 'Vapi')}</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-primary btn-sm" data-approve="${esc(m.id)}">Approve</button>
                  <button class="btn btn-danger btn-sm" data-reject="${esc(m.id)}">Reject</button>
                </div>
              </div>`
                )
                .join('')
        }
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Publish Notice</h3></div>
        <form id="form-admin-notice">
          <div class="form-group"><label>Title *</label><input id="an-title" class="form-control" required /></div>
          <div class="form-group"><label>Category</label><input id="an-cat" class="form-control" value="Announcement" /></div>
          <div class="form-group"><label>Content *</label><textarea id="an-content" class="form-control" rows="3" required></textarea></div>
          <button type="submit" class="btn btn-primary">Publish Notice</button>
        </form>
      </div>
    </div>

    <div class="panel" style="margin-top:20px;">
      <div class="panel-header">
        <h3>Recent Audit Logs (${store.data.auditLogs.length})</h3>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>Actor</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            ${
              store.data.auditLogs.length === 0
                ? '<tr><td colspan="4" style="text-align:center;padding:20px;">No audit logs found.</td></tr>'
                : store.data.auditLogs
                    .slice(0, 50)
                    .map(
                      (log) => `
                  <tr>
                    <td>${esc(log.timestamp || log.created_at || '—')}</td>
                    <td><span class="badge-pill">${esc(log.action || '—')}</span></td>
                    <td>${esc(log.actor || '—')}</td>
                    <td>${esc(log.details || '—')}</td>
                  </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  main.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await api.updateVerification(btn.dataset.approve, 'verified', store.user.id);
      if (res.status === 'success') {
        showToast('Member approved!', 'success');
        await syncAllData();
        renderAdmin(main);
      } else {
        showToast(res.message || 'Error', 'error');
      }
    };
  });

  main.querySelectorAll('[data-reject]').forEach((btn) => {
    btn.onclick = async () => {
      const res = await api.updateVerification(btn.dataset.reject, 'rejected', store.user.id);
      if (res.status === 'success') {
        showToast('Member rejected.', 'info');
        await syncAllData();
        renderAdmin(main);
      } else {
        showToast(res.message || 'Error', 'error');
      }
    };
  });

  document.getElementById('form-admin-notice').onsubmit = async (e) => {
    e.preventDefault();
    const res = await api.publishNotice({
      title: document.getElementById('an-title').value.trim(),
      category: document.getElementById('an-cat').value.trim(),
      content: document.getElementById('an-content').value.trim(),
      created_by: store.user.id,
    });
    if (res.status === 'success') {
      showToast('Notice published!', 'success');
      await syncAllData();
      renderAdmin(main);
    } else {
      showToast(res.message || 'Failed to publish', 'error');
    }
  };
}

function renderApprovals(main) {
  const pending = store.data.members.filter((m) => {
    const isPending = (m.verification_status || '').toLowerCase() === 'pending';
    return isPending && matchesQuery(m, ['id', 'first_name', 'last_name', 'phone', 'city']);
  });

  main.innerHTML = `
    <div class="toolbar">
      <span class="badge-pill">Pending Approvals: ${pending.length}</span>
    </div>
    ${
      pending.length === 0
        ? '<div class="empty-state">No pending member registrations at the moment.</div>'
        : `<div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member ID</th>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>City / Native</th>
                  <th>Blood</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${pending
                  .map(
                    (m) => `
                  <tr>
                    <td><strong>${esc(m.id)}</strong></td>
                    <td>${esc(formatName(m))}</td>
                    <td>${esc(m.phone || '—')}</td>
                    <td>${esc(m.city || '—')} ${m.native_place ? `(${esc(m.native_place)})` : ''}</td>
                    <td>${esc(m.blood_group || '—')}</td>
                    <td>
                      <div style="display:flex;gap:8px;">
                        <button class="btn btn-primary btn-sm" data-approve="${esc(m.id)}">Approve</button>
                        <button class="btn btn-danger btn-sm" data-reject="${esc(m.id)}">Reject</button>
                      </div>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
    }
  `;

  main.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      const res = await api.updateVerification(btn.dataset.approve, 'verified', store.user?.id || 'SLPS-ADMIN-01');
      if (res.status === 'success') {
        showToast('Member approved!', 'success');
        await syncAllData();
        renderApprovals(main);
      } else {
        showToast(res.message || 'Approval failed', 'error');
        btn.disabled = false;
      }
    };
  });

  main.querySelectorAll('[data-reject]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      const res = await api.updateVerification(btn.dataset.reject, 'rejected', store.user?.id || 'SLPS-ADMIN-01');
      if (res.status === 'success') {
        showToast('Member rejected.', 'info');
        await syncAllData();
        renderApprovals(main);
      } else {
        showToast(res.message || 'Rejection failed', 'error');
        btn.disabled = false;
      }
    };
  });
}

function formatDobDMY(raw) {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[3].padStart(2, '0')}-${iso[2].padStart(2, '0')}-${iso[1]}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]}`;
  }
  const compact = s.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  return s;
}

function normalizeDobForSave(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const compact = s.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (compact) {
    return `${compact[3]}-${compact[2]}-${compact[1]}`;
  }
  return s;
}

function formatDateTimeDMY(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function renderSamajSocialFeed(main) {
  let platformFilter = 'all';

  const draw = () => {
    const allPosts = store.data.socialFeed || [];
    const posts = allPosts.filter((p) => {
      const plat = String(p.platform || '').toLowerCase();
      if (platformFilter !== 'all' && !plat.includes(platformFilter)) return false;
      return matchesQuery(p, ['title', 'caption', 'message', 'platform', 'author']);
    });

    main.innerHTML = `
      <div class="toolbar">
        <div class="social-pill-bar">
          <button type="button" class="social-pill-btn ${platformFilter === 'all' ? 'active' : ''}" data-sf-plat="all">All (${allPosts.length})</button>
          <button type="button" class="social-pill-btn ${platformFilter === 'instagram' ? 'active' : ''}" data-sf-plat="instagram">Instagram</button>
          <button type="button" class="social-pill-btn ${platformFilter === 'facebook' ? 'active' : ''}" data-sf-plat="facebook">Facebook</button>
        </div>
        ${
          isFullAdmin()
            ? '<button class="btn btn-secondary btn-sm" id="btn-sync-feed">↻ Sync Social Feed</button>'
            : ''
        }
      </div>
      ${
        posts.length === 0
          ? '<div class="empty-state">No social feed posts available yet.</div>'
          : `<div class="card-grid-3">
              ${posts
                .map((p) => {
                  const link = p.permalink_url || p.link_url || p.post_url || p.url || '';
                  const ts = formatDateTimeDMY(p.created_at || p.timestamp || p.created_time);
                  return `
                <div class="notice-card" ${link ? `data-sf-link="${esc(link)}"` : ''}>
                  <div class="entity-card-head">
                    <h4>${esc(p.title || p.platform || 'Community Post')}</h4>
                    <span class="badge-pill">${esc(p.platform || 'Social')}</span>
                  </div>
                  ${
                    p.media_url || p.image_url
                      ? `<img src="${esc(p.media_url || p.image_url)}" alt="Post media" style="width:100%;height:175px;object-fit:cover;border-radius:8px;" />`
                      : ''
                  }
                  <div class="entity-meta">
                    <p>${esc(p.caption || p.message || p.content || '')}</p>
                    <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;font-size:12px;">
                      <span>${esc(ts)}</span>
                      ${link ? '<span style="color:var(--primary);font-weight:600;">Open Post ↗</span>' : ''}
                    </div>
                  </div>
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    main.querySelectorAll('[data-sf-plat]').forEach((btn) => {
      btn.onclick = () => {
        platformFilter = btn.dataset.sfPlat;
        draw();
      };
    });

    main.querySelectorAll('[data-sf-link]').forEach((card) => {
      card.onclick = () => {
        const url = card.dataset.sfLink;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      };
    });

    const syncBtn = document.getElementById('btn-sync-feed');
    if (syncBtn) {
      syncBtn.onclick = async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = 'Syncing...';
        try {
          const res = await api.syncSocialFeed(store.user?.id || 'SLPS-ADMIN-01');
          if (res.status === 'success') {
            showToast('Social feed synced!', 'success');
            await syncAllData();
            draw();
          } else {
            showToast(res.message || 'Sync failed', 'error');
          }
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          syncBtn.disabled = false;
          syncBtn.textContent = '↻ Sync Social Feed';
        }
      };
    }
  };
  draw();
}

function renderSocialMedia(main) {
  if (!isFullAdmin()) {
    main.innerHTML = '<div class="empty-state">Admin privileges required to manage Social Media.</div>';
    return;
  }

  const adminId = store.user?.id || 'SLPS-ADMIN-01';
  let settingsCollapsed = false;
  let postToFb = true;
  let postToIg = false;
  let uploadedImgDataUrl = '';
  let zoomLevel = 1;
  let frameAspect = '16 / 9';

  main.innerHTML = `
    <div class="toolbar">
      <span class="entity-meta">Create &amp; publish community posts directly to Facebook and Instagram</span>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-settings-panel">
        ⚙️ Collapse Settings
      </button>
    </div>

    <div id="social-studio-layout" class="social-studio-layout">
      <!-- Left: Quick Post Generator & Publish -->
      <div class="panel">
        <div class="panel-header">
          <h3>✨ Quick Post Generator</h3>
        </div>

        <form id="form-publish-social">
          <div class="form-row">
            <div class="form-group">
              <label>Upload Photo</label>
              <input id="sm-file" class="form-control" type="file" accept="image/*" />
            </div>
            <div class="form-group">
              <label>Or Image URL</label>
              <input id="sm-media" class="form-control" type="url" placeholder="https://..." />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Frame Size</label>
              <select id="sm-frame-size" class="form-control">
                <option value="16 / 9" selected>16:9 (Widescreen)</option>
                <option value="4 / 3">4:3 (Standard)</option>
                <option value="1 / 1">1:1 (Square)</option>
                <option value="4 / 5">4:5 (Instagram Portrait)</option>
                <option value="auto">Auto (Original)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Zoom (<span id="sm-zoom-label">1.0x</span>)</label>
              <input id="sm-zoom" class="form-control" type="range" min="0.5" max="2.5" step="0.1" value="1" style="padding:6px 0;" />
            </div>
          </div>

          <div id="sm-preview-box" class="preview-frame-box" style="aspect-ratio:16 / 9;">
            <span class="entity-meta" id="sm-preview-placeholder">Image preview will appear here</span>
            <img id="sm-preview-img" class="hidden" alt="Preview" />
          </div>

          <div class="form-group">
            <label>Post Caption / Description *</label>
            <textarea id="sm-msg" class="form-control" rows="4" placeholder="Write your community post caption..." required></textarea>
          </div>

          <label style="font-size:13px;font-weight:600;display:block;margin-bottom:8px;">Publish To Social Media</label>
          <div class="platform-toggle-grid">
            <button type="button" id="btn-plat-fb" class="platform-toggle-btn selected">
              <span>📘</span><span>Facebook</span>
            </button>
            <button type="button" id="btn-plat-ig" class="platform-toggle-btn">
              <span>📸</span><span>Instagram</span>
            </button>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-sm-publish">Publish to Social Media</button>
        </form>
      </div>

      <!-- Right: Detachable / Collapsible Settings Panel -->
      <div id="social-settings-panel" class="panel">
        <div class="panel-header">
          <h3>🔧 Social Settings</h3>
          <span class="badge-pill">Meta API</span>
        </div>
        <form id="form-social-settings">
          <div class="form-group">
            <label>Facebook Page ID</label>
            <input id="ss-fb-id" class="form-control" placeholder="Loading..." />
          </div>
          <div class="form-group">
            <label>Instagram Business ID</label>
            <input id="ss-ig-id" class="form-control" placeholder="Loading..." />
          </div>
          <div class="form-group">
            <label>Page / System User Token</label>
            <input id="ss-token" class="form-control" type="password" placeholder="Leave blank to keep existing token" />
          </div>
          <div class="form-group">
            <label>Public Facebook Page URL</label>
            <input id="ss-fb-url" class="form-control" type="url" placeholder="https://facebook.com/..." />
          </div>
          <div class="form-group">
            <label>Instagram Handle</label>
            <input id="ss-ig-handle" class="form-control" placeholder="@slpsvapi" />
          </div>

          <div class="toggle-row">
            <span>Auto-post new Notices to FB &amp; IG</span>
            <label class="switch">
              <input type="checkbox" id="ss-auto-notices" />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="toggle-row">
            <span>Auto-post new Events to FB &amp; IG</span>
            <label class="switch">
              <input type="checkbox" id="ss-auto-events" />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="entity-meta" id="ss-last-synced" style="margin:10px 0 14px;">
            Last Synced: —
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <button type="submit" class="btn btn-primary" id="btn-ss-save">Save</button>
            <button type="button" class="btn btn-secondary" id="btn-ss-sync">↻ Sync</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const updatePreview = () => {
    const box = document.getElementById('sm-preview-box');
    const img = document.getElementById('sm-preview-img');
    const ph = document.getElementById('sm-preview-placeholder');
    const src = uploadedImgDataUrl || document.getElementById('sm-media').value.trim();
    if (box) {
      box.style.aspectRatio = frameAspect === 'auto' ? 'auto' : frameAspect;
    }
    if (src) {
      img.src = src;
      img.classList.remove('hidden');
      img.style.transform = `scale(${zoomLevel})`;
      ph.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      ph.classList.remove('hidden');
    }
  };

  document.getElementById('sm-file').onchange = (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      uploadedImgDataUrl = String(reader.result || '');
      updatePreview();
    };
    reader.readAsDataURL(file);
  };
  document.getElementById('sm-media').oninput = () => {
    uploadedImgDataUrl = '';
    updatePreview();
  };
  document.getElementById('sm-frame-size').onchange = (e) => {
    frameAspect = e.target.value;
    updatePreview();
  };
  document.getElementById('sm-zoom').oninput = (e) => {
    zoomLevel = Number(e.target.value || 1);
    document.getElementById('sm-zoom-label').textContent = `${zoomLevel.toFixed(1)}x`;
    updatePreview();
  };

  const fbBtn = document.getElementById('btn-plat-fb');
  const igBtn = document.getElementById('btn-plat-ig');
  fbBtn.onclick = () => {
    postToFb = !postToFb;
    fbBtn.classList.toggle('selected', postToFb);
  };
  igBtn.onclick = () => {
    postToIg = !postToIg;
    igBtn.classList.toggle('selected', postToIg);
  };

  document.getElementById('btn-toggle-settings-panel').onclick = () => {
    settingsCollapsed = !settingsCollapsed;
    document.getElementById('social-settings-panel').classList.toggle('hidden', settingsCollapsed);
    document.getElementById('social-studio-layout').classList.toggle('collapsed', settingsCollapsed);
    document.getElementById('btn-toggle-settings-panel').textContent = settingsCollapsed
      ? '⚙️ Open Settings'
      : '⚙️ Collapse Settings';
  };

  const loadSettings = () => {
    api
      .getSocialSettings(adminId)
      .then((res) => {
        const s = res?.data || {};
        document.getElementById('ss-fb-id').value = s.fb_page_id || '';
        document.getElementById('ss-ig-id').value = s.ig_account_id || '';
        document.getElementById('ss-token').placeholder = s.has_token
          ? `Saved (${s.token_preview || '••••'}) — enter new to replace`
          : 'Enter Page / System User Token';
        document.getElementById('ss-fb-url').value = s.fb_page_url || '';
        document.getElementById('ss-ig-handle').value = s.ig_handle || '';
        document.getElementById('ss-auto-notices').checked = Boolean(s.autopost_notices);
        document.getElementById('ss-auto-events').checked = Boolean(s.autopost_events);
        document.getElementById('ss-last-synced').textContent =
          'Last Synced: ' + formatDateTimeDMY(s.last_sync_at);
      })
      .catch(() => {
        showToast('Could not load social settings', 'error');
      });
  };
  loadSettings();

  document.getElementById('form-social-settings').onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('btn-ss-save');
    saveBtn.disabled = true;
    try {
      const res = await api.saveSocialSettings({
        admin_id: adminId,
        fb_page_id: document.getElementById('ss-fb-id').value.trim(),
        ig_account_id: document.getElementById('ss-ig-id').value.trim(),
        page_access_token: document.getElementById('ss-token').value.trim(),
        fb_page_url: document.getElementById('ss-fb-url').value.trim(),
        ig_handle: document.getElementById('ss-ig-handle').value.trim(),
        autopost_notices: document.getElementById('ss-auto-notices').checked,
        autopost_events: document.getElementById('ss-auto-events').checked,
      });
      if (res.status === 'success') {
        showToast('Social settings saved!', 'success');
        document.getElementById('ss-token').value = '';
        loadSettings();
      } else {
        showToast(res.message || 'Save failed', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  };

  document.getElementById('btn-ss-sync').onclick = async () => {
    const syncBtn = document.getElementById('btn-ss-sync');
    syncBtn.disabled = true;
    syncBtn.textContent = 'Syncing...';
    try {
      const res = await api.syncSocialFeed(adminId);
      if (res.status === 'success') {
        showToast('Synced with Facebook & Instagram!', 'success');
        await syncAllData();
        loadSettings();
      } else {
        showToast(res.message || 'Sync failed', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      syncBtn.disabled = false;
      syncBtn.textContent = '↻ Sync';
    }
  };

  document.getElementById('form-publish-social').onsubmit = async (e) => {
    e.preventDefault();
    if (!postToFb && !postToIg) {
      showToast('Select at least one platform (Facebook or Instagram).', 'error');
      return;
    }
    const btn = document.getElementById('btn-sm-publish');
    btn.disabled = true;
    btn.textContent = 'Publishing...';
    try {
      const res = await api.publishToSocial({
        admin_id: adminId,
        message: document.getElementById('sm-msg').value.trim(),
        image_url: uploadedImgDataUrl || document.getElementById('sm-media').value.trim(),
        post_to_facebook: postToFb,
        post_to_instagram: postToIg,
      });
      if (res.status === 'success') {
        showToast('Published to selected social channels!', 'success');
        e.target.reset();
        uploadedImgDataUrl = '';
        zoomLevel = 1;
        updatePreview();
        await syncAllData();
      } else {
        showToast(res.message || 'Publish failed', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Publish to Social Media';
    }
  };
}

function renderManageAds(main) {
  let activeTab = 'all';
  const adminId = store.user?.id || 'SLPS-ADMIN-01';

  const draw = () => {
    const allAds = store.data.ads || [];
    const ads = allAds.filter((a) => {
      const isAct = a.is_active !== false && a.is_active !== 0;
      if (activeTab === 'active' && !isAct) return false;
      if (activeTab === 'inactive' && isAct) return false;
      return matchesQuery(a, ['id', 'title', 'subtitle', 'sponsor_name', 'cta_label', 'action_url']);
    });

    const activeCount = allAds.filter((a) => a.is_active !== false && a.is_active !== 0).length;
    const inactiveCount = allAds.length - activeCount;

    main.innerHTML = `
      <div class="toolbar">
        <div class="member-filter-tabs" style="margin-bottom:0;">
          <button type="button" class="filter-tab ${activeTab === 'all' ? 'active' : ''}" data-ad-tab="all">All (${allAds.length})</button>
          <button type="button" class="filter-tab ${activeTab === 'active' ? 'active' : ''}" data-ad-tab="active">Active (${activeCount})</button>
          <button type="button" class="filter-tab ${activeTab === 'inactive' ? 'active' : ''}" data-ad-tab="inactive">Inactive (${inactiveCount})</button>
        </div>
        ${isFullAdmin() ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-ad">+ Add Advertisement</button>' : ''}
      </div>
      ${
        ads.length === 0
          ? '<div class="empty-state">No advertisements configured yet.</div>'
          : `<div class="card-grid-3">
              ${ads
                .map((ad) => {
                  const isAct = ad.is_active !== false && ad.is_active !== 0;
                  const mediaSrc = ad.media_url || ad.image_url || '';
                  const isVideo = (ad.media_type || 'image').toLowerCase() === 'video';
                  return `
                <div class="entity-card">
                  <div class="entity-card-head">
                    <div>
                      <h4>${esc(ad.title || 'Advertisement')}</h4>
                      <div class="entity-meta">${esc(ad.sponsor_name || 'Sponsored')}</div>
                    </div>
                    <span class="badge-pill ${isAct ? 'badge-success' : 'badge-warning'}">${isAct ? 'Active' : 'Inactive'}</span>
                  </div>
                  ${
                    mediaSrc
                      ? isVideo
                        ? `<video src="${esc(mediaSrc)}" controls style="width:100%;aspect-ratio:16 / 9;object-fit:cover;border-radius:8px;background:#000;"></video>`
                        : `<img src="${esc(mediaSrc)}" alt="${esc(ad.title)}" style="width:100%;aspect-ratio:16 / 9;object-fit:cover;border-radius:8px;" />`
                      : ''
                  }
                  <div class="entity-meta">
                    ${ad.subtitle ? `<p>${esc(ad.subtitle)}</p>` : ''}
                    ${ad.cta_label ? `<div>CTA: <strong>${esc(ad.cta_label)}</strong></div>` : ''}
                    ${ad.duration_seconds ? `<div>Duration: ${esc(ad.duration_seconds)}s</div>` : ''}
                    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:6px;">
                      ${ad.action_url ? `<a href="${esc(ad.action_url)}" target="_blank" rel="noopener noreferrer">Website ↗</a>` : ''}
                      ${ad.instagram_url ? `<a href="${esc(ad.instagram_url)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>` : ''}
                      ${ad.facebook_url ? `<a href="${esc(ad.facebook_url)}" target="_blank" rel="noopener noreferrer">Facebook ↗</a>` : ''}
                    </div>
                  </div>
                  ${
                    isFullAdmin()
                      ? `<div class="entity-actions">
                          <button type="button" class="member-act-btn" data-toggle-ad="${esc(ad.id)}">${isAct ? 'Pause' : 'Activate'}</button>
                          <button type="button" class="member-act-btn" data-edit-ad="${esc(ad.id)}">Edit</button>
                          <button type="button" class="member-act-btn danger" data-del-ad="${esc(ad.id)}">Delete</button>
                        </div>`
                      : ''
                  }
                </div>`;
                })
                .join('')}
            </div>`
      }
    `;

    main.querySelectorAll('[data-ad-tab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.adTab;
        draw();
      };
    });

    const openAdModal = (existing) => {
      const isEdit = Boolean(existing);
      const curType = (existing?.media_type || 'image').toLowerCase();
      const curMedia = existing?.media_url || existing?.image_url || '';
      const curActive = existing ? (existing.is_active !== false && existing.is_active !== 0) : true;
      let uploadedMediaDataUrl = '';

      openModal(
        isEdit ? `Edit Advertisement — ${existing.title || existing.id}` : 'Add Advertisement',
        `
        <form id="form-ad-upsert">
          <div class="form-row">
            <div class="form-group"><label>Title *</label><input id="ad-title" class="form-control" value="${esc(existing?.title || '')}" required /></div>
            <div class="form-group"><label>Sponsor Name</label><input id="ad-sponsor" class="form-control" value="${esc(existing?.sponsor_name || 'Sponsored')}" /></div>
          </div>
          <div class="form-group"><label>Subtitle / Description</label><textarea id="ad-sub" class="form-control" rows="2">${esc(existing?.subtitle || '')}</textarea></div>
          <div class="form-row">
            <div class="form-group">
              <label>Media Type</label>
              <select id="ad-mtype" class="form-control">
                <option value="image" ${curType === 'image' ? 'selected' : ''}>Image</option>
                <option value="video" ${curType === 'video' ? 'selected' : ''}>Video</option>
              </select>
            </div>
            <div class="form-group"><label>Duration (seconds)</label><input id="ad-dur" class="form-control" type="number" min="1" placeholder="e.g. 5" value="${esc(existing?.duration_seconds || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Media URL *</label><input id="ad-murl" class="form-control" type="url" placeholder="https://..." value="${esc(curMedia)}" /></div>
            <div class="form-group"><label>Or Upload Image / Video</label><input id="ad-mfile" class="form-control" type="file" accept="image/*,video/*" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>CTA Button Label</label><input id="ad-cta" class="form-control" placeholder="e.g. Learn More" value="${esc(existing?.cta_label || '')}" /></div>
            <div class="form-group"><label>Action / Website URL</label><input id="ad-action" class="form-control" type="url" placeholder="https://..." value="${esc(existing?.action_url || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Instagram URL</label><input id="ad-ig" class="form-control" type="url" placeholder="https://instagram.com/..." value="${esc(existing?.instagram_url || '')}" /></div>
            <div class="form-group"><label>Facebook URL</label><input id="ad-fb" class="form-control" type="url" placeholder="https://facebook.com/..." value="${esc(existing?.facebook_url || '')}" /></div>
          </div>
          <div class="toggle-row">
            <span>Advertisement Active</span>
            <label class="switch">
              <input type="checkbox" id="ad-active" ${curActive ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btn-ad-save">${isEdit ? 'Update Advertisement' : 'Publish Advertisement'}</button>
        </form>`
      );

      document.getElementById('ad-mfile').onchange = (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => (uploadedMediaDataUrl = String(r.result || ''));
        r.readAsDataURL(file);
      };

      document.getElementById('form-ad-upsert').onsubmit = async (e) => {
        e.preventDefault();
        const mediaVal = uploadedMediaDataUrl || document.getElementById('ad-murl').value.trim();
        if (!mediaVal) {
          showToast('Please enter a Media URL or upload a file.', 'error');
          return;
        }
        const durRaw = document.getElementById('ad-dur').value.trim();
        const saveBtn = document.getElementById('btn-ad-save');
        saveBtn.disabled = true;
        try {
          const res = await api.upsertAd({
            id: existing?.id || undefined,
            admin_id: adminId,
            title: document.getElementById('ad-title').value.trim(),
            subtitle: document.getElementById('ad-sub').value.trim(),
            sponsor_name: document.getElementById('ad-sponsor').value.trim() || 'Sponsored',
            media_type: document.getElementById('ad-mtype').value,
            media_url: mediaVal,
            cta_label: document.getElementById('ad-cta').value.trim(),
            action_url: document.getElementById('ad-action').value.trim(),
            instagram_url: document.getElementById('ad-ig').value.trim(),
            facebook_url: document.getElementById('ad-fb').value.trim(),
            duration_seconds: durRaw ? Number(durRaw) : null,
            is_active: document.getElementById('ad-active').checked,
          });
          if (res.status === 'success') {
            showToast(isEdit ? 'Advertisement updated!' : 'Advertisement saved!', 'success');
            closeModal();
            await syncAllData();
            draw();
          } else {
            showToast(res.message || 'Failed to save advertisement', 'error');
          }
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          saveBtn.disabled = false;
        }
      };
    };

    document.getElementById('btn-add-ad')?.addEventListener('click', () => openAdModal(null));

    main.querySelectorAll('[data-edit-ad]').forEach((btn) => {
      btn.onclick = () => {
        const ad = allAds.find((x) => x.id === btn.dataset.editAd);
        if (ad) openAdModal(ad);
      };
    });

    main.querySelectorAll('[data-toggle-ad]').forEach((btn) => {
      btn.onclick = async () => {
        const ad = allAds.find((x) => x.id === btn.dataset.toggleAd);
        if (!ad) return;
        const nextActive = !(ad.is_active !== false && ad.is_active !== 0);
        const res = await api.upsertAd({
          ...ad,
          admin_id: adminId,
          media_url: ad.media_url || ad.image_url || '',
          is_active: nextActive,
        });
        if (res.status === 'success') {
          showToast(nextActive ? 'Ad activated!' : 'Ad paused.', 'info');
          await syncAllData();
          draw();
        } else {
          showToast(res.message || 'Update failed', 'error');
        }
      };
    });

    main.querySelectorAll('[data-del-ad]').forEach((btn) => {
      btn.onclick = () => {
        const adId = btn.dataset.delAd;
        confirmDeleteModal(
          'Delete Advertisement',
          'Are you sure you want to delete this advertisement?',
          async () => {
            const res = await api.deleteAd(adId, adminId);
            if (res.status === 'success') {
              showToast('Advertisement deleted.', 'info');
              await syncAllData();
              draw();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };
  draw();
}

function renderNotifier(main) {
  const isChief = (store.user?.role || '').toLowerCase() === 'chief_admin';
  if (!isChief) {
    main.innerHTML = `
      <div class="panel" style="padding:24px;text-align:center;">
        <p style="color:var(--muted);font-weight:600;">Access Restricted: Only Chief Admin can access Notifier.</p>
      </div>
    `;
    return;
  }

  const actorId = store.user?.id || 'SLPS-ADMIN-01';
  const audienceLabels = {
    all: 'All Members',
    member: 'Members Only',
    committee: 'Committee Members',
    admin_only: 'Admins Only',
  };

  let templates = [];
  let loading = true;
  let editingId = null;
  let draftTitle = '';
  let draftBody = '';
  let draftRole = 'all';

  const loadTemplates = async () => {
    loading = true;
    draw();
    try {
      const res = await api.getCustomNotifications(actorId);
      if (res.status === 'success' && Array.isArray(res.data)) {
        templates = res.data;
      } else if (res.message) {
        showToast(res.message, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Failed to load custom notifications', 'error');
    } finally {
      loading = false;
      draw();
    }
  };

  const draw = () => {
    main.innerHTML = `
      <div class="panel" style="padding:20px;margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">${editingId ? 'Edit Saved Notification' : 'New Custom Notification'}</h3>
            <p style="margin:4px 0 0;color:var(--muted);font-size:12.5px;">Save a message to send immediately and repeat anytime.</p>
          </div>
          ${editingId ? '<button type="button" id="btn-notifier-new" class="btn btn-secondary btn-sm">+ New Message</button>' : ''}
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-title">Notification Title *</label>
          <input type="text" id="notifier-title" class="form-control" placeholder="e.g. Membership ID Support" value="${esc(draftTitle)}" />
        </div>

        <div class="form-group" style="margin-bottom:10px;">
          <label for="notifier-body">Notification Message *</label>
          <textarea id="notifier-body" class="form-control" rows="3" placeholder="e.g. Su tame haji membership ID ma problem ave che? Hamna admin ne contact karo.">${esc(draftBody)}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:14px;max-width:260px;">
          <label for="notifier-role">Send To</label>
          <select id="notifier-role" class="form-control">
            ${Object.entries(audienceLabels).map(([val, label]) => `<option value="${val}" ${draftRole === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-notifier-save-send" class="btn btn-primary btn-sm">Save &amp; Send Now</button>
          <button type="button" id="btn-notifier-save-only" class="btn btn-secondary btn-sm">Save Only</button>
        </div>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Saved Messages (${templates.length})</h3>
          <button type="button" id="btn-notifier-refresh" class="btn btn-secondary btn-sm">↻ Refresh</button>
        </div>

        ${loading
          ? '<p style="color:var(--muted);padding:16px 0;">Loading saved notifications...</p>'
          : templates.length === 0
            ? '<p style="color:var(--muted);padding:16px 0;">No saved custom notifications yet. Create one above and click "Save & Send Now".</p>'
            : templates.map((item) => {
                const roleLabel = audienceLabels[item.target_role] || 'All Members';
                const sentCount = Number(item.sent_count || 0);
                const lastDate = item.last_sent_at ? String(item.last_sent_at).split('T')[0] : '';
                return `
                  <div style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                      <div style="flex:1;">
                        <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${esc(item.title || '')}</div>
                        <div style="font-size:13px;color:var(--muted);white-space:pre-wrap;line-height:1.4;">${esc(item.body || '')}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-repeat-notif="${esc(item.id)}">Repeat / Send</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-notif="${esc(item.id)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-del-notif="${esc(item.id)}" style="color:var(--danger,#dc2626);">Delete</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:10px;font-size:11.5px;color:var(--muted);">
                      <span>Audience: <strong>${esc(roleLabel)}</strong></span>
                      <span>•</span>
                      <span>Sent <strong>${sentCount}×</strong>${lastDate ? ` (Last: ${esc(lastDate)})` : ''}</span>
                    </div>
                  </div>
                `;
              }).join('')}
      </div>
    `;

    const titleEl = document.getElementById('notifier-title');
    const bodyEl = document.getElementById('notifier-body');
    const roleEl = document.getElementById('notifier-role');

    titleEl?.addEventListener('input', (e) => { draftTitle = e.target.value; });
    bodyEl?.addEventListener('input', (e) => { draftBody = e.target.value; });
    roleEl?.addEventListener('change', (e) => { draftRole = e.target.value; });

    document.getElementById('btn-notifier-new')?.addEventListener('click', () => {
      editingId = null;
      draftTitle = '';
      draftBody = '';
      draftRole = 'all';
      draw();
    });

    document.getElementById('btn-notifier-refresh')?.addEventListener('click', loadTemplates);

    const handleSave = async (sendNow) => {
      const title = (titleEl?.value || '').trim();
      const body = (bodyEl?.value || '').trim();
      const targetRole = roleEl?.value || 'all';
      if (!title || !body) {
        showToast('Please enter both Notification Title and Message.', 'error');
        return;
      }
      const btnId = sendNow ? 'btn-notifier-save-send' : 'btn-notifier-save-only';
      const btn = document.getElementById(btnId);
      if (btn) btn.disabled = true;
      try {
        const res = await api.saveCustomNotification({
          actor_id: actorId,
          id: editingId || '',
          title,
          body,
          target_role: targetRole,
          send_now: sendNow,
        });
        if (res.status === 'success') {
          showToast(res.message || (sendNow ? 'Notification saved and sent!' : 'Template saved.'), 'success');
          editingId = null;
          draftTitle = '';
          draftBody = '';
          draftRole = 'all';
          await loadTemplates();
        } else {
          showToast(res.message || 'Failed to save notification.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'Failed to save notification.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    document.getElementById('btn-notifier-save-send')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-notifier-save-only')?.addEventListener('click', () => handleSave(false));

    main.querySelectorAll('[data-repeat-notif]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.repeatNotif;
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await api.sendCustomNotification({ actor_id: actorId, id });
          if (res.status === 'success') {
            showToast(res.message || 'Notification sent!', 'success');
            await loadTemplates();
          } else {
            showToast(res.message || 'Send failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Send failed', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Repeat / Send';
        }
      };
    });

    main.querySelectorAll('[data-edit-notif]').forEach((btn) => {
      btn.onclick = () => {
        const item = templates.find((x) => x.id === btn.dataset.editNotif);
        if (!item) return;
        editingId = item.id;
        draftTitle = item.title || '';
        draftBody = item.body || '';
        draftRole = item.target_role || 'all';
        draw();
      };
    });

    main.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delNotif;
        confirmDeleteModal(
          'Delete Notification Template',
          'Are you sure you want to delete this saved notification?',
          async () => {
            const res = await api.deleteCustomNotification({ actor_id: actorId, id });
            if (res.status === 'success') {
              if (editingId === id) {
                editingId = null;
                draftTitle = '';
                draftBody = '';
                draftRole = 'all';
              }
              showToast('Notification template deleted.', 'info');
              await loadTemplates();
            } else {
              showToast(res.message || 'Delete failed', 'error');
            }
          }
        );
      };
    });
  };

  loadTemplates();
}
