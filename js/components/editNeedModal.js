/**
 * ReliefPulse - Streamlined Admin Edit Modal (v3.0)
 * Simple, fast editing for Title, Category, Priority, Status, Description, Contact, and Map Pin.
 */

const EditNeedModal = {
  modal: null,
  form: null,
  currentNeedId: null,

  init() {
    this.modal = document.getElementById('editNeedModal');
    this.form = document.getElementById('editNeedForm');

    // Geolocation GPS button
    const btnGeolocate = document.getElementById('btnEditGeolocateMe');
    if (btnGeolocate) {
      btnGeolocate.addEventListener('click', () => this.handleGeolocation());
    }

    // Clear Map Pin Button
    const btnClearPin = document.getElementById('btnEditClearMapPin');
    if (btnClearPin) {
      btnClearPin.addEventListener('click', () => MapEngine.clearPickerPin('editForm'));
    }

    // Auto-Find Location on Map while typing
    const editLocInput = document.getElementById('editFormLocationAddress');
    const btnEditFindLoc = document.getElementById('btnEditFindLocationOnMap');
    let editDebounceTimer = null;

    if (editLocInput) {
      editLocInput.addEventListener('input', () => {
        clearTimeout(editDebounceTimer);
        editDebounceTimer = setTimeout(() => {
          const val = editLocInput.value.trim();
          if (val.length >= 3) {
            MapEngine.searchAndPinLocation(val, 'editForm');
          }
        }, 750);
      });

      editLocInput.addEventListener('change', () => {
        const val = editLocInput.value.trim();
        if (val.length >= 3) {
          MapEngine.searchAndPinLocation(val, 'editForm');
        }
      });
    }

    if (btnEditFindLoc && editLocInput) {
      btnEditFindLoc.addEventListener('click', () => {
        const val = editLocInput.value.trim();
        if (val) {
          MapEngine.searchAndPinLocation(val, 'editForm');
        } else {
          Toast.info('Please type a location name or landmark first.');
          editLocInput.focus();
        }
      });
    }

    // Modal Close buttons
    const btnClose = document.getElementById('btnCloseEditModal');
    const btnCancel = document.getElementById('btnCancelEditNeed');
    if (btnClose) btnClose.addEventListener('click', () => this.close());
    if (btnCancel) btnCancel.addEventListener('click', () => this.close());

    // Form Submit
    if (this.form) {
      this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    }
  },

  async open(needId) {
    if (!this.modal) this.modal = document.getElementById('editNeedModal');
    if (!this.form) this.form = document.getElementById('editNeedForm');
    if (!this.modal) return;

    this.currentNeedId = parseInt(needId);

    const need = await Store.getNeed(needId);
    if (!need) {
      Toast.error('Need assessment not found.');
      return;
    }

    // Pre-populate fields
    document.getElementById('editFormNeedId').value = need.id;
    const refBadge = document.getElementById('editModalRefCode');
    if (refBadge) refBadge.textContent = need.reference_code || ('REQ-' + need.id);

    document.getElementById('editFormTitle').value = need.title || '';
    document.getElementById('editFormCategory').value = need.category || 'other';
    document.getElementById('editFormUrgency').value = need.urgency || 'HIGH';
    document.getElementById('editFormStatus').value = need.status || 'OPEN';
    document.getElementById('editFormDescription').value = need.description || '';
    document.getElementById('editFormContactName').value = need.contact_name || '';
    document.getElementById('editFormContactPhone').value = need.contact_phone || '';
    document.getElementById('editFormLocationAddress').value = need.location_address || '';
    
    const latInput = document.getElementById('editFormLat');
    const lngInput = document.getElementById('editFormLng');
    const coordsDisplay = document.getElementById('editFormCoordsDisplay');

    const latParsed = parseFloat(need.latitude);
    const lngParsed = parseFloat(need.longitude);
    const hasCoords = need.latitude && need.longitude && !isNaN(latParsed) && !isNaN(lngParsed) && !(latParsed === 0 && lngParsed === 0) && Math.abs(latParsed) > 0.001;

    if (hasCoords) {
      const latVal = latParsed.toFixed(5);
      const lngVal = lngParsed.toFixed(5);
      if (latInput) latInput.value = latVal;
      if (lngInput) lngInput.value = lngVal;
      if (coordsDisplay) coordsDisplay.value = `${latVal}, ${lngVal}`;
    } else {
      if (latInput) latInput.value = '';
      if (lngInput) lngInput.value = '';
      if (coordsDisplay) coordsDisplay.value = 'Unpinned (Text Location Only)';
    }

    this.modal.classList.remove('hidden');

    // Initialize Map with current coordinates or Bidur Municipality default
    setTimeout(() => {
      const initialCoords = hasCoords ? [latParsed, lngParsed] : MapEngine.DEFAULT_CENTER;
      MapEngine.initPickerMap('editPickerMap', initialCoords, 'editForm');
      if (window.lucide) lucide.createIcons();
    }, 150);
  },

  close() {
    if (this.modal) this.modal.classList.add('hidden');
    this.currentNeedId = null;
  },

  handleGeolocation() {
    if (!navigator.geolocation) {
      Toast.warning('Geolocation is not supported by your browser.');
      return;
    }

    Toast.info('Acquiring current GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        MapEngine.setPickerCoordinates(latitude, longitude, 'editForm');
        Toast.success(`GPS Location acquired: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
      },
      (err) => {
        Toast.error('GPS acquisition failed. Click directly on the map to pin.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  },

  async handleSubmit(e) {
    e.preventDefault();
    if (!this.currentNeedId) return;

    const btnSubmit = document.getElementById('btnSaveEditNeed');
    const originalText = btnSubmit ? btnSubmit.innerHTML : '';
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<span class="spinner-sm"></span> Saving...';
    }

    try {
      const latVal = document.getElementById('editFormLat').value.trim();
      const lngVal = document.getElementById('editFormLng').value.trim();
      const lat = (latVal !== '' && !isNaN(parseFloat(latVal)) && parseFloat(latVal) !== 0) ? parseFloat(latVal) : null;
      const lng = (lngVal !== '' && !isNaN(parseFloat(lngVal)) && parseFloat(lngVal) !== 0) ? parseFloat(lngVal) : null;

      const payload = {
        title: document.getElementById('editFormTitle').value.trim(),
        category: document.getElementById('editFormCategory').value,
        urgency: document.getElementById('editFormUrgency').value,
        status: document.getElementById('editFormStatus').value,
        description: document.getElementById('editFormDescription').value.trim(),
        location_address: document.getElementById('editFormLocationAddress').value.trim(),
        latitude: lat,
        longitude: lng,
        contact_name: document.getElementById('editFormContactName').value.trim(),
        contact_phone: document.getElementById('editFormContactPhone').value.trim()
      };

      await Store.updateNeedFull(this.currentNeedId, payload);
      Toast.success('Need assessment and map location updated successfully!');

      this.close();

      // If NeedDetail modal is currently open, re-render it
      if (window.NeedDetail && NeedDetail.currentNeedId === this.currentNeedId) {
        await NeedDetail.render();
      }
    } catch (err) {
      Toast.error(`Update failed: ${err.message}`);
    } finally {
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = originalText;
      }
    }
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

window.EditNeedModal = EditNeedModal;
