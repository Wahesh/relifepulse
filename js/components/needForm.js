/**
 * ReliefPulse - Streamlined Record Need Form (v3.0)
 * Clean, fast intake focused purely on Title, Description, Map Location, and Contact.
 */

const NeedForm = {
  modal: null,
  form: null,
  captchaChallengeText: null,
  captchaAnswerInput: null,
  captchaTokenInput: null,
  currentCaptchaExpected: null,

  init() {
    this.modal = document.getElementById('recordNeedModal');
    this.form = document.getElementById('needForm');
    this.captchaChallengeText = document.getElementById('captchaChallengeText');
    this.captchaAnswerInput = document.getElementById('formCaptchaAnswer');
    this.captchaTokenInput = document.getElementById('formCaptchaToken');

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

    // Auto-Find Location on Map while typing
    const locInput = document.getElementById('formLocationAddress');
    const btnFindLoc = document.getElementById('btnFindLocationOnMap');
    let debounceTimer = null;

    if (locInput) {
      locInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const val = locInput.value.trim();
          if (val.length >= 3) {
            MapEngine.searchAndPinLocation(val, 'form');
          }
        }, 750);
      });

      locInput.addEventListener('change', () => {
        const val = locInput.value.trim();
        if (val.length >= 3) {
          MapEngine.searchAndPinLocation(val, 'form');
        }
      });
    }

    if (btnFindLoc && locInput) {
      btnFindLoc.addEventListener('click', () => {
        const val = locInput.value.trim();
        if (val) {
          MapEngine.searchAndPinLocation(val, 'form');
        } else {
          Toast.info('Please type a location name or landmark first.');
          locInput.focus();
        }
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

    // Clear location fields
    const latInput = document.getElementById('formLat');
    const lngInput = document.getElementById('formLng');
    const coordsDisplay = document.getElementById('formCoordsDisplay');
    if (latInput) latInput.value = '';
    if (lngInput) lngInput.value = '';
    if (coordsDisplay) coordsDisplay.value = '';

    // Focus main headline
    const titleInput = document.getElementById('formTitle');
    if (titleInput) {
      setTimeout(() => titleInput.focus(), 100);
    }

    // Generate Auto Captcha
    await this.generateCaptcha();

    setTimeout(() => {
      MapEngine.initPickerMap('pickerMap'); // Starts unpinned with default Bidur center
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
    if (this.captchaChallengeText) this.captchaChallengeText.textContent = `${n1} + ${n2} = ?`;
    if (this.captchaTokenInput) this.captchaTokenInput.value = 'LOCAL_' + ans;
    if (this.captchaAnswerInput) this.captchaAnswerInput.value = '';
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
        Toast.error('Unable to fetch GPS position. Click directly on the map to pin.');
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
      Toast.error('Please solve the verification check.');
      this.captchaAnswerInput.focus();
      return;
    }

    if (captchaToken.startsWith('LOCAL_')) {
      const expected = parseInt(captchaToken.replace('LOCAL_', ''));
      if (parseInt(captchaAnswer) !== expected) {
        Toast.error('Incorrect verification answer. Please try again.');
        await this.generateCaptcha();
        return;
      }
    }

    // 2. Title is required
    const title = document.getElementById('formTitle').value.trim();
    if (!title) {
      Toast.error('Please enter an assessment title.');
      document.getElementById('formTitle').focus();
      return;
    }

    const category = document.getElementById('formCategory').value || 'other';
    const urgency = document.getElementById('formUrgency').value || 'HIGH';
    const description = document.getElementById('formDescription').value.trim() || title;
    const contactName = document.getElementById('formContactName').value.trim();
    const contactPhone = document.getElementById('formContactPhone').value.trim();
    const locationAddress = document.getElementById('formLocationAddress').value.trim() || 'Location pending field confirmation';

    // Optional GPS Lat/Lng (null if user didn't pin)
    const latVal = document.getElementById('formLat').value.trim();
    const lngVal = document.getElementById('formLng').value.trim();
    const lat = (latVal && !isNaN(parseFloat(latVal)) && parseFloat(latVal) !== 0) ? parseFloat(latVal) : null;
    const lng = (lngVal && !isNaN(parseFloat(lngVal)) && parseFloat(lngVal) !== 0) ? parseFloat(lngVal) : null;

    const payload = {
      title,
      category,
      urgency,
      description,
      contact_name: contactName,
      contact_phone: contactPhone,
      location_address: locationAddress,
      latitude: lat,
      longitude: lng,
      captcha_token: captchaToken,
      captcha_answer: captchaAnswer
    };

    const submitBtn = document.getElementById('btnSubmitNeed');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-sm"></span> Submitting...';
    }

    try {
      const res = await Store.createNeed(payload);
      Toast.success('Need assessment posted successfully!');
      this.close();
      
      if (res && res.data && res.data.id) {
        setTimeout(() => {
          NeedDetail.open(res.data.id);
        }, 300);
      }
    } catch (error) {
      console.error(error);
      Toast.error('Failed to submit: ' + error.message);
      await this.generateCaptcha();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="send"></i> Post Need Assessment';
        if (window.lucide) lucide.createIcons();
      }
    }
  }
};

window.NeedForm = NeedForm;
