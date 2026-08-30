/**
 * ReliefPulse - Streamlined Need Detail & Regular Updates View (v3.0)
 * Clean, lightweight presentation focused on Title, Description, Map Location, and Regular Field Updates.
 */

const NeedDetail = {
  modal: null,
  currentNeedId: null,
  currentNeedData: null,

  init() {
    this.modal = document.getElementById('needDetailModal');

    // Close buttons
    const btnClose = document.getElementById('btnCloseDetailModal');
    if (btnClose) btnClose.addEventListener('click', () => this.close());

    // Share link
    const btnShare = document.getElementById('btnShareNeed');
    if (btnShare) btnShare.addEventListener('click', () => this.handleShare());

    // Field Update / Comment Form Submission
    const commentForm = document.getElementById('commentForm');
    if (commentForm) {
      commentForm.addEventListener('submit', (e) => this.handleCommentSubmit(e));
    }

    // Admin Quick Status Save
    const btnSaveAdmin = document.getElementById('btnSaveAdminUpdate');
    if (btnSaveAdmin) {
      btnSaveAdmin.addEventListener('click', () => this.handleAdminStatusUpdate());
    }
  },

  async open(needId) {
    this.currentNeedId = needId;
    if (!this.modal) return;
    this.modal.classList.remove('hidden');

    await this.render();
  },

  close() {
    if (this.modal) this.modal.classList.add('hidden');
    this.currentNeedId = null;
    this.currentNeedData = null;
  },

  async render() {
    if (!this.currentNeedId) return;

    const need = await Store.getNeed(this.currentNeedId);
    if (!need) {
      Toast.error('Need assessment not found or removed.');
      this.close();
      return;
    }

    this.currentNeedData = need;
    const isAdmin = window.App ? window.App.isAdminMode : false;

    // 1. Header Rendering
    const headerEl = document.getElementById('detailHeader');
    const urgencyClass = (need.urgency || 'HIGH').toLowerCase();
    const statusClass = (need.status || 'OPEN').toLowerCase();

    headerEl.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
          <span class="urgency-badge ${urgencyClass}">${need.urgency}</span>
          <span class="status-badge ${statusClass}">${(need.status || 'OPEN').replace('_', ' ')}</span>
          <span class="category-tag">${this.formatCategoryName(need.category)}</span>
          <span class="ref-code">${need.reference_code || ('REQ-' + need.id)}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <button type="button" class="btn-sm-outline" style="color: #60a5fa; border-color: rgba(59,130,246,0.4); background: rgba(59,130,246,0.1); cursor: pointer;" onclick="NeedDetail.handleEditClick(${need.id});">
            <i data-lucide="edit-3"></i> Edit Details & Map
          </button>
          <button class="modal-close-btn" onclick="NeedDetail.close()"><i data-lucide="x"></i></button>
        </div>
      </div>
      <h2 style="font-size: 1.25rem; margin-top: 0.4rem; line-height: 1.35; color: var(--text-primary);">${this.escapeHtml(need.title)}</h2>
      <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 2px;">
        Reported ${this.formatTimeAgo(need.created_at)} • Assessment #${need.id}
      </div>
    `;

    // 2. Description
    const descEl = document.getElementById('detailDescriptionText');
    if (descEl) {
      descEl.textContent = need.description || need.title;
    }

    // 3. Location & Mini Map
    const precisionBadge = document.getElementById('detailPrecisionBadge');
    const addressText = document.getElementById('detailAddressText');
    const coordsText = document.getElementById('detailCoordsText');
    const mapsLink = document.getElementById('detailExternalMapsLink');

    const latParsed = parseFloat(need.latitude);
    const lngParsed = parseFloat(need.longitude);
    const hasCoords = need.latitude && need.longitude && !isNaN(latParsed) && !isNaN(lngParsed) && !(latParsed === 0 && lngParsed === 0) && Math.abs(latParsed) > 0.001;

    if (addressText) addressText.textContent = need.location_address || 'Address pending confirmation';

    if (!hasCoords) {
      if (precisionBadge) {
        precisionBadge.textContent = '📍 Text Location (Unpinned)';
        precisionBadge.style.color = '#94a3b8';
      }
      if (coordsText) coordsText.textContent = 'GPS: Unpinned';
      if (mapsLink) mapsLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(need.location_address || 'Bidur Nuwakot')}`;
      MapEngine.initDetailMiniMap('detailMiniMap', null, null);
    } else {
      if (precisionBadge) {
        precisionBadge.textContent = '📍 Pinned Map Location';
        precisionBadge.style.color = '#38bdf8';
      }
      if (coordsText) coordsText.textContent = `${latParsed.toFixed(4)}, ${lngParsed.toFixed(4)}`;
      if (mapsLink) mapsLink.href = `https://www.google.com/maps/search/?api=1&query=${latParsed},${lngParsed}`;
      MapEngine.initDetailMiniMap('detailMiniMap', latParsed, lngParsed, need.location_precision);
    }

    // 4. Contact Information
    const contactSection = document.getElementById('detailContactSection');
    const contactCard = document.getElementById('detailContactCard');
    if (contactCard && contactSection) {
      if (need.contact_name || need.contact_phone) {
        contactSection.classList.remove('hidden');
        contactCard.innerHTML = `
          <div style="font-size: 0.85rem; font-weight: 600; color: #f8fafc; margin-bottom: 2px;">
            <i data-lucide="user"></i> ${this.escapeHtml(need.contact_name || 'Field Caller')}
          </div>
          ${need.contact_phone ? `
            <div style="font-size: 0.82rem; color: #38bdf8;">
              <i data-lucide="phone"></i> <a href="tel:${this.escapeHtml(need.contact_phone)}" style="color: #38bdf8; text-decoration: none;">${this.escapeHtml(need.contact_phone)}</a>
            </div>
          ` : ''}
        `;
      } else {
        contactSection.classList.add('hidden');
      }
    }

    // 5. Admin Controls Visibility
    const adminActionSection = document.getElementById('adminActionSection');
    const adminStatusSelect = document.getElementById('adminStatusSelect');
    if (adminActionSection) {
      if (isAdmin) {
        adminActionSection.classList.remove('hidden');
        if (adminStatusSelect) adminStatusSelect.value = need.status || 'OPEN';
      } else {
        adminActionSection.classList.add('hidden');
      }
    }

    // 6. Regular Field Updates Timeline & Comments
    this.renderUpdatesTimeline(need);

    if (window.lucide) {
      lucide.createIcons();
    }
  },

  renderUpdatesTimeline(need) {
    const listEl = document.getElementById('commentsList');
    const countEl = document.getElementById('commentCount');
    if (!listEl) return;

    listEl.innerHTML = '';

    // Collect all timeline events (comments + followups)
    const timelineEvents = [];

    if (need.comments && Array.isArray(need.comments)) {
      need.comments.forEach(c => {
        timelineEvents.push({
          type: 'comment',
          author: c.author_name || 'Volunteer',
          role: c.author_role || 'Field Worker',
          message: c.comment_text || '',
          date: c.created_at || new Date().toISOString()
        });
      });
    }

    if (need.followups && Array.isArray(need.followups)) {
      need.followups.forEach(f => {
        timelineEvents.push({
          type: 'status',
          author: f.updated_by || 'Coordinator',
          role: 'Status Update',
          message: f.action_note || `Status updated to ${f.status_recorded}`,
          date: f.created_at || new Date().toISOString()
        });
      });
    }

    // Sort newest first
    timelineEvents.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (countEl) countEl.textContent = timelineEvents.length;

    if (timelineEvents.length === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 1.5rem 1rem; color: var(--text-muted); font-size: 0.82rem; background: rgba(15, 23, 42, 0.4); border-radius: 6px; border: 1px dashed #1e293b;">
          <i data-lucide="message-square" style="margin-bottom: 4px;"></i>
          <div>No updates recorded yet.</div>
          <div style="font-size: 0.75rem; margin-top: 2px;">Post regular field progress notes or arrival status above.</div>
        </div>
      `;
      return;
    }

    timelineEvents.forEach(evt => {
      const item = document.createElement('div');
      item.className = 'comment-card';
      item.style.marginBottom = '10px';
      item.style.padding = '10px 12px';
      item.style.background = evt.type === 'status' ? 'rgba(14, 165, 233, 0.08)' : 'rgba(30, 41, 59, 0.6)';
      item.style.border = evt.type === 'status' ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid var(--border-subtle)';
      item.style.borderRadius = '6px';

      const roleColor = evt.type === 'status' ? '#38bdf8' : '#a78bfa';

      item.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <strong style="font-size: 0.84rem; color: #f1f5f9;">${this.escapeHtml(evt.author)}</strong>
            <span style="font-size: 0.68rem; padding: 1px 6px; border-radius: 3px; background: rgba(255,255,255,0.06); color: ${roleColor}; font-weight: 600;">
              ${this.escapeHtml(evt.role)}
            </span>
          </div>
          <span style="font-size: 0.72rem; color: var(--text-muted);">${this.formatTimeAgo(evt.date)}</span>
        </div>
        <div style="font-size: 0.82rem; color: #cbd5e1; line-height: 1.45;">
          ${this.escapeHtml(evt.message)}
        </div>
      `;

      listEl.appendChild(item);
    });
  },

  async handleCommentSubmit(e) {
    e.preventDefault();
    if (!this.currentNeedId) return;

    const authorInput = document.getElementById('commentAuthor');
    const roleSelect = document.getElementById('commentRole');
    const messageInput = document.getElementById('commentMessage');

    const author = authorInput ? authorInput.value.trim() : '';
    const role = roleSelect ? roleSelect.value : 'Volunteer';
    const message = messageInput ? messageInput.value.trim() : '';

    if (!author || !message) {
      Toast.error('Please enter your name and update note.');
      return;
    }

    try {
      await Store.addComment(this.currentNeedId, {
        author_name: author,
        author_role: role,
        comment_text: message
      });

      if (messageInput) messageInput.value = '';
      Toast.success('Field update posted successfully!');
      await this.render();
    } catch (err) {
      Toast.error('Failed to post update: ' + err.message);
    }
  },

  handleEditClick(needId) {
    const id = needId || this.currentNeedId;
    if (!id) return;

    if (!window.App || !window.App.isAdminMode) {
      Toast.info('Coordinator authentication required to edit assessment details & coordinates.');
      if (window.App) {
        window.App.pendingEditNeedId = id;
        window.App.openLoginModal();
      }
      return;
    }
    if (window.EditNeedModal) {
      EditNeedModal.open(id);
    }
  },

  async handleAdminStatusUpdate() {
    if (!this.currentNeedId) return;

    const statusSelect = document.getElementById('adminStatusSelect');
    const newStatus = statusSelect ? statusSelect.value : 'OPEN';

    try {
      await Store.updateNeedStatus(this.currentNeedId, newStatus, `Status updated to ${newStatus} by Coordinator.`);
      Toast.success(`Need status updated to ${newStatus}!`);
      await this.render();
    } catch (err) {
      Toast.error('Status update failed: ' + err.message);
    }
  },

  handleShare() {
    const url = window.location.origin + window.location.pathname + '?id=' + this.currentNeedId;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        Toast.success('Link copied to clipboard!');
      });
    } else {
      prompt('Copy shareable link:', url);
    }
  },

  formatCategoryName(cat) {
    const map = {
      lights: 'Power & Lighting',
      food: 'Food & Water',
      rescue: 'Medical & Rescue',
      shelter: 'Shelter & Tarpaulins',
      items: 'Special Supplies',
      sanitation: 'Sanitation',
      volunteers: 'Volunteers & Manpower',
      other: 'General Relief'
    };
    return map[cat] || 'Relief';
  },

  formatTimeAgo(dateStr) {
    if (!dateStr) return 'Just now';
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  },

  escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[m]);
  }
};

window.NeedDetail = NeedDetail;
