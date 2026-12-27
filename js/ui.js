/**
 * Shared UI utilities: HTML escaping, Toasts, Modals, CSV export
 */

export function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3600);
}

export function openModal(title, bodyHtml) {
  const backdrop = document.getElementById('modal-backdrop');
  const content = document.getElementById('modal-content');
  if (!backdrop || !content) return;

  content.innerHTML = `
    <div class="modal-header">
      <h3>${esc(title)}</h3>
      <button type="button" class="icon-btn" id="btn-modal-close" title="Close">✕</button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
  `;
  backdrop.classList.remove('hidden');

  const closeBtn = document.getElementById('btn-modal-close');
  if (closeBtn) closeBtn.onclick = closeModal;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeModal();
  };
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) backdrop.classList.add('hidden');
}

export function confirmDeleteModal(title, message, onConfirm) {
  openModal(
    title || 'Confirm Delete',
    `
    <div style="display:grid;gap:16px;">
      <div style="display:flex;align-items:flex-start;gap:12px;padding:14px;border-radius:10px;background:var(--danger-soft);border:1px solid rgba(220,38,38,0.28);">
        <span style="font-size:22px;line-height:1;">⚠️</span>
        <div style="font-size:14px;line-height:1.5;color:var(--ink);">
          ${esc(message)}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn-secondary" id="btn-del-cancel">Cancel</button>
        <button type="button" class="btn btn-danger" id="btn-del-confirm">Yes, Delete</button>
      </div>
    </div>
    `
  );
  document.getElementById('btn-del-cancel').onclick = closeModal;
  const confirmBtn = document.getElementById('btn-del-confirm');
  confirmBtn.onclick = async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting...';
    try {
      await onConfirm();
      closeModal();
    } catch (err) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Yes, Delete';
      showToast(err?.message || 'Delete failed', 'error');
    }
  };
}

export function formatName(m) {
  if (!m) return 'Member';
  return [m.first_name, m.middle_name, m.last_name]
    .filter((x) => x && String(x).trim() !== '')
    .join(' ') || 'Member';
}

export function getInitials(name) {
  const parts = String(name || 'SL').trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return String(name || 'SL').slice(0, 2).toUpperCase();
}

export function downloadCsv(filename, rows, headers) {
  const escapeCsv = (val) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const lines = [headers.map((h) => escapeCsv(h.label)).join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => escapeCsv(row[h.key])).join(','));
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
