/**
 * ReliefPulse - Public Dashboard Controller (v2.0)
 * Manages stats counters, category chips, search filters, card grid rendering with image thumbnails & dispatch status
 */

const Dashboard = {
  container: null,
  gridEl: null,
  emptyStateEl: null,
  searchInput: null,
  btnClearSearch: null,
  searchDebounceTimer: null,

  init() {
    this.container = document.getElementById('displayContainer');
    this.gridEl = document.getElementById('needsGrid');
    this.emptyStateEl = document.getElementById('emptyState');
    this.searchInput = document.getElementById('searchInput');
    this.btnClearSearch = document.getElementById('btnClearSearch');

    this.bindFilterEvents();
    this.bindViewToggleEvents();

    // Subscribe to Store state updates
    Store.subscribe((needs, stats) => {
      this.renderStats(stats);
      this.renderNeedsList(needs);
      MapEngine.renderMarkers(needs);
    });
  },

  bindFilterEvents() {
    // 1. Category Chips
    const chipContainer = document.getElementById('categoryChipsContainer');
    if (chipContainer) {
      chipContainer.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;

        chipContainer.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        Store.activeFilters.category = chip.dataset.category || 'ALL';
        Store.refresh();
      });
    }

    // 2. Search Input
    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (this.btnClearSearch) {
          if (val) this.btnClearSearch.classList.remove('hidden');
          else this.btnClearSearch.classList.add('hidden');
        }

        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = setTimeout(() => {
          Store.activeFilters.search = val;
          Store.refresh();
        }, 250);
      });
    }

    // Clear Search Button
    if (this.btnClearSearch) {
      this.btnClearSearch.addEventListener('click', () => {
        this.searchInput.value = '';
        this.btnClearSearch.classList.add('hidden');
        Store.activeFilters.search = '';
        Store.refresh();
      });
    }

    // 3. Urgency Filter
    const urgencySelect = document.getElementById('urgencyFilter');
    if (urgencySelect) {
      urgencySelect.addEventListener('change', (e) => {
        Store.activeFilters.urgency = e.target.value;
        Store.refresh();
      });
    }

    // 4. Status / Dispatch Filter
    const statusSelect = document.getElementById('statusFilter');
    if (statusSelect) {
      statusSelect.addEventListener('change', (e) => {
        Store.activeFilters.status = e.target.value;
        Store.refresh();
      });
    }

    // 5. Sort Selector
    const sortSelect = document.getElementById('sortBy');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        Store.activeFilters.sort = e.target.value;
        Store.refresh();
      });
    }

    // 6. Reset Filters Button
    const btnResetFilters = document.getElementById('btnResetFilters');
    if (btnResetFilters) {
      btnResetFilters.addEventListener('click', () => {
        this.resetAllFilters();
      });
    }

    // Recenter Map Bounds Button
    const btnFitBounds = document.getElementById('btnFitMapBounds');
    if (btnFitBounds) {
      btnFitBounds.addEventListener('click', () => {
        MapEngine.fitBounds();
      });
    }
  },

  resetAllFilters() {
    Store.activeFilters = {
      category: 'ALL',
      urgency: 'ALL',
      status: 'ALL',
      search: '',
      sort: 'urgency'
    };

    if (this.searchInput) this.searchInput.value = '';
    if (this.btnClearSearch) this.btnClearSearch.classList.add('hidden');

    const catChips = document.querySelectorAll('#categoryChipsContainer .chip');
    catChips.forEach(c => {
      if (c.dataset.category === 'ALL') c.classList.add('active');
      else c.classList.remove('active');
    });

    const urgencySelect = document.getElementById('urgencyFilter');
    if (urgencySelect) urgencySelect.value = 'ALL';

    const statusSelect = document.getElementById('statusFilter');
    if (statusSelect) statusSelect.value = 'ALL';

    const sortSelect = document.getElementById('sortBy');
    if (sortSelect) sortSelect.value = 'urgency';

    Store.refresh();
  },

  bindViewToggleEvents() {
    const btnSplit = document.getElementById('btnViewSplit');
    const btnMap = document.getElementById('btnViewMap');
    const btnGrid = document.getElementById('btnViewGrid');

    const updateViewClass = (cls) => {
      this.container.classList.remove('view-map-only', 'view-grid-only');
      if (cls) this.container.classList.add(cls);

      [btnSplit, btnMap, btnGrid].forEach(b => b && b.classList.remove('active'));

      setTimeout(() => {
        if (MapEngine.mainMap) MapEngine.mainMap.invalidateSize();
      }, 200);
    };

    if (btnSplit) {
      btnSplit.addEventListener('click', () => {
        updateViewClass('');
        btnSplit.classList.add('active');
      });
    }

    if (btnMap) {
      btnMap.addEventListener('click', () => {
        updateViewClass('view-map-only');
        btnMap.classList.add('active');
      });
    }

    if (btnGrid) {
      btnGrid.addEventListener('click', () => {
        updateViewClass('view-grid-only');
        btnGrid.classList.add('active');
      });
    }
  },

  renderStats(stats) {
    if (!stats) return;

    this.animateNumber('statTotalCount', stats.total_needs || 0);
    this.animateNumber('statCriticalCount', stats.critical_needs || 0);
    this.animateNumber('statProgressCount', stats.in_progress_needs || 0);
  },

  animateNumber(elementId, targetValue) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = targetValue.toLocaleString();
  },

  renderNeedsList(needs = []) {
    if (!this.gridEl) return;

    this.gridEl.innerHTML = '';

    const resultsCountEl = document.getElementById('resultsCount');
    const activeBadge = document.getElementById('activeFiltersBadge');
    
    if (resultsCountEl) {
      resultsCountEl.textContent = `Showing ${needs.length} ${needs.length === 1 ? 'need' : 'needs'}`;
    }

    const isFiltered = Store.activeFilters.category !== 'ALL' || 
                       Store.activeFilters.urgency !== 'ALL' || 
                       Store.activeFilters.status !== 'ALL' || 
                       Boolean(Store.activeFilters.search);

    if (activeBadge) {
      if (isFiltered) activeBadge.classList.remove('hidden');
      else activeBadge.classList.add('hidden');
    }

    if (needs.length === 0) {
      if (this.emptyStateEl) this.emptyStateEl.classList.remove('hidden');
      return;
    } else {
      if (this.emptyStateEl) this.emptyStateEl.classList.add('hidden');
    }

    needs.forEach(need => {
      const card = this.createNeedCard(need);
      this.gridEl.appendChild(card);
    });

    if (window.lucide) lucide.createIcons();
  },

  createNeedCard(need) {
    const card = document.createElement('div');
    const urgencyClass = (need.urgency || 'HIGH').toLowerCase();
    const statusClass = (need.status || 'OPEN').toLowerCase();
    const isFulfilled = need.status === 'FULFILLED';

    card.className = `need-card is-${isFulfilled ? 'fulfilled' : urgencyClass}`;
    card.onclick = () => NeedDetail.open(need.id);

    // Items preview pills (first 3)
    const items = need.items || [];
    let itemsPreviewHtml = '';
    if (items.length > 0) {
      const topItems = items.slice(0, 3);
      itemsPreviewHtml = topItems.map(it => `
        <span class="item-pill">
          📦 <strong>${this.escapeHtml(it.quantity)}</strong> ${this.escapeHtml(it.item_name)}
        </span>
      `).join('');
      if (items.length > 3) {
        itemsPreviewHtml += `<span class="item-pill-more">+${items.length - 3} more items</span>`;
      }
    }

    // Cover Image thumbnail (or first attached image)
    const coverUrl = need.cover_image || (need.images && need.images.length > 0 ? need.images[0].image_url : null);
    const photoCount = (need.images ? need.images.length : (need.images_count || (coverUrl ? 1 : 0)));
    let imageThumbHtml = '';
    if (coverUrl) {
      imageThumbHtml = `
        <div class="card-thumbnail-box">
          <img src="${this.escapeHtml(coverUrl)}" alt="Need Thumbnail" class="card-thumbnail-img" loading="lazy" />
          ${photoCount > 1 ? `<span class="card-photo-count"><i data-lucide="image"></i> ${photoCount}</span>` : ''}
        </div>
      `;
    }

    // Dispatch Status Badge / Alert
    let dispatchPillHtml = '';
    if (need.dispatch_status === 'DISPATCHED_EN_ROUTE') {
      const etaStr = need.estimated_arrival_at ? this.formatTimeOnly(need.estimated_arrival_at) : 'En route';
      dispatchPillHtml = `<span class="dispatch-pill en-route"><span class="dispatch-dot-pulse"></span> 🚚 In Transit (ETA ${etaStr})</span>`;
    } else if (need.dispatch_status === 'SCHEDULED') {
      const schedStr = need.dispatch_scheduled_at ? this.formatTimeOnly(need.dispatch_scheduled_at) : 'Planned';
      dispatchPillHtml = `<span class="dispatch-pill">🗓️ Sched: ${schedStr}</span>`;
    }

    // Tentative tag
    const isTentative = need.location_precision === 'TENTATIVE_500' || need.location_precision === 'TENTATIVE_2000';
    const tentativeHtml = isTentative ? `<span class="tentative-tag">📍 Tentative Location</span>` : '';

    // Comments count
    const commentCount = (need.comments ? need.comments.length : (need.comments_count || 0));

    const isAdmin = window.App ? window.App.isAdminMode : false;
    const adminEditBtnHtml = isAdmin ? `
      <button type="button" class="card-edit-btn" title="Admin: Edit Details & Map Pin" onclick="event.stopPropagation(); if (window.EditNeedModal) EditNeedModal.open(${need.id});">
        <i data-lucide="edit-3"></i> Edit
      </button>
    ` : '';

    card.innerHTML = `
      <div class="card-top-row">
        <div class="badge-group">
          <span class="urgency-badge ${urgencyClass}">${need.urgency}</span>
          <span class="status-badge ${statusClass}">${(need.status || 'OPEN').replace('_', ' ')}</span>
          ${dispatchPillHtml}
          <span class="category-tag">${this.formatCategoryName(need.category)}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          ${adminEditBtnHtml}
          <span class="ref-code">${need.reference_code || ('REQ-' + need.id)}</span>
        </div>
      </div>

      <div class="card-content-wrap">
        ${imageThumbHtml}
        <div class="card-text-col">
          <h3 class="card-title">${this.escapeHtml(need.title)}</h3>
          <p class="card-description">${this.escapeHtml(need.description)}</p>
        </div>
      </div>

      ${itemsPreviewHtml ? `<div class="card-items-preview">${itemsPreviewHtml}</div>` : ''}

      ${need.dispatch_vehicle ? `
        <div class="card-dispatch-alert">
          <span><i data-lucide="truck"></i> <strong>${this.escapeHtml(need.dispatch_vehicle)}</strong> (${this.escapeHtml(need.assigned_team || 'Response Unit')})</span>
          <span>${need.dispatch_driver_contact ? `📞 ${this.escapeHtml(need.dispatch_driver_contact)}` : ''}</span>
        </div>
      ` : ''}

      <div class="card-meta-row">
        <div class="meta-item meta-location">
          <i data-lucide="map-pin"></i>
          <span>${this.escapeHtml(need.location_address || 'Area on map')}</span>
          ${tentativeHtml}
        </div>

        <div class="card-actions-group">
          <span class="meta-item" title="People Affected">
            <i data-lucide="users"></i> ${need.people_count || 1} people
          </span>
          <span class="comments-count-pill" title="Volunteer & Public Comments">
            <i data-lucide="message-square"></i> ${commentCount}
          </span>
          <span class="meta-item" style="color: var(--text-muted);">
            ${this.formatTimeAgo(need.created_at)}
          </span>
        </div>
      </div>
    `;

    return card;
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

  formatTimeOnly(isoString) {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '';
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

window.Dashboard = Dashboard;
