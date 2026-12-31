/**
 * SLPS Hostinger PHP + MySQL REST API Client
 * Connects directly to the live backend used by the mobile app.
 */

const DEFAULT_API_URL =
  'https://supple-lawngreen-wombat-02.hostingersite.com/slps_api/api.php';

export function getApiUrl() {
  return (
    window.SLPS_API_URL ||
    localStorage.getItem('slps_api_url') ||
    DEFAULT_API_URL
  );
}

async function getJson(action, params = {}) {
  const url = new URL(getApiUrl());
  url.searchParams.set('action', action);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url.toString(), { method: 'GET' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while calling ${action}`);
  }
  return response.json();
}

async function postJson(action, payload = {}) {
  const response = await fetch(getApiUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while calling ${action}`);
  }
  return response.json();
}

export const api = {
  ping: () => getJson('ping'),
  getKPIs: () => getJson('getKPIs'),
  getMembers: () => getJson('getMembers'),
  getMember: (params) => getJson('getMember', params),
  getFamilyMembers: (headMemberId) =>
    getJson('getFamilyMembers', { head_member_id: headMemberId }),
  getEvents: () => getJson('getEvents'),
  getNotices: () => getJson('getNotices'),
  getBusinesses: () => getJson('getBusinesses'),
  getJobs: () => getJson('getJobs'),
  getMatrimonial: () => getJson('getMatrimonial'),
  getTrustees: () => getJson('getTrustees'),
  getAds: () => getJson('getAds'),
  getSocialFeed: () => getJson('getSocialFeed'),
  getAppVersion: () => getJson('getAppVersion'),
  getTermsPolicy: () => getJson('getTermsPolicy'),
  saveTermsPolicy: (data) => postJson('saveTermsPolicy', data),
  getAuditLogs: (adminId) => getJson('getAuditLogs', { admin_id: adminId }),
  getUserActivityStats: (actorId, days = 30) => getJson('getUserActivityStats', { actor_id: actorId, days }),
  appendAuditLog: (data) => postJson('appendAuditLog', data),
  publishAppUpdate: (data) => postJson('publishAppUpdate', data),
  updateChiefAdminCredentials: (data) => postJson('updateChiefAdminCredentials', data),
  getCustomNotifications: (actorId) => getJson('getCustomNotifications', { actor_id: actorId }),
  saveCustomNotification: (data) => postJson('saveCustomNotification', data),
  sendCustomNotification: (data) => postJson('sendCustomNotification', data),
  deleteCustomNotification: (data) => postJson('deleteCustomNotification', data),

  // Auth
  loginWithPassword: (phone, password) =>
    postJson('loginWithPassword', { phone, password }),
  verifyChiefAdminLogin: (username, password) =>
    postJson('verifyChiefAdminLogin', { username, password }),
  loginFamilyMember: (familyId, password) =>
    postJson('loginFamilyMember', { family_id: familyId, password }),
  sendOtp: (phone) => postJson('sendOtp', { phone }),
  verifyOtp: (phone, otp) => postJson('verifyOtp', { phone, otp }),
  registerMember: (data) => postJson('registerMember', data),
  changePassword: (phone, currentPassword, newPassword) =>
    postJson('changePassword', {
      phone,
      current_password: currentPassword,
      new_password: newPassword,
    }),

  // Mutations
  updateMember: (data) => postJson('updateMember', data),
  updateVerification: (memberId, status, adminId) =>
    postJson('updateVerification', {
      member_id: memberId,
      verification_status: status,
      admin_id: adminId,
    }),
  updateRole: (memberId, role, adminId) =>
    postJson('updateRole', {
      member_id: memberId,
      role,
      admin_id: adminId,
    }),
  resetMemberPassword: (memberId, adminId) =>
    postJson('resetMemberPassword', {
      member_id: memberId,
      admin_id: adminId,
    }),
  deleteMember: (memberId, adminId) =>
    postJson('deleteMember', {
      member_id: memberId,
      admin_id: adminId,
    }),
  upsertBusiness: (data) => postJson('upsertBusiness', data),
  deleteBusiness: (id, adminId) => postJson('deleteBusiness', { id, admin_id: adminId }),
  upsertJob: (data) => postJson('upsertJob', data),
  deleteJob: (id, adminId) => postJson('deleteJob', { id, admin_id: adminId }),
  upsertMatrimonial: (data) => postJson('upsertMatrimonial', data),
  deleteMatrimonial: (id, adminId) => postJson('deleteMatrimonial', { id, admin_id: adminId }),
  upsertTrustee: (data) => postJson('upsertTrustee', data),
  upsertFamilyMember: (data) => postJson('upsertFamilyMember', data),
  deleteFamilyMember: (id) => postJson('deleteFamilyMember', { id }),
  publishNotice: (data) => postJson('publishNotice', data),
  updateNotice: (data) => postJson('updateNotice', data),
  deleteNotice: (noticeId, adminId) =>
    postJson('deleteNotice', { notice_id: noticeId, admin_id: adminId }),
  createEvent: (data) => postJson('createEvent', data),
  updateEvent: (data) => postJson('updateEvent', data),
  deleteEvent: (eventId, adminId) =>
    postJson('deleteEvent', { event_id: eventId, admin_id: adminId }),
  markAttendance: (data) => postJson('markAttendance', data),
  upsertAd: (data) => postJson('upsertAd', data),
  deleteAd: (id, adminId) => postJson('deleteAd', { id, admin_id: adminId }),
  getSocialSettings: (adminId) => postJson('getSocialSettings', { admin_id: adminId }),
  saveSocialSettings: (data) => postJson('saveSocialSettings', data),
  syncSocialFeed: (adminId) => postJson('syncSocialFeed', { admin_id: adminId }),
  publishToSocial: (data) => postJson('publishToSocial', data),
};
