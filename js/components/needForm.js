/**
 * ReliefPulse - Record Need Assessment Form Component (v2.7)
 * Streamlined Intake: Only Headline Mandatory. Freeform Text Location. Optional Map Pinning.
 */

const NeedForm = {
  modal: null,
  form: null,
  repeaterContainer: null,
  coverUrlInput: null,
  coverFileInput: null,
  previewBox: null,
  previewImg: null,
  captchaChallengeText: null,
  captchaAnswerInput: null,
  captchaTokenInput: null,
  currentCaptchaExpected: null,

  init() {
    this.modal = document.getElementById('recordNeedModal');
    this.form = document.getElementById('needForm');
    this.repeaterContainer = document.getElementById('itemsRepeaterContainer');
    this.coverUrlInput = document.getElementById('formCoverImageUrl');
    this.coverFileInput = document.getElementById('formCoverFileInput');
    this.previewBox = document.getElementById('formImagePreviewBox');
    this.previewImg = document.getElementById('formImagePreview');
    this.captchaChallengeText = document.getElementById('captchaChallengeText');
    this.captchaAnswerInput = document.getElementById('formCaptchaAnswer');
    this.captchaTokenInput = document.getElementById('formCaptchaToken');

    // Add Item Button
    const btnAddItem = document.getElementById('btnAddItemRow');
    if (btnAddItem) {
      btnAddItem.addEventListener('click', () => this.addItemRow());
    }

    // Refresh Captcha Challenge Button
    const btnRefreshCaptcha = document.getElementById('btnRefreshCaptcha');
    if (btnRefreshCaptcha) {
      btnRefreshCaptcha.addEventListener('click', () => this.generateCaptcha());
    }

    // Geolocation GPS button
    const btnGeolocate = document.getElementById('btnGeolocateMe');
    if (btnGeolocate) {
      btnGeolocate.addEventListener('click', () => this.handleGeolocation());
    }

    // Clear Map Pin Button
    const btnClearPin = document.getElementById('btnClearMapPin');
    if (btnClearPin) {
      btnClearPin.addEventListener('click', () => MapEngine.clearPickerPin());
    }

    // Accuracy Precision change listener
    const precisionSelect = document.getElementById('formLocationPrecision');
    if (precisionSelect) {
      precisionSelect.addEventListener('change', () => {
        MapEngine.updatePickerRadius();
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
    const btnRemovePreview = document.getElementById('btnRemoveFormImage');
    if (btnRemovePreview) {
      btnRemovePreview.addEventListener('click', () => {
        this.clearPreviewImage();
      });
    }

    // Modal Close buttons
    const btnClose = document.getElementById('btnCloseRecordModal');
    const btnCancel = document.getElementById('btnCancelRecord');
    if (btnClose) btnClose.addEventListener('click', () => this.close());
    if (btnCancel) btnCancel.addEventListener('click', () => this.close());

    // Form Submit
    if (this.form) {
      this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    }
  },

  async open() {
    if (!this.modal) return;
    this.modal.classList.remove('hidden');

    this.form.reset();
    this.repeaterContainer.innerHTML = '';
    this.clearPreviewImage();

    // Clear location fields
    const latInput = document.getElementById('formLat');
    const lngInput = document.getElementById('formLng');
    const coordsDisplay = document.getElementById('formCoordsDisplay');
    if (latInput) latInput.value = '';
    if (lngInput) lngInput.value = '';
    if (coordsDisplay) coordsDisplay.value = '';

    // 1 Optional blank item row by default
    this.addItemRow('', '', 'units', '');

    // Focus main headline
    const titleInput = document.getElementById('formTitle');
    if (titleInput) {
      setTimeout(() => titleInput.focus(), 100);
    }

    // Generate Auto Captcha
    await this.generateCaptcha();

    setTimeout(() => {
      MapEngine.initPickerMap('pickerMap'); // Starts unpinned
      if (window.lucide) lucide.createIcons();
    }, 150);
  },

  close() {
    if (this.modal) this.modal.classList.add('hidden');
  },

  async generateCaptcha() {
    try {
      const res = await fetch('api/captcha.php');
      const data = await res.json();
      if (data && data.success && data.data) {
        if (this.captchaChallengeText) this.captchaChallengeText.textContent = data.data.question;
        if (this.captchaTokenInput) this.captchaTokenInput.value = data.data.token;
        if (this.captchaAnswerInput) this.captchaAnswerInput.value = '';
        return;
      }
    } catch (e) {
      // Fallback local math generator
    }

    const n1 = Math.floor(Math.random() * 12) + 3;
    const n2 = Math.floor(Math.random() * 8) + 2;
    const ans = n1 + n2;
    this.currentCaptchaExpected = ans;
    if (this.captchaChallengeText) this.captchaChallengeText.textContent = `Security Check: ${n1} + ${n2} = ?`;
    if (this.captchaTokenInput) this.captchaTokenInput.value = 'LOCAL_' + ans;
    if (this.captchaAnswerInput) this.captchaAnswerInput.value = '';
  },

  addItemRow(name = '', quantity = '', unit = 'units', details = '') {
    const row = document.createElement('div');
    row.className = 'repeater-row';

    row.innerHTML = `
      <input type="text" class="form-control-sm item-name-input" placeholder="Item Name (e.g. Solar Lamp, Boat, Insulin)" value="${name}" />
      <input type="text" class="form-control-sm item-qty-input" placeholder="Qty (e.g. 5)" value="${quantity}" />
      <input type="text" class="form-control-sm item-details-input" placeholder="Specs / Details (optional)" value="${details}" />
      <button type="button" class="btn-remove-row" title="Remove Item"><i data-lucide="trash-2"></i></button>
    `;

    const btnRemove = row.querySelector('.btn-remove-row');
    btnRemove.addEventListener('click', () => {
      row.remove();
    });

    this.repeaterContainer.appendChild(row);
    if (window.lucide) lucide.createIcons();
  },

  setPreviewImage(url) {
    if (this.previewImg && this.previewBox) {
      this.previewImg.src = url;
      this.previewBox.classList.remove('hidden');
    }
  },

  clearPreviewImage() {
    if (this.coverUrlInput) this.coverUrlInput.value = '';
    if (this.coverFileInput) this.coverFileInput.value = '';
    if (this.previewBox) this.previewBox.classList.add('hidden');
    if (this.previewImg) this.previewImg.src = '';
  },

  async handleFileUpload(file) {
    Toast.info('Uploading photo...');
    const formData = new FormData();
    formData.append('photo', file);

    try {
      const res = await fetch('api/upload.php', {
        method: 'POST',
        body: formData
      });
      const json = await res.json();
      if (json && json.success) {
        this.coverUrlInput.value = json.data.url;
        this.setPreviewImage(json.data.url);
        Toast.success('Photo uploaded successfully!');
      } else {
        const reader = new FileReader();
        reader.onload = (e) => {
          this.coverUrlInput.value = e.target.result;
          this.setPreviewImage(e.target.result);
          Toast.success('Photo attached locally!');
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      const reader = new FileReader();
      reader.onload = (e) => {
        this.coverUrlInput.value = e.target.result;
        this.setPreviewImage(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  },

  handleGeolocation() {
    if (!navigator.geolocation) {
      Toast.error('Geolocation is not supported by your browser.');
      return;
    }

    Toast.info('Acquiring current GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        MapEngine.setPickerCoordinates(latitude, longitude);
        Toast.success(`GPS Location acquired: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
      },
      (err) => {
        console.warn('Geolocation error:', err);
        Toast.error('Unable to fetch GPS position. You can click anywhere on the map to pin location.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  },

  async handleSubmit(e) {
    e.preventDefault();

    // 1. Verify Auto Captcha
    const captchaAnswer = this.captchaAnswerInput.value.trim();
    const captchaToken = this.captchaTokenInput.value.trim();

    if (!captchaAnswer) {
      Toast.error('Please solve the security verification challenge.');
      this.captchaAnswerInput.focus();
      return;
    }

    if (captchaToken.startsWith('LOCAL_')) {
      const expected = parseInt(captchaToken.replace('LOCAL_', ''));
      if (parseInt(captchaAnswer) !== expected) {
        Toast.error('Incorrect security verification answer. Please try again.');
        await this.generateCaptcha();
        return;
      }
    }

    // 2. Main Headline is the only mandatory field
    const title = document.getElementById('formTitle').value.trim();
    if (!title) {
      Toast.error('Please provide at least a brief assessment headline.');
      document.getElementById('formTitle').focus();
      return;
    }

    const category = document.getElementById('formCategory').value || 'other';
    const urgency = document.getElementById('formUrgency').value || 'HIGH';
    const description = document.getElementById('formDescription').value.trim() || title;
    const peopleCount = parseInt(document.getElementById('formPeopleCount').value) || 1;
    const vulnerable = document.getElementById('formVulnerable').value.trim() || '';
    const coverImage = (this.coverUrlInput ? this.coverUrlInput.value.trim() : '');
    const contactName = document.getElementById('formContactName').value.trim() || 'Field Caller / Informant';
    const contactPhone = document.getElementById('formContactPhone').value.trim() || 'Not provided';
    
    // Freeform text location (Default if empty)
    const locationAddress = document.getElementById('formLocationAddress').value.trim() || 'Location details pending field confirmation';
    const locationPrecision = document.getElementById('formLocationPrecision').value || 'TENTATIVE_500';

    // Optional GPS Lat/Lng (null if user didn't pin)
    const latVal = document.getElementById('formLat').value.trim();
    const lngVal = document.getElementById('formLng').value.trim();
    const lat = (latVal && !isNaN(parseFloat(latVal)) && parseFloat(latVal) !== 0) ? parseFloat(latVal) : null;
    const lng = (lngVal && !isNaN(parseFloat(lngVal)) && parseFloat(lngVal) !== 0) ? parseFloat(lngVal) : null;

    const itemRows = this.repeaterContainer.querySelectorAll('.repeater-row');
    const items = [];
    itemRows.forEach(row => {
      const name = row.querySelector('.item-name-input').value.trim();
      const qty = row.querySelector('.item-qty-input').value.trim();
      const details = row.querySelector('.item-details-input').value.trim();
      if (name) {
        items.push({ item_name: name, quantity: qty || '1', details: details });
      }
    });

    const payload = {
      title,
      category,
      urgency,
      description,
      people_count: peopleCount,
      vulnerable_groups: vulnerable,
      cover_image: coverImage,
      contact_name: contactName,
      contact_phone: contactPhone,
      location_address: locationAddress,
      location_precision: locationPrecision,
      latitude: lat,
      longitude: lng,
      items,
      captcha_token: captchaToken,
      captcha_answer: captchaAnswer
    };

    const submitBtn = document.getElementById('btnSubmitNeed');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = 'Submitting Need...';
    }

    try {
      const res = await Store.createNeed(payload);
      Toast.success('Need recorded successfully! Registered in triage queue.');
      this.close();
      
      if (res && res.data && res.data.id) {
        setTimeout(() => {
          NeedDetail.open(res.data.id);
        }, 300);
      }
    } catch (error) {
      console.error(error);
      Toast.error('Failed to submit need: ' + error.message);
      await this.generateCaptcha();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="send"></i> Submit & Register Assessment';
        if (window.lucide) lucide.createIcons();
      }
    }
  }
};

window.NeedForm = NeedForm;
