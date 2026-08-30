/**
 * ReliefPulse - Admin Edit Need & GIS Map Component (v2.8)
 * Allows Administrators and Coordinators to edit all details including headline, 
 * category, urgency, status, verification, items manifest, demographics, dispatch info,
 * and exact GIS map coordinates & precision perimeter.
 */

const EditNeedModal = {
  modal: null,
  form: null,
  repeaterContainer: null,
  coverUrlInput: null,
  coverFileInput: null,
  previewBox: null,
  previewImg: null,
  currentNeedId: null,

  init() {
    this.modal = document.getElementById('editNeedModal');
    this.form = document.getElementById('editNeedForm');
    this.repeaterContainer = document.getElementById('editItemsRepeaterContainer');
    this.coverUrlInput = document.getElementById('editFormCoverImageUrl');
    this.coverFileInput = document.getElementById('editFormCoverFileInput');
    this.previewBox = document.getElementById('editFormImagePreviewBox');
    this.previewImg = document.getElementById('editFormImagePreview');

    // Add Item Line button
    const btnAddItem = document.getElementById('btnEditAddItemRow');
    if (btnAddItem) {
      btnAddItem.addEventListener('click', () => this.addItemRow());
    }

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

    // Accuracy Precision change listener
    const precisionSelect = document.getElementById('editFormLocationPrecision');
    if (precisionSelect) {
      precisionSelect.addEventListener('change', () => {
        MapEngine.updatePickerRadius(null, null, 'editForm');
      });
    }

    // Image URL input listener
    if (this.coverUrlInput) {
      this.coverUrlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (val) {
          this.setPreviewImage(val);
        } else {
          this.clearPreviewImage();
        }
      });
    }

    // Image File input listener (Upload)
    if (this.coverFileInput) {
      this.coverFileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
          await this.handleFileUpload(file);
        }
      });
    }

    // Remove Preview Button
    const btnRemovePreview = document.getElementById('btnRemoveEditFormImage');
    if (btnRemovePreview) {
      btnRemovePreview.addEventListener('click', () => {
        this.clearPreviewImage();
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
    if (!this.modal) return;
    this.currentNeedId = needId;

    const need = await Store.getNeed(needId);
    if (!need) {
      Toast.error('Need not found or removed.');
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
    document.getElementById('editFormVerification').value = need.verification || 'UNVERIFIED';
    document.getElementById('editFormDescription').value = need.description || '';
    document.getElementById('editFormPeopleCount').value = need.people_count || 1;
    document.getElementById('editFormVulnerable').value = need.vulnerable_groups || '';
    document.getElementById('editFormContactName').value = need.contact_name || '';
    document.getElementById('editFormContactPhone').value = need.contact_phone || '';

    // Logistics & Dispatch
    document.getElementById('editFormAssignedTeam').value = need.assigned_team || '';
    document.getElementById('editFormDispatchStatus').value = need.dispatch_status || 'NONE';
    document.getElementById('editFormDispatchVehicle').value = need.dispatch_vehicle || '';
    document.getElementById('editFormDriverContact').value = need.dispatch_driver_contact || '';
    document.getElementById('editFormDispatchNotes').value = need.dispatch_notes || '';

    // Location & Coordinates
    document.getElementById('editFormLocationAddress').value = need.location_address || '';
    document.getElementById('editFormLocationPrecision').value = need.location_precision || 'TENTATIVE_500';
    
    const latInput = document.getElementById('editFormLat');
    const lngInput = document.getElementById('editFormLng');
    const coordsDisplay = document.getElementById('editFormCoordsDisplay');

    const latParsed = parseFloat(need.latitude);
    const lngParsed = parseFloat(need.longitude);
    const hasCoords = need.latitude && need.longitude && !isNaN(latParsed) && !isNaN(lngParsed) && !(latParsed === 0 && lngParsed === 0) && Math.abs(latParsed) > 0.001;

    if (hasCoords) {
      const latVal = latParsed.toFixed(5);
      const lngVal = lngParsed.toFixed(5);
      latInput.value = latVal;
      lngInput.value = lngVal;
      coordsDisplay.value = `${latVal}, ${lngVal}`;
    } else {
      latInput.value = '';
      lngInput.value = '';
      coordsDisplay.value = 'Unpinned (Text Location Only)';
    }

    // Cover Image
    if (need.cover_image) {
      this.coverUrlInput.value = need.cover_image;
      this.setPreviewImage(need.cover_image);
    } else {
      this.coverUrlInput.value = '';
      this.clearPreviewImage();
    }

    // Repeater Items
    this.repeaterContainer.innerHTML = '';
    const items = need.items || [];
    if (items.length > 0) {
      items.forEach(it => {
        this.addItemRow(it.item_name || it.name, it.quantity, it.unit, it.details);
      });
    } else {
      this.addItemRow('', '', 'units', '');
    }

    this.modal.classList.remove('hidden');

    // Initialize Map with current coordinates or Bidur Municipality default
    setTimeout(() => {
      const initialCoords = hasCoords ? [parseFloat(need.latitude), parseFloat(need.longitude)] : MapEngine.DEFAULT_CENTER;
      MapEngine.initPickerMap('editPickerMap', initialCoords, 'editForm');
      if (window.lucide) lucide.createIcons();
    }, 150);
  },

  close() {
    if (this.modal) this.modal.classList.add('hidden');
    this.currentNeedId = null;
  },

  addItemRow(name = '', quantity = '', unit = 'units', details = '') {
    const row = document.createElement('div');
    row.className = 'repeater-row';

    row.innerHTML = `
      <input type="text" class="form-control-sm item-name-input" placeholder="Item Name (e.g. Solar Lamp, Food Packs)" value="${this.escapeHtml(name)}" />
      <input type="text" class="form-control-sm item-qty-input" placeholder="Qty (e.g. 10)" value="${this.escapeHtml(quantity)}" />
      <input type="text" class="form-control-sm item-details-input" placeholder="Specs / Details (optional)" value="${this.escapeHtml(details)}" />
      <button type="button" class="btn-remove-row" title="Remove Item"><i data-lucide="trash-2"></i></button>
    `;

    const btnRemove = row.querySelector('.btn-remove-row');
    btnRemove.addEventListener('click', () => {
      row.remove();
    });

    this.repeaterContainer.appendChild(row);
    if (window.lucide) lucide.createIcons();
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
        Toast.error('GPS acquisition failed. Please ensure location permissions are enabled or click directly on the map.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  },

  setPreviewImage(url) {
    if (this.previewImg && this.previewBox) {
      this.previewImg.src = url;
      this.previewBox.classList.remove('hidden');
    }
  },

  clearPreviewImage() {
    if (this.previewImg && this.previewBox) {
      this.previewImg.src = '';
      this.previewBox.classList.add('hidden');
    }
    if (this.coverUrlInput) this.coverUrlInput.value = '';
    if (this.coverFileInput) this.coverFileInput.value = '';
  },

  async handleFileUpload(file) {
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      Toast.error('Image file too large. Maximum allowed size is 8MB.');
      return;
    }

    Toast.info('Uploading image to server...');
    const formData = new FormData();
    formData.append('image', file);

    try {
      const res = await fetch('api/upload.php', {
        method: 'POST',
        headers: Store.getAdminHeaders ? Store.getAdminHeaders() : {},
        body: formData
      });
      const data = await res.json();
      if (data && data.success && data.data && data.data.url) {
        this.coverUrlInput.value = data.data.url;
        this.setPreviewImage(data.data.url);
        Toast.success('Image uploaded and attached successfully!');
      } else {
        throw new Error(data.message || 'Upload failed');
      }
    } catch (e) {
      // Fallback local base64 preview
      const reader = new FileReader();
      reader.onload = (ev) => {
        this.coverUrlInput.value = ev.target.result;
        this.setPreviewImage(ev.target.result);
        Toast.info('Image loaded in local preview.');
      };
      reader.readAsDataURL(file);
    }
  },

  async handleSubmit(e) {
    e.preventDefault();
    if (!this.currentNeedId) return;

    const btnSubmit = document.getElementById('btnSaveEditNeed');
    const originalText = btnSubmit ? btnSubmit.innerHTML : '';
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<span class="spinner-sm"></span> Saving Changes...';
    }

    try {
      const latVal = document.getElementById('editFormLat').value.trim();
      const lngVal = document.getElementById('editFormLng').value.trim();
      const lat = (latVal !== '' && !isNaN(parseFloat(latVal)) && parseFloat(latVal) !== 0) ? parseFloat(latVal) : null;
      const lng = (lngVal !== '' && !isNaN(parseFloat(lngVal)) && parseFloat(lngVal) !== 0) ? parseFloat(lngVal) : null;

      // Collect item rows
      const items = [];
      const rows = this.repeaterContainer.querySelectorAll('.repeater-row');
      rows.forEach(r => {
        const name = r.querySelector('.item-name-input').value.trim();
        const quantity = r.querySelector('.item-qty-input').value.trim() || '1';
        const details = r.querySelector('.item-details-input').value.trim();
        if (name) {
          items.push({ item_name: name, name: name, quantity, unit: 'units', details });
        }
      });

      const payload = {
        title: document.getElementById('editFormTitle').value.trim(),
        category: document.getElementById('editFormCategory').value,
        urgency: document.getElementById('editFormUrgency').value,
        status: document.getElementById('editFormStatus').value,
        verification: document.getElementById('editFormVerification').value,
        description: document.getElementById('editFormDescription').value.trim(),
        people_count: parseInt(document.getElementById('editFormPeopleCount').value) || 1,
        vulnerable_groups: document.getElementById('editFormVulnerable').value.trim(),
        location_address: document.getElementById('editFormLocationAddress').value.trim(),
        location_precision: document.getElementById('editFormLocationPrecision').value,
        latitude: lat,
        longitude: lng,
        contact_name: document.getElementById('editFormContactName').value.trim(),
        contact_phone: document.getElementById('editFormContactPhone').value.trim(),
        cover_image: this.coverUrlInput ? this.coverUrlInput.value.trim() : '',
        assigned_team: document.getElementById('editFormAssignedTeam').value.trim(),
        dispatch_status: document.getElementById('editFormDispatchStatus').value,
        dispatch_vehicle: document.getElementById('editFormDispatchVehicle').value.trim(),
        dispatch_driver_contact: document.getElementById('editFormDriverContact').value.trim(),
        dispatch_notes: document.getElementById('editFormDispatchNotes').value.trim(),
        items: items
      };

      await Store.updateNeedFull(this.currentNeedId, payload);
      Toast.success('Need assessment and map location updated successfully!');

      this.close();

      // If NeedDetail modal is currently open for this need, re-render it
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
