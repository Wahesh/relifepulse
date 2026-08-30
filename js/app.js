/**
 * ReliefPulse - Application Bootstrap & Coordinator Authentication (v2.6)
 * Strict Admin-Only Controls for Mapbox Configuration, Verification, Triage, and Dispatch Updates
 */

const App = {
  isAdminMode: false,
  loginModal: null,
  loginForm: null,
  passcodeInput: null,
  loginErrorEl: null,

  async init() {
    console.log('Initializing ReliefPulse Enterprise Platform v2.6...');

    this.loginModal = document.getElementById('adminLoginModal');
    this.loginForm = document.getElementById('adminLoginForm');
    this.passcodeInput = document.getElementById('adminPasscodeInput');
    this.loginErrorEl = document.getElementById('adminLoginError');

    // 1. Initialize Main GIS Map
    MapEngine.initMainMap('mainMap');

    // 2. Initialize UI Components
    Dashboard.init();
    NeedForm.init();
    EditNeedModal.init();
    NeedDetail.init();

    // 3. Bind Global Navigation & Mapbox Events
    this.bindGlobalEvents();
    this.bindMapboxEvents();
    this.bindLoginModalEvents();

    // 4. Initial Data Load
    await Store.init();

    // 5. Restore previous admin session if valid
    if (Store.adminKey) {
      this.enableAdminMode();
    } else {
      this.disableAdminMode();
    }

    // 6. Initialize Lucide vector icons
    if (window.lucide) {
      lucide.createIcons();
    }
  },

  bindLoginModalEvents() {
    const btnClose = document.getElementById('btnCloseAdminLoginModal');
    const btnCancel = document.getElementById('btnCancelAdminLogin');

    if (btnClose) btnClose.addEventListener('click', () => this.closeLoginModal());
    if (btnCancel) btnCancel.addEventListener('click', () => this.closeLoginModal());

    if (this.loginForm) {
      this.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.handleLoginSubmit();
      });
    }
  },

  openLoginModal() {
    if (!this.loginModal) return;
    this.loginModal.classList.remove('hidden');
    if (this.passcodeInput) {
      this.passcodeInput.value = '';
      setTimeout(() => this.passcodeInput.focus(), 100);
    }
    if (this.loginErrorEl) {
      this.loginErrorEl.classList.add('hidden');
      this.loginErrorEl.textContent = '';
    }
    if (window.lucide) lucide.createIcons();
  },

  closeLoginModal() {
    if (this.loginModal) this.loginModal.classList.add('hidden');
  },

  async handleLoginSubmit() {
    const passcode = this.passcodeInput ? this.passcodeInput.value.trim() : '';
    const submitBtn = document.getElementById('btnSubmitAdminLogin');

    if (!passcode) {
      if (this.loginErrorEl) {
        this.loginErrorEl.textContent = 'Please enter your coordinator passcode.';
        this.loginErrorEl.classList.remove('hidden');
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = 'Authenticating...';
    }

    try {
      const isValid = await Store.verifyAdminKey(passcode);
      if (isValid) {
        this.closeLoginModal();
        this.enableAdminMode();
        Toast.success('Coordinator access granted. Official verification and dispatch controls enabled.');
      } else {
        if (this.loginErrorEl) {
          this.loginErrorEl.textContent = 'Invalid coordinator passcode. Access denied.';
          this.loginErrorEl.classList.remove('hidden');
        }
        if (this.passcodeInput) this.passcodeInput.select();
      }
    } catch (err) {
      if (this.loginErrorEl) {
        this.loginErrorEl.textContent = 'Authentication error: ' + (err.message || 'Server unreachable');
        this.loginErrorEl.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="log-in"></i> Authenticate & Enter';
        if (window.lucide) lucide.createIcons();
      }
    }
  },

  bindGlobalEvents() {
    // Record Need Modal Triggers
    const btnOpenNeed = document.getElementById('btnOpenNeedModal');
    const btnQuickRecord = document.getElementById('btnQuickRecord');

    if (btnOpenNeed) {
      btnOpenNeed.addEventListener('click', () => NeedForm.open());
    }
    if (btnQuickRecord) {
      btnQuickRecord.addEventListener('click', () => NeedForm.open());
    }

    // Coordinator / Admin Mode Switch
    const btnAdminToggle = document.getElementById('btnAdminToggle');
    const btnExitAdmin = document.getElementById('btnExitAdmin');

    if (btnAdminToggle) {
      btnAdminToggle.addEventListener('click', () => {
        if (this.isAdminMode) {
          this.disableAdminMode();
        } else {
          this.openLoginModal();
        }
      });
    }

    if (btnExitAdmin) {
      btnExitAdmin.addEventListener('click', () => this.disableAdminMode());
    }

    // Data Menu Dropdown
    const btnDataMenu = document.getElementById('btnDataMenu');
    const dataDropdown = document.getElementById('dataMenuDropdown');

    if (btnDataMenu && dataDropdown) {
      btnDataMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        dataDropdown.classList.toggle('hidden');
      });

      document.addEventListener('click', (e) => {
        if (!btnDataMenu.contains(e.target) && !dataDropdown.contains(e.target)) {
          dataDropdown.classList.add('hidden');
        }
      });
    }

    // Configure Mapbox Key Trigger (Strict Admin Only)
    const btnConfigureMapbox = document.getElementById('btnConfigureMapbox');
    if (btnConfigureMapbox) {
      btnConfigureMapbox.addEventListener('click', () => {
        if (dataDropdown) dataDropdown.classList.add('hidden');
        if (!this.isAdminMode) {
          Toast.error('Coordinator authentication required to configure Mapbox credentials.');
          this.openLoginModal();
          return;
        }
        this.promptMapboxKey();
      });
    }

    // Data Export (Publicly Available for open relief coordination)
    const btnExport = document.getElementById('btnExportData');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        Store.exportDataAsJSON();
        if (dataDropdown) dataDropdown.classList.add('hidden');
      });
    }

    // Data Import (Strict Admin Only)
    const btnImportTrigger = document.getElementById('btnImportTrigger');
    const fileInput = document.getElementById('importFileInput');

    if (btnImportTrigger && fileInput) {
      btnImportTrigger.addEventListener('click', () => {
        if (!this.isAdminMode) {
          Toast.error('Coordinator authentication required to import backup data.');
          this.openLoginModal();
          return;
        }
        fileInput.click();
        if (dataDropdown) dataDropdown.classList.add('hidden');
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          Store.importDataFromJSON(file);
        }
      });
    }

    // Reset Demo Data (Strict Admin Only)
    const btnResetDemo = document.getElementById('btnResetDemoData');
    if (btnResetDemo) {
      btnResetDemo.addEventListener('click', () => {
        if (!this.isAdminMode) {
          Toast.error('Coordinator authentication required to reset database.');
          this.openLoginModal();
          return;
        }
        if (confirm('Reset database records to the standard official sample dataset?')) {
          Store.resetToSeedData();
          Toast.info('Registry reset to default initial state.');
          if (dataDropdown) dataDropdown.classList.add('hidden');
        }
      });
    }

    // Escape key modal closer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        NeedForm.close();
        if (window.EditNeedModal) EditNeedModal.close();
        NeedDetail.close();
        this.closeLoginModal();
        const fulfillModal = document.getElementById('fulfillModal');
        if (fulfillModal) fulfillModal.classList.add('hidden');
        const lightbox = document.getElementById('photoLightboxModal');
        if (lightbox) lightbox.classList.add('hidden');
      }
    });
  },

  bindMapboxEvents() {
    const styleBtns = document.querySelectorAll('.map-style-btn');
    styleBtns.forEach(btn => {
      if (btn.dataset.style === MapEngine.currentStyle) {
        styleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }

      btn.addEventListener('click', () => {
        styleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        MapEngine.setMapStyle(btn.dataset.style);
      });
    });
  },

  promptMapboxKey() {
    if (!this.isAdminMode) {
      Toast.error('Coordinator authorization required.');
      this.openLoginModal();
      return;
    }

    const current = MapEngine.MAPBOX_TOKEN.includes('YOUR_MAPBOX') ? '' : MapEngine.MAPBOX_TOKEN;
    const token = prompt('Enter your Mapbox Access Token (starts with pk...):', current);
    if (token !== null && token.trim()) {
      MapEngine.setMapboxToken(token.trim());
    }
  },

  enableAdminMode() {
    this.isAdminMode = true;
    const btn = document.getElementById('btnAdminToggle');
    const btnText = document.getElementById('adminToggleText');
    const banner = document.getElementById('adminBanner');

    if (btn) btn.classList.add('active');
    if (btnText) btnText.textContent = 'Coordinator Mode: ON';
    if (banner) banner.classList.remove('hidden');

    // Show admin-only menu items
    document.querySelectorAll('.admin-only-item').forEach(el => el.classList.remove('hidden'));

    if (NeedDetail.currentNeedId) {
      NeedDetail.render();
    }
    if (window.Dashboard && Store.filteredNeeds) {
      Dashboard.renderNeedsList(Store.filteredNeeds);
    }
    if (window.lucide) lucide.createIcons();
  },

  disableAdminMode() {
    this.isAdminMode = false;
    Store.clearAdminKey();

    const btn = document.getElementById('btnAdminToggle');
    const btnText = document.getElementById('adminToggleText');
    const banner = document.getElementById('adminBanner');

    if (btn) btn.classList.remove('active');
    if (btnText) btnText.textContent = 'Coordinator Mode: OFF';
    if (banner) banner.classList.add('hidden');

    // Hide admin-only menu items
    document.querySelectorAll('.admin-only-item').forEach(el => el.classList.add('hidden'));

    if (NeedDetail.currentNeedId) {
      NeedDetail.render();
    }
    if (window.Dashboard && Store.filteredNeeds) {
      Dashboard.renderNeedsList(Store.filteredNeeds);
    }
    if (window.lucide) lucide.createIcons();
  }
};

window.App = App;

// Bootstrap upon DOM ready
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
