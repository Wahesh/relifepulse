/**
 * ReliefPulse - Need Detail & Collaboration View Component (v2.6)
 * Strict Admin-Only Verification, Triage, Dispatch Scheduling, and Fulfillment Controls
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

    // Comment Form Submission (Public Volunteer / Field updates)
    const commentForm = document.getElementById('commentForm');
    if (commentForm) {
      commentForm.addEventListener('submit', (e) => this.handleCommentSubmit(e));
    }

    // Admin Update Status Button
    const btnSaveAdmin = document.getElementById('btnSaveAdminUpdate');
    if (btnSaveAdmin) {
      btnSaveAdmin.addEventListener('click', () => this.handleAdminStatusUpdate());
    }

    // Admin Quick Verify Button
    const btnQuickVerify = document.getElementById('btnQuickVerify');
    if (btnQuickVerify) {
      btnQuickVerify.addEventListener('click', () => this.handleQuickVerify());
    }

    // Admin Verification Only Button
    const btnAdminVerifyOnly = document.getElementById('btnAdminVerifyOnly');
    if (btnAdminVerifyOnly) {
      btnAdminVerifyOnly.addEventListener('click', () => this.handleQuickVerify());
    }

    // Dispatch: Save Schedule Button
    const btnSaveSchedule = document.getElementById('btnSaveSchedule');
    if (btnSaveSchedule) {
      btnSaveSchedule.addEventListener('click', () => this.handleSaveDispatchSchedule());
    }

    // Dispatch: Mark Dispatched & In-Transit Button
    const btnMarkDispatched = document.getElementById('btnMarkDispatched');
    if (btnMarkDispatched) {
      btnMarkDispatched.addEventListener('click', () => this.handleMarkDispatched());
    }

    // Add Field Photo button in gallery
    const btnAddFieldPhoto = document.getElementById('btnAddFieldPhotoTrigger');
    if (btnAddFieldPhoto) {
      btnAddFieldPhoto.addEventListener('click', () => this.promptAddFieldPhoto());
    }

    // Lightbox Close
    const btnCloseLightbox = document.getElementById('btnCloseLightbox');
    const lightboxModal = document.getElementById('photoLightboxModal');
    if (btnCloseLightbox && lightboxModal) {
      btnCloseLightbox.addEventListener('click', () => lightboxModal.classList.add('hidden'));
      lightboxModal.addEventListener('click', (e) => {
        if (e.target === lightboxModal) lightboxModal.classList.add('hidden');
      });
    }

    // Fulfill Modal Trigger Button
    const btnOpenFulfill = document.getElementById('btnOpenFulfillModal');
    if (btnOpenFulfill) {
      btnOpenFulfill.addEventListener('click', () => this.openFulfillModal());
    }

    // Fulfill Form Submit
    const fulfillForm = document.getElementById('fulfillForm');
    if (fulfillForm) {
      fulfillForm.addEventListener('submit', (e) => this.handleFulfillSubmit(e));
    }

    // Fulfill Modal Close
    const btnCloseFulfill = document.getElementById('btnCloseFulfillModal');
    const btnCancelFulfill = document.getElementById('btnCancelFulfill');
    if (btnCloseFulfill) btnCloseFulfill.addEventListener('click', () => this.closeFulfillModal());
    if (btnCancelFulfill) btnCancelFulfill.addEventListener('click', () => this.closeFulfillModal());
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
      Toast.error('Need not found or has been removed.');
      this.close();
      return;
    }

    this.currentNeedData = need;
    const isAdmin = window.App ? window.App.isAdminMode : false;

    // Header Rendering
    const headerEl = document.getElementById('detailHeader');
    const urgencyClass = (need.urgency || 'HIGH').toLowerCase();
    const statusClass = (need.status || 'OPEN').toLowerCase();
    const isUnverified = (need.verification === 'UNVERIFIED' || !need.verification);

    // Verification Badge in Header
    let verifPill = isUnverified 
      ? `<span class="verif-badge unverified">⚠️ UNVERIFIED ASSESSMENT</span>`
      : `<span class="verif-badge verified">🛡️ ${need.verification.replace('_', ' ')}</span>`;

    // Dispatch Status Pill in Header
    let dispatchHeaderPill = '';
    if (need.dispatch_status === 'DISPATCHED_EN_ROUTE') {
      dispatchHeaderPill = `<span class="dispatch-pill en-route"><span class="dispatch-dot-pulse"></span> 🚚 EN ROUTE (IN TRANSIT)</span>`;
    } else if (need.dispatch_status === 'SCHEDULED') {
      dispatchHeaderPill = `<span class="dispatch-pill">🗓️ DISPATCH SCHEDULED</span>`;
    } else if (need.dispatch_status === 'DELIVERED' || need.status === 'FULFILLED') {
      dispatchHeaderPill = `<span class="status-badge fulfilled">✓ DELIVERED ON SITE</span>`;
    }

    headerEl.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
          <span class="urgency-badge ${urgencyClass}">${need.urgency} URGENCY</span>
          <span class="status-badge ${statusClass}">${(need.status || 'OPEN').replace('_', ' ')}</span>
          ${verifPill}
          ${dispatchHeaderPill}
          <span class="category-tag">${this.formatCategoryName(need.category)}</span>
          <span class="ref-code">${need.reference_code || ('REQ-' + need.id)}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          ${isAdmin ? `
            <button type="button" class="btn-sm-outline" style="color: #60a5fa; border-color: rgba(59,130,246,0.4); background: rgba(59,130,246,0.1); cursor: pointer;" onclick="if (window.EditNeedModal) EditNeedModal.open(${need.id});">
              <i data-lucide="edit-3"></i> Edit Details & Map
            </button>
          ` : ''}
          <button class="modal-close-btn" onclick="NeedDetail.close()"><i data-lucide="x"></i></button>
        </div>
      </div>
      <h2 style="font-size: 1.35rem; margin-top: 0.25rem;">${this.escapeHtml(need.title)}</h2>
      <div style="font-size: 0.78rem; color: var(--text-muted);">
        Reported ${this.formatTimeAgo(need.created_at)} • Assessment Record #${need.id}
      </div>
    `;

    // Verification Alert Box (Only show Quick Verify button if Admin)
    const verifAlertBox = document.getElementById('detailVerificationAlert');
    const btnQuickVerify = document.getElementById('btnQuickVerify');
    if (verifAlertBox) {
      if (isUnverified) {
        verifAlertBox.classList.remove('hidden');
        if (btnQuickVerify) {
          if (isAdmin) btnQuickVerify.classList.remove('hidden');
          else btnQuickVerify.classList.add('hidden');
        }
      } else {
        verifAlertBox.classList.add('hidden');
      }
    }

    // Admin-Only Action Section
    const adminActionSection = document.getElementById('adminActionSection');
    if (adminActionSection) {
      if (isAdmin) {
        adminActionSection.classList.remove('hidden');
      } else {
        adminActionSection.classList.add('hidden');
      }
    }

    // 1. Live Dispatch Tracking Card
    const dispatchBanner = document.getElementById('detailDispatchBanner');
    if (need.dispatch_status && need.dispatch_status !== 'NONE') {
      dispatchBanner.classList.remove('hidden');
      const isEnRoute = need.dispatch_status === 'DISPATCHED_EN_ROUTE';
      const isScheduled = need.dispatch_status === 'SCHEDULED';
      const isDelivered = need.dispatch_status === 'DELIVERED';

      let statusTitle = '🚚 Dispatch In Transit';
      if (isScheduled) statusTitle = '🗓️ Scheduled Relief Dispatch';
      if (isDelivered) statusTitle = '🟢 Relief Supplies Delivered';

      dispatchBanner.innerHTML = `
        <div class="dispatch-card-header">
          <div style="font-weight: 700; font-size: 0.92rem; color: #38bdf8; display: flex; align-items: center; gap: 6px;">
            ${isEnRoute ? '<span class="dispatch-dot-pulse"></span>' : ''} ${statusTitle}
          </div>
          <span class="dispatch-badge-live">${need.assigned_team || 'Field Response Team'}</span>
        </div>

        <div class="dispatch-grid">
          <div class="dispatch-stat">
            <span class="dispatch-stat-lbl">Transport / Vehicle:</span>
            <span class="dispatch-stat-val">${this.escapeHtml(need.dispatch_vehicle || 'Relief Vehicle')}</span>
          </div>
          <div class="dispatch-stat">
            <span class="dispatch-stat-lbl">Driver / Radio Channel:</span>
            <span class="dispatch-stat-val">${this.escapeHtml(need.dispatch_driver_contact || 'Command Channel')}</span>
          </div>
          <div class="dispatch-stat">
            <span class="dispatch-stat-lbl">${isScheduled ? 'Scheduled Departure:' : 'Dispatched At:'}</span>
            <span class="dispatch-stat-val">${need.dispatched_at ? this.formatDate(need.dispatched_at) : (need.dispatch_scheduled_at ? this.formatDate(need.dispatch_scheduled_at) : 'Underway')}</span>
          </div>
          <div class="dispatch-stat">
            <span class="dispatch-stat-lbl">Estimated Arrival (ETA):</span>
            <span class="dispatch-stat-eta">⏱️ ${need.estimated_arrival_at ? this.formatDate(need.estimated_arrival_at) : 'En route'}</span>
          </div>
        </div>

        ${need.dispatch_notes ? `<div style="font-size: 0.78rem; color: #bae6fd; border-top: 1px solid rgba(56, 189, 248, 0.2); padding-top: 4px;"><strong>Route & Transit Notes:</strong> ${this.escapeHtml(need.dispatch_notes)}</div>` : ''}
      `;
    } else {
      dispatchBanner.classList.add('hidden');
    }

    // 2. Photo Gallery Rendering
    const galleryEl = document.getElementById('detailPhotoGallery');
    const photoCountEl = document.getElementById('detailPhotoCount');
    const images = need.images || [];

    if (photoCountEl) photoCountEl.textContent = images.length;
    galleryEl.innerHTML = '';

    if (images.length === 0) {
      galleryEl.innerHTML = '<span style="font-size: 0.78rem; color: var(--text-muted);">No photos attached yet. Responders and volunteers can attach situation photos.</span>';
    } else {
      images.forEach(img => {
        const item = document.createElement('div');
        item.className = 'gallery-photo-item';
        item.onclick = () => this.openLightbox(img.image_url, img.caption);
        item.innerHTML = `
          <img src="${this.escapeHtml(img.image_url)}" alt="${this.escapeHtml(img.caption || 'Field photo')}" loading="lazy" />
          <span class="gallery-photo-stage-tag">${img.stage || 'REPORTED'}</span>
          ${img.caption ? `<span class="gallery-photo-caption">${this.escapeHtml(img.caption)}</span>` : ''}
        `;
        galleryEl.appendChild(item);
      });
    }

    // Description
    document.getElementById('detailDescriptionText').textContent = need.description || 'No detailed description provided.';

    // Items Breakdown Cards
    const itemsContainer = document.getElementById('detailItemsList');
    itemsContainer.innerHTML = '';
    const items = need.items || [];
    if (items.length === 0) {
      itemsContainer.innerHTML = '<span style="color: var(--text-muted); font-size: 0.8rem;">No itemized breakdown provided.</span>';
    } else {
      items.forEach(it => {
        const itemCard = document.createElement('div');
        itemCard.className = 'detail-item-card';
        itemCard.innerHTML = `
          <div class="detail-item-title">${this.escapeHtml(it.item_name)}</div>
          <div class="detail-item-quantity">Quantity Needed: <strong>${this.escapeHtml(it.quantity)} ${it.unit || ''}</strong></div>
          ${it.details ? `<div class="detail-item-specs">${this.escapeHtml(it.details)}</div>` : ''}
        `;
        itemsContainer.appendChild(itemCard);
      });
    }

    // People Impact Grid
    const peopleGrid = document.getElementById('detailPeopleGrid');
    peopleGrid.innerHTML = `
      <div class="impact-stat-box">
        <span class="impact-val">${need.people_count || 1}</span>
        <span class="impact-lbl">Total People Impacted</span>
      </div>
      <div class="impact-stat-box" style="grid-column: span 2;">
        <span class="impact-val" style="font-size: 0.95rem; color: #f8fafc; font-family: var(--font-body); font-weight: 500;">
          ${this.escapeHtml(need.vulnerable_groups || 'Standard relief population')}
        </span>
        <span class="impact-lbl">Vulnerable Groups Context</span>
      </div>
    `;

    // Location & Mini Map
    const precisionBadge = document.getElementById('detailPrecisionBadge');
    const latParsed = parseFloat(need.latitude);
    const lngParsed = parseFloat(need.longitude);
    const hasCoords = need.latitude && need.longitude && !isNaN(latParsed) && !isNaN(lngParsed) && !(latParsed === 0 && lngParsed === 0) && Math.abs(latParsed) > 0.001;

    if (!hasCoords) {
      precisionBadge.textContent = '📍 Text Location (Unpinned)';
      precisionBadge.style.color = '#94a3b8';
      document.getElementById('detailAddressText').textContent = need.location_address || 'Address pending field confirmation';
      document.getElementById('detailCoordsText').textContent = 'GPS: Not pinned';
      document.getElementById('detailExternalMapsLink').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(need.location_address || 'Nepal')}`;
      MapEngine.initDetailMiniMap('detailMiniMap', null, null);
    } else {
      const lat = parseFloat(need.latitude);
      const lng = parseFloat(need.longitude);

      if (need.location_precision === 'TENTATIVE_500') {
        precisionBadge.textContent = '📍 Tentative Location (±500m vicinity)';
        precisionBadge.style.color = '#facc15';
      } else if (need.location_precision === 'TENTATIVE_2000') {
        precisionBadge.textContent = '🌐 Broad Sector (±2km vicinity)';
        precisionBadge.style.color = '#38bdf8';
      } else {
        precisionBadge.textContent = '🎯 Exact Pinpoint Coordinates';
        precisionBadge.style.color = '#34d399';
      }

      document.getElementById('detailAddressText').textContent = need.location_address || 'Address not specified';
      document.getElementById('detailCoordsText').textContent = `GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      document.getElementById('detailExternalMapsLink').href = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

      setTimeout(() => {
        MapEngine.initDetailMiniMap('detailMiniMap', lat, lng, need.location_precision);
      }, 150);
    }

    // Contact Card
    const contactCard = document.getElementById('detailContactCard');
    contactCard.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
        <div>
          <div style="font-weight: 700; font-size: 0.9rem;">${this.escapeHtml(need.contact_name || 'Anonymous Requester')}</div>
          <div style="font-size: 0.8rem; color: #38bdf8; display: flex; align-items: center; gap: 4px; margin-top: 2px;">
            📞 <a href="tel:${this.escapeHtml(need.contact_phone)}">${this.escapeHtml(need.contact_phone || 'N/A')}</a>
          </div>
        </div>
        <a href="tel:${this.escapeHtml(need.contact_phone)}" class="btn-sm-primary">
          <i data-lucide="phone"></i> Call Contact
        </a>
      </div>
    `;

    // Lifecycle Status Tracker
    const lifecycleSteps = document.getElementById('detailLifecycleSteps');
    const isClosed = need.status === 'FULFILLED';
    const isInProg = need.status === 'IN_PROGRESS' || need.dispatch_status === 'DISPATCHED_EN_ROUTE' || isClosed;
    const isScheduled = need.status === 'SCHEDULED' || need.dispatch_status === 'SCHEDULED' || isInProg;
    const isVerif = need.verification === 'OFFICIAL_VERIFIED' || need.verification === 'COMMUNITY_VERIFIED';

    lifecycleSteps.innerHTML = `
      <div class="step-node completed">
        <div class="step-circle">✓</div>
        <span class="step-label">Recorded</span>
      </div>
      <div class="step-node ${isVerif ? 'completed' : 'active'}">
        <div class="step-circle">${isVerif ? '✓' : '2'}</div>
        <span class="step-label">Verified</span>
      </div>
      <div class="step-node ${isScheduled ? 'completed' : (isVerif ? 'active' : '')}">
        <div class="step-circle">${isScheduled ? '✓' : '3'}</div>
        <span class="step-label">Scheduled</span>
      </div>
      <div class="step-node ${isInProg ? 'completed' : ''}">
        <div class="step-circle">${isInProg ? '✓' : '4'}</div>
        <span class="step-label">Dispatched</span>
      </div>
      <div class="step-node ${isClosed ? 'completed' : ''}">
        <div class="step-circle">${isClosed ? '✓' : '5'}</div>
        <span class="step-label">Fulfilled</span>
      </div>
    `;

    // Populate Admin Fields
    const adminStatusSelect = document.getElementById('adminStatusSelect');
    const adminVerifSelect = document.getElementById('adminVerificationSelect');
    const adminTeamInput = document.getElementById('adminAssignedTeam');
    const adminVehInput = document.getElementById('adminDispatchVehicle');
    const adminDriverInput = document.getElementById('adminDriverContact');

    if (adminStatusSelect) adminStatusSelect.value = need.status || 'OPEN';
    if (adminVerifSelect) adminVerifSelect.value = need.verification || 'OFFICIAL_VERIFIED';
    if (adminTeamInput) adminTeamInput.value = need.assigned_team || '';
    if (adminVehInput) adminVehInput.value = need.dispatch_vehicle || '';
    if (adminDriverInput) adminDriverInput.value = need.dispatch_driver_contact || '';

    // Official Follow-up Logs List
    const followupList = document.getElementById('detailFollowupLogsList');
    followupList.innerHTML = '';
    const followups = need.followups || [];
    if (followups.length === 0) {
      followupList.innerHTML = '<span style="font-size: 0.75rem; color: var(--text-muted);">No official follow-up logs recorded yet.</span>';
    } else {
      followups.forEach(f => {
        const logItem = document.createElement('div');
        logItem.className = 'followup-log-entry';
        logItem.innerHTML = `
          <div class="followup-log-header">
            <span><strong>${this.escapeHtml(f.updated_by || 'Relief Officer')}</strong> ${f.assigned_team ? `(${this.escapeHtml(f.assigned_team)})` : ''}</span>
            <span>${this.formatTimeAgo(f.created_at)}</span>
          </div>
          <div class="followup-log-text">${this.escapeHtml(f.action_note)}</div>
        `;
        followupList.appendChild(logItem);
      });
    }

    // Render Comments
    this.renderCommentsList(need.comments || []);

    if (window.lucide) lucide.createIcons();
  },

  renderCommentsList(comments = []) {
    const listEl = document.getElementById('commentsList');
    const countEl = document.getElementById('commentCount');
    if (countEl) countEl.textContent = comments.length;

    listEl.innerHTML = '';
    if (comments.length === 0) {
      listEl.innerHTML = '<span style="font-size: 0.78rem; color: var(--text-muted);">No field comments yet. Share road access updates or offer resources!</span>';
      return;
    }

    comments.forEach(c => {
      const cItem = document.createElement('div');
      cItem.className = 'comment-item';
      cItem.innerHTML = `
        <div class="comment-meta">
          <span class="comment-author-name">${this.escapeHtml(c.author_name)}</span>
          <span class="comment-role-tag">${this.escapeHtml(c.author_role || 'Volunteer')}</span>
          <span class="comment-time">${this.formatTimeAgo(c.created_at)}</span>
        </div>
        <div class="comment-content">${this.escapeHtml(c.comment_text)}</div>
        ${c.image_url ? `<div style="margin-top: 4px; height: 80px; width: 120px; border-radius: 4px; overflow: hidden; cursor: pointer;" onclick="NeedDetail.openLightbox('${c.image_url}', 'Comment Attachment')"><img src="${c.image_url}" style="width: 100%; height: 100%; object-fit: cover;" /></div>` : ''}
      `;
      listEl.appendChild(cItem);
    });
  },

  /**
   * Admin Verification & Approval Actions (Strict Admin Only)
   */
  async handleQuickVerify() {
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required to verify requests.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const verifVal = document.getElementById('adminVerificationSelect') ? document.getElementById('adminVerificationSelect').value : 'OFFICIAL_VERIFIED';
    const teamVal = document.getElementById('adminAssignedTeam') ? document.getElementById('adminAssignedTeam').value.trim() : '';

    try {
      await Store.updateAdminStatus(this.currentNeedId, {
        verification: verifVal,
        status: 'OPEN',
        assigned_team: teamVal,
        followup_note: `Need verified and officially approved as [${verifVal}] by Coordinator.`
      });
      Toast.success('Need has been verified and approved!');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Verification failed: ' + err.message);
    }
  },

  /**
   * Dispatch Scheduling Actions (Strict Admin Only)
   */
  async handleSaveDispatchSchedule() {
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required to schedule dispatch.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const schedTime = document.getElementById('adminScheduleTime').value;
    const etaTime = document.getElementById('adminEtaTime').value;
    const vehicle = document.getElementById('adminDispatchVehicle').value.trim();
    const driver = document.getElementById('adminDriverContact').value.trim();
    const team = document.getElementById('adminAssignedTeam').value.trim();
    const notes = document.getElementById('adminFollowupNote').value.trim();

    try {
      await Store.scheduleDispatch(this.currentNeedId, {
        assigned_team: team,
        dispatch_scheduled_at: schedTime,
        estimated_arrival_at: etaTime,
        dispatch_vehicle: vehicle,
        dispatch_driver_contact: driver,
        dispatch_notes: notes
      });
      Toast.success('Dispatch schedule updated!');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to schedule dispatch: ' + err.message);
    }
  },

  async handleMarkDispatched() {
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required to update dispatch transit.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const etaTime = document.getElementById('adminEtaTime').value;
    const vehicle = document.getElementById('adminDispatchVehicle').value.trim();
    const driver = document.getElementById('adminDriverContact').value.trim();
    const team = document.getElementById('adminAssignedTeam').value.trim();
    const notes = document.getElementById('adminFollowupNote').value.trim();

    try {
      await Store.markDispatched(this.currentNeedId, {
        assigned_team: team,
        estimated_arrival_at: etaTime,
        dispatch_vehicle: vehicle,
        dispatch_driver_contact: driver,
        dispatch_notes: notes
      });
      Toast.success('Vehicle marked Dispatched & In Transit!');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to mark dispatched: ' + err.message);
    }
  },

  /**
   * Add Field Photo Prompt
   */
  async promptAddFieldPhoto() {
    const url = prompt('Enter Image URL of the situation / dispatch photo:');
    if (!url) return;
    const caption = prompt('Enter a short caption for this photo (e.g. "Truck loaded with solar kits"):') || 'Field Photo';

    try {
      await Store.addImage(this.currentNeedId, {
        image_url: url,
        caption: caption,
        stage: 'REPORTED',
        uploaded_by: 'Field Volunteer'
      });
      Toast.success('Photo added to gallery!');
      await this.render();
    } catch (err) {
      Toast.error('Failed to add photo: ' + err.message);
    }
  },

  openLightbox(url, caption = '') {
    const lightboxModal = document.getElementById('photoLightboxModal');
    const lightboxImg = document.getElementById('lightboxImage');
    const lightboxCap = document.getElementById('lightboxCaption');
    if (lightboxModal && lightboxImg) {
      lightboxImg.src = url;
      if (lightboxCap) lightboxCap.textContent = caption;
      lightboxModal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }
  },

  async handleCommentSubmit(e) {
    e.preventDefault();
    const authorName = document.getElementById('commentAuthor').value.trim();
    const authorRole = document.getElementById('commentRole').value;
    const message = document.getElementById('commentMessage').value.trim();

    if (!message) return;

    try {
      await Store.addComment(this.currentNeedId, {
        author_name: authorName,
        author_role: authorRole,
        comment_text: message
      });
      document.getElementById('commentMessage').value = '';
      Toast.success('Update posted to discussion thread.');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to post update: ' + err.message);
    }
  },

  async handleAdminStatusUpdate() {
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const status = document.getElementById('adminStatusSelect').value;
    const verification = document.getElementById('adminVerificationSelect').value;
    const assignedTeam = document.getElementById('adminAssignedTeam').value.trim();
    const followupNote = document.getElementById('adminFollowupNote').value.trim();

    try {
      await Store.updateAdminStatus(this.currentNeedId, {
        status,
        verification,
        assigned_team: assignedTeam,
        followup_note: followupNote
      });
      document.getElementById('adminFollowupNote').value = '';
      Toast.success('Responder status and follow-up log updated!');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to update status: ' + err.message);
    }
  },

  openFulfillModal() {
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required to verify handover & close needs.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const fulfillModal = document.getElementById('fulfillModal');
    if (fulfillModal) {
      fulfillModal.classList.remove('hidden');
      if (this.currentNeedData) {
        const items = (this.currentNeedData.items || []).map(i => `${i.quantity}x ${i.item_name}`).join(', ');
        const itemsField = document.getElementById('fulfillItemsDelivered');
        if (itemsField && !itemsField.value) itemsField.value = items || 'All requested items';
      }
    }
  },

  closeFulfillModal() {
    const fulfillModal = document.getElementById('fulfillModal');
    if (fulfillModal) fulfillModal.classList.add('hidden');
  },

  async handleFulfillSubmit(e) {
    e.preventDefault();
    if (!window.App || !window.App.isAdminMode) {
      Toast.error('Coordinator authentication required to confirm fulfillment.');
      if (window.App) window.App.openLoginModal();
      return;
    }

    const deliveredBy = document.getElementById('fulfillDeliveredBy').value.trim();
    const resources = document.getElementById('fulfillItemsDelivered').value.trim();
    const remarks = document.getElementById('fulfillRemarks').value.trim();
    const proofPhoto = document.getElementById('fulfillProofImage').value.trim();

    try {
      await Store.fulfillAndClose(this.currentNeedId, {
        fulfilled_by: deliveredBy,
        fulfillment_resources: resources,
        fulfillment_remarks: remarks,
        fulfillment_proof_image: proofPhoto
      });
      this.closeFulfillModal();
      Toast.success('Need successfully marked as Fulfilled and Closed!');
      await this.render();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to close need: ' + err.message);
    }
  },

  handleShare() {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      Toast.success('Link copied to clipboard!');
    } else {
      Toast.info('Direct link: ' + url);
    }
  },

  formatCategoryName(cat) {
    const map = {
      lights: 'Power & Lighting',
      food: 'Food Rations & Water',
      rescue: 'Search & Rescue / Medical',
      shelter: 'Emergency Shelter',
      items: 'Specialized Supplies',
      sanitation: 'Sanitation & Health',
      other: 'General Logistics'
    };
    return map[cat] || 'Logistics Assessment';
  },

  formatDate(isoString) {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ', ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch (e) {
      return isoString;
    }
  },

  formatTimeAgo(isoString) {
    if (!isoString) return 'Just now';
    const date = new Date(isoString);
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  },

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[m]);
  }
};

window.NeedDetail = NeedDetail;
