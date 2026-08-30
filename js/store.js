/**
 * ReliefPulse - Unified Data Store & API Client (v2.4)
 * Connects to PHP/MySQL backend with local offline resilience, captcha support & dynamic admin authentication
 */

const Store = {
  needs: [],
  stats: null,
  adminKey: sessionStorage.getItem('reliefpulse_admin_key') || '',
  activeFilters: {
    category: 'ALL',
    urgency: 'ALL',
    status: 'ALL',
    search: '',
    sort: 'urgency'
  },
  listeners: [],
  isOnlineBackend: true,

  async init() {
    try {
      const isHealthy = await this.checkBackendHealth();
      if (isHealthy) {
        this.isOnlineBackend = true;
        await this.refresh();
      } else {
        this.useLocalStorageFallback();
      }
    } catch (e) {
      console.warn('Backend unavailable, operating in local storage mode:', e);
      this.useLocalStorageFallback();
    }
  },

  async checkBackendHealth() {
    try {
      const res = await fetch('api/stats.php', { method: 'GET' });
      return res.ok;
    } catch (e) {
      return false;
    }
  },

  async verifyAdminKey(key) {
    if (this.isOnlineBackend) {
      try {
        const res = await fetch('api/admin.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'check_auth',
            admin_key: key
          })
        });
        const data = await res.json();
        if (data && data.success && data.data && data.data.authenticated) {
          this.adminKey = key;
          sessionStorage.setItem('reliefpulse_admin_key', key);
          return true;
        }
        return false;
      } catch (e) {
        console.warn('Server auth check failed, checking local:', e);
      }
    }

    // Local fallback
    if (key.trim()) {
      this.adminKey = key;
      sessionStorage.setItem('reliefpulse_admin_key', key);
      return true;
    }
    return false;
  },

  clearAdminKey() {
    this.adminKey = '';
    sessionStorage.removeItem('reliefpulse_admin_key');
  },

  getAdminHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    if (this.adminKey) {
      headers['X-Admin-Key'] = this.adminKey;
    }
    return headers;
  },

  useLocalStorageFallback() {
    this.isOnlineBackend = false;
    const stored = localStorage.getItem('reliefpulse_needs_v2');
    if (stored) {
      try {
        this.needs = JSON.parse(stored);
      } catch (e) {
        this.resetToSeedData();
      }
    } else {
      this.resetToSeedData();
    }
    this.calculateLocalStats();
    this.notify();
  },

  subscribe(fn) {
    this.listeners.push(fn);
  },

  notify() {
    const filtered = this.getFilteredNeeds();
    this.listeners.forEach(fn => fn(filtered, this.stats));
  },

  async refresh() {
    if (this.isOnlineBackend) {
      try {
        const queryParams = new URLSearchParams();
        if (this.activeFilters.category !== 'ALL') queryParams.append('category', this.activeFilters.category);
        if (this.activeFilters.urgency !== 'ALL') queryParams.append('urgency', this.activeFilters.urgency);
        if (this.activeFilters.status !== 'ALL') queryParams.append('status', this.activeFilters.status);
        if (this.activeFilters.search) queryParams.append('q', this.activeFilters.search);
        if (this.activeFilters.sort) queryParams.append('sort', this.activeFilters.sort);

        const [needsRes, statsRes] = await Promise.all([
          fetch(`api/needs.php?${queryParams.toString()}`),
          fetch('api/stats.php')
        ]);

        if (needsRes.ok && statsRes.ok) {
          const needsData = await needsRes.json();
          const statsData = await statsRes.json();
          this.needs = needsData.data || [];
          this.stats = statsData.data || null;

          // Auto-apply Mapbox Token from server config if available
          if (this.stats && this.stats.mapbox_token && typeof MapEngine !== 'undefined') {
            MapEngine.setMapboxToken(this.stats.mapbox_token, false);
          }

          this.notify();
          return;
        }
      } catch (e) {
        console.warn('API refresh error, falling back to local dataset:', e);
      }
    }

    this.calculateLocalStats();
    this.notify();
  },

  getFilteredNeeds() {
    if (this.isOnlineBackend) {
      return this.needs;
    }

    let list = [...this.needs];

    if (this.activeFilters.category !== 'ALL') {
      list = list.filter(n => (n.category || '').toLowerCase() === this.activeFilters.category.toLowerCase());
    }

    if (this.activeFilters.urgency !== 'ALL') {
      list = list.filter(n => (n.urgency || '').toUpperCase() === this.activeFilters.urgency.toUpperCase());
    }

    if (this.activeFilters.status !== 'ALL') {
      if (this.activeFilters.status === 'DISPATCHED') {
        list = list.filter(n => n.dispatch_status === 'DISPATCHED_EN_ROUTE' || n.dispatch_status === 'SCHEDULED');
      } else if (this.activeFilters.status === 'SCHEDULED') {
        list = list.filter(n => n.status === 'SCHEDULED' || n.dispatch_status === 'SCHEDULED');
      } else {
        list = list.filter(n => (n.status || 'OPEN').toUpperCase() === this.activeFilters.status.toUpperCase());
      }
    }

    if (this.activeFilters.search) {
      const q = this.activeFilters.search.toLowerCase();
      list = list.filter(n => {
        const inTitle = (n.title || '').toLowerCase().includes(q);
        const inDesc = (n.description || '').toLowerCase().includes(q);
        const inLoc = (n.location_address || '').toLowerCase().includes(q);
        const inContact = (n.contact_name || '').toLowerCase().includes(q);
        const inVehicle = (n.dispatch_vehicle || '').toLowerCase().includes(q);
        const inItems = (n.items || []).some(it => (it.item_name || '').toLowerCase().includes(q));
        return inTitle || inDesc || inLoc || inContact || inVehicle || inItems;
      });
    }

    // Sort order
    const priorityWeight = { 'CRITICAL': 1, 'HIGH': 2, 'MEDIUM': 3, 'LOW': 4 };
    if (this.activeFilters.sort === 'urgency') {
      list.sort((a, b) => (priorityWeight[a.urgency] || 5) - (priorityWeight[b.urgency] || 5));
    } else if (this.activeFilters.sort === 'newest') {
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else if (this.activeFilters.sort === 'people') {
      list.sort((a, b) => (b.people_count || 1) - (a.people_count || 1));
    } else if (this.activeFilters.sort === 'oldest') {
      list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else if (this.activeFilters.sort === 'dispatch') {
      list.sort((a, b) => {
        const order = { 'DISPATCHED_EN_ROUTE': 1, 'SCHEDULED': 2, 'ARRIVED': 3, 'NONE': 4 };
        return (order[a.dispatch_status] || 4) - (order[b.dispatch_status] || 4);
      });
    }

    return list;
  },

  async getNeed(id) {
    if (this.isOnlineBackend) {
      try {
        const res = await fetch(`api/needs.php?id=${id}`);
        if (res.ok) {
          const json = await res.json();
          return json.data;
        }
      } catch (e) {
        console.warn('Backend fetch failed, checking local:', e);
      }
    }
    return this.needs.find(n => n.id === parseInt(id));
  },

  async createNeed(payload) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/needs.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'Failed to create need');
      }
      await this.refresh();
      return data;
    }

    const newId = this.needs.length > 0 ? Math.max(...this.needs.map(n => n.id)) + 1 : 101;
    const now = new Date().toISOString();
    const newNeed = {
      id: newId,
      reference_code: 'REQ-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000),
      title: payload.title,
      category: payload.category || 'other',
      urgency: payload.urgency || 'HIGH',
      status: 'OPEN',
      verification: 'UNVERIFIED',
      description: payload.description,
      people_count: payload.people_count || 1,
      vulnerable_groups: payload.vulnerable_groups || '',
      cover_image: payload.cover_image || '',
      location_address: payload.location_address,
      location_precision: payload.location_precision || 'TENTATIVE_500',
      latitude: (payload.latitude && !isNaN(parseFloat(payload.latitude)) && parseFloat(payload.latitude) !== 0) ? parseFloat(payload.latitude) : null,
      longitude: (payload.longitude && !isNaN(parseFloat(payload.longitude)) && parseFloat(payload.longitude) !== 0) ? parseFloat(payload.longitude) : null,
      contact_name: payload.contact_name,
      contact_phone: payload.contact_phone,
      dispatch_status: 'NONE',
      created_at: now,
      items: payload.items || [],
      images: payload.cover_image ? [{ id: Date.now(), image_url: payload.cover_image, caption: 'Primary situation photo', stage: 'REPORTED', uploaded_by: payload.contact_name }] : [],
      comments: [],
      followups: [{
        id: Date.now(),
        status_recorded: 'OPEN',
        action_note: 'Need recorded (Unverified). Awaiting coordinator review and field verification.',
        updated_by: 'Public Intake (Captcha Verified)',
        created_at: now
      }]
    };

    this.needs.unshift(newNeed);
    this.saveLocalStorage();
    this.calculateLocalStats();
    this.notify();
    return { success: true, data: { id: newId } };
  },

  async updateNeedFull(needId, needData) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'edit_need',
          need_id: parseInt(needId),
          ...needData
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Failed to update need');
      await this.refresh();
      return data;
    }

    // Local Storage fallback mode
    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      Object.assign(need, {
        title: needData.title || need.title,
        category: needData.category || need.category,
        urgency: needData.urgency || need.urgency,
        status: needData.status || need.status,
        verification: needData.verification || need.verification,
        description: needData.description !== undefined ? needData.description : need.description,
        people_count: parseInt(needData.people_count) || need.people_count,
        vulnerable_groups: needData.vulnerable_groups !== undefined ? needData.vulnerable_groups : need.vulnerable_groups,
        location_address: needData.location_address || need.location_address,
        location_precision: needData.location_precision || need.location_precision,
        latitude: needData.latitude !== undefined ? needData.latitude : need.latitude,
        longitude: needData.longitude !== undefined ? needData.longitude : need.longitude,
        contact_name: needData.contact_name !== undefined ? needData.contact_name : need.contact_name,
        contact_phone: needData.contact_phone !== undefined ? needData.contact_phone : need.contact_phone,
        cover_image: needData.cover_image !== undefined ? needData.cover_image : need.cover_image,
        assigned_team: needData.assigned_team !== undefined ? needData.assigned_team : need.assigned_team,
        dispatch_vehicle: needData.dispatch_vehicle !== undefined ? needData.dispatch_vehicle : need.dispatch_vehicle,
        dispatch_driver_contact: needData.dispatch_driver_contact !== undefined ? needData.dispatch_driver_contact : need.dispatch_driver_contact,
        dispatch_notes: needData.dispatch_notes !== undefined ? needData.dispatch_notes : need.dispatch_notes,
      });

      if (Array.isArray(needData.items)) {
        need.items = needData.items;
      }

      need.followups = need.followups || [];
      need.followups.unshift({
        id: Date.now(),
        status_recorded: need.status,
        assigned_team: need.assigned_team,
        action_note: 'Need details and GIS map location updated by Administrator.',
        updated_by: 'Relief Administrator',
        created_at: new Date().toISOString()
      });

      this.saveLocalStorage();
      this.calculateLocalStats();
      this.notify();
      return { success: true, data: { need_id: need.id } };
    }

    throw new Error('Need not found');
  },

  async scheduleDispatch(needId, dispatchData) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'schedule_dispatch',
          need_id: needId,
          ...dispatchData
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      need.status = 'SCHEDULED';
      need.dispatch_status = 'SCHEDULED';
      need.assigned_team = dispatchData.assigned_team || 'Field Response Team';
      need.dispatch_scheduled_at = dispatchData.dispatch_scheduled_at || new Date().toISOString();
      need.estimated_arrival_at = dispatchData.estimated_arrival_at || null;
      need.dispatch_vehicle = dispatchData.dispatch_vehicle || '';
      need.dispatch_driver_contact = dispatchData.dispatch_driver_contact || '';
      need.dispatch_notes = dispatchData.dispatch_notes || '';

      need.followups.unshift({
        id: Date.now(),
        status_recorded: 'SCHEDULED',
        assigned_team: need.assigned_team,
        action_note: `Dispatch SCHEDULED for ${need.dispatch_scheduled_at} via ${need.dispatch_vehicle}. ETA: ${need.estimated_arrival_at || 'TBD'}`,
        updated_by: 'Dispatch Coordinator',
        created_at: new Date().toISOString()
      });

      this.saveLocalStorage();
      this.calculateLocalStats();
      this.notify();
    }
  },

  async markDispatched(needId, dispatchData) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'mark_dispatched',
          need_id: needId,
          ...dispatchData
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      need.status = 'IN_PROGRESS';
      need.dispatch_status = 'DISPATCHED_EN_ROUTE';
      need.dispatched_at = new Date().toISOString();
      need.estimated_arrival_at = dispatchData.estimated_arrival_at || need.estimated_arrival_at;
      need.dispatch_vehicle = dispatchData.dispatch_vehicle || need.dispatch_vehicle;
      need.dispatch_driver_contact = dispatchData.dispatch_driver_contact || need.dispatch_driver_contact;
      need.dispatch_notes = dispatchData.dispatch_notes || need.dispatch_notes;

      need.followups.unshift({
        id: Date.now(),
        status_recorded: 'IN_PROGRESS',
        assigned_team: need.assigned_team,
        action_note: `DISPATCHED & EN ROUTE! Vehicle: ${need.dispatch_vehicle || 'Unit'} (Driver: ${need.dispatch_driver_contact}). ETA: ${need.estimated_arrival_at || 'Underway'}`,
        updated_by: 'Dispatch Desk',
        created_at: new Date().toISOString()
      });

      this.saveLocalStorage();
      this.calculateLocalStats();
      this.notify();
    }
  },

  async updateAdminStatus(needId, payload) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'update_status',
          need_id: needId,
          ...payload
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      if (payload.status) need.status = payload.status;
      if (payload.verification) need.verification = payload.verification;
      if (payload.assigned_team) need.assigned_team = payload.assigned_team;

      if (payload.followup_note) {
        need.followups.unshift({
          id: Date.now(),
          status_recorded: need.status,
          assigned_team: need.assigned_team,
          action_note: payload.followup_note,
          updated_by: 'Relief Coordinator',
          created_at: new Date().toISOString()
        });
      }

      this.saveLocalStorage();
      this.calculateLocalStats();
      this.notify();
    }
  },

  async addImage(needId, imgData) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'add_image',
          need_id: needId,
          ...imgData
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      if (!need.images) need.images = [];
      need.images.push({
        id: Date.now(),
        image_url: imgData.image_url,
        caption: imgData.caption || '',
        stage: imgData.stage || 'REPORTED',
        uploaded_by: imgData.uploaded_by || 'Volunteer'
      });
      this.saveLocalStorage();
      this.notify();
    }
  },

  async addComment(needId, commentData) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/comments.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          need_id: needId,
          ...commentData
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      need.comments.unshift({
        id: Date.now(),
        author_name: commentData.author_name,
        author_role: commentData.author_role,
        comment_text: commentData.comment_text,
        image_url: commentData.image_url || null,
        created_at: new Date().toISOString()
      });
      this.saveLocalStorage();
      this.notify();
    }
  },

  async fulfillAndClose(needId, payload) {
    if (this.isOnlineBackend) {
      const res = await fetch('api/admin.php', {
        method: 'POST',
        headers: this.getAdminHeaders(),
        body: JSON.stringify({
          action: 'fulfill_and_close',
          need_id: needId,
          ...payload
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      await this.refresh();
      return data;
    }

    const need = this.needs.find(n => n.id === parseInt(needId));
    if (need) {
      need.status = 'FULFILLED';
      need.dispatch_status = 'DELIVERED';
      need.fulfilled_at = new Date().toISOString();
      need.fulfilled_by = payload.fulfilled_by;
      need.fulfillment_resources = payload.fulfillment_resources;
      need.fulfillment_remarks = payload.fulfillment_remarks || '';
      need.fulfillment_proof_image = payload.fulfillment_proof_image || '';

      if (payload.fulfillment_proof_image) {
        if (!need.images) need.images = [];
        need.images.push({
          id: Date.now(),
          image_url: payload.fulfillment_proof_image,
          caption: 'Handover & Distribution Proof Photo',
          stage: 'FULFILLMENT',
          uploaded_by: payload.fulfilled_by
        });
      }

      need.followups.unshift({
        id: Date.now(),
        status_recorded: 'FULFILLED',
        assigned_team: payload.fulfilled_by,
        action_note: `Need FULFILLED & CLOSED by ${payload.fulfilled_by}. Delivered: ${payload.fulfillment_resources} ${payload.fulfillment_remarks ? '| ' + payload.fulfillment_remarks : ''}`,
        updated_by: 'Relief Desk Admin',
        created_at: new Date().toISOString()
      });

      this.saveLocalStorage();
      this.calculateLocalStats();
      this.notify();
    }
  },

  calculateLocalStats() {
    const total = this.needs.length;
    const critical = this.needs.filter(n => n.urgency === 'CRITICAL' && n.status !== 'FULFILLED').length;
    const progress = this.needs.filter(n => n.status === 'IN_PROGRESS' || n.status === 'SCHEDULED' || n.dispatch_status === 'DISPATCHED_EN_ROUTE' || n.dispatch_status === 'SCHEDULED').length;
    const fulfilled = this.needs.filter(n => n.status === 'FULFILLED').length;
    const people = this.needs.reduce((acc, curr) => acc + (parseInt(curr.people_count) || 1), 0);

    this.stats = {
      total_needs: total,
      critical_needs: critical,
      in_progress_needs: progress,
      fulfilled_needs: fulfilled,
      people_impacted: people
    };
  },

  saveLocalStorage() {
    localStorage.setItem('reliefpulse_needs_v2', JSON.stringify(this.needs));
  },

  exportDataAsJSON() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(this.needs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `reliefpulse_registry_${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    Toast.success('Relief registry data exported as JSON.');
  },

  importDataFromJSON(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (Array.isArray(parsed)) {
          this.needs = parsed;
          this.saveLocalStorage();
          this.calculateLocalStats();
          this.notify();
          Toast.success(`Successfully imported ${parsed.length} relief assessments.`);
        } else {
          Toast.error('Invalid JSON file format.');
        }
      } catch (err) {
        Toast.error('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
  },

  resetToSeedData() {
    this.needs = [
      {
        id: 1,
        reference_code: "REQ-2026-0801",
        title: "8x Solar Floodlights & Dry Rations for 65 Stranded Flood Victims",
        category: "lights",
        urgency: "CRITICAL",
        status: "SCHEDULED",
        verification: "OFFICIAL_VERIFIED",
        description: "Ground floor completely submerged. 65 villagers relocated to concrete school terrace with zero lighting and power for 48 hours. Require high-lumen solar lamps and power banks for emergency communication.",
        people_count: 65,
        vulnerable_groups: "14 elderly, 9 infants under 3 years",
        cover_image: "https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=800&q=80",
        location_address: "Bhadrakali Higher Secondary School, Bidur Ward 4, Nuwakot",
        location_precision: "TENTATIVE_500",
        latitude: 27.9125,
        longitude: 85.1650,
        contact_name: "Ramesh Thapa (Camp Coordinator)",
        contact_phone: "+977 9841234567",
        assigned_team: "SolarAid Nepal Unit 2",
        dispatch_status: "SCHEDULED",
        dispatch_scheduled_at: "2026-08-30T14:00:00",
        estimated_arrival_at: "2026-08-30T15:30:00",
        dispatch_vehicle: "4WD Truck Ba 3 Kha 9012",
        dispatch_driver_contact: "Surendra (+977 9851122334)",
        dispatch_notes: "Loaded 8 solar floodlight kits and 30 emergency dry food cartons. North bridge passable.",
        created_at: "2026-08-30T06:15:00Z",
        items: [
          { id: 1, item_name: "50W Solar Floodlight Kits (Waterproof)", quantity: "8", unit: "units", details: "With 5m cable & solar panel" },
          { id: 2, item_name: "Ready-to-Eat Rations / Biscuits", quantity: "65", unit: "packs", details: "High calorie relief pack" },
          { id: 3, item_name: "Multi-device Solar Power Bank Charging Hub", quantity: "2", unit: "units", details: "For phone battery triage" }
        ],
        images: [
          { id: 1, image_url: "https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=800&q=80", caption: "Camp terrace in pitch darkness", stage: "REPORTED", uploaded_by: "Ramesh Thapa" },
          { id: 2, image_url: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80", caption: "Solar kits & rations loaded on truck", stage: "DISPATCH", uploaded_by: "SolarAid Nepal" }
        ],
        comments: [
          { id: 1, author_name: "Binod (Field Scout)", author_role: "Volunteer", comment_text: "North access bridge cleared by excavator at 11:30 AM. 4WD vehicles can now reach the school gate.", created_at: "2026-08-30T07:30:00Z" }
        ],
        followups: [
          { id: 1, status_recorded: "SCHEDULED", assigned_team: "SolarAid Nepal Unit 2", action_note: "Dispatch scheduled for 14:00. ETA 15:30. Assigned driver Surendra.", updated_by: "Dispatch Coordinator", created_at: "2026-08-30T08:00:00Z" }
        ]
      },
      {
        id: 2,
        reference_code: "REQ-2026-0802",
        title: "Emergency Inflatable Rescue Boat & Lifejackets for Inundated Settlement",
        category: "rescue",
        urgency: "CRITICAL",
        status: "IN_PROGRESS",
        verification: "OFFICIAL_VERIFIED",
        description: "Water level rising rapidly (approx 4.5 feet). 18 residents trapped on second-floor balcony. Current too strong for wading.",
        people_count: 18,
        vulnerable_groups: "4 injured, 1 pregnant mother",
        cover_image: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
        location_address: "Trishuli Riverside Settlement, Bidur Ward 1, Nuwakot",
        location_precision: "TENTATIVE_500",
        latitude: 27.9220,
        longitude: 85.1580,
        contact_name: "Sita Sharma",
        contact_phone: "+977 9801987654",
        assigned_team: "Red Cross Swift Water Rescue #1",
        dispatch_status: "DISPATCHED_EN_ROUTE",
        dispatched_at: "2026-08-30T09:10:00Z",
        estimated_arrival_at: "2026-08-30T10:00:00Z",
        dispatch_vehicle: "Rescue Trailer & Outboard Motor Boat #3",
        dispatch_driver_contact: "Capt. Bikram (VHF Channel 16)",
        dispatch_notes: "Dispatched from central depot. Approaching via Trishuli highway.",
        created_at: "2026-08-30T07:45:00Z",
        items: [
          { id: 4, item_name: "Inflatable Rescue Boat with Outboard Engine", quantity: "1", unit: "boat", details: "Capacity 8-10 passengers" },
          { id: 5, item_name: "Certified Lifejackets / PFDs", quantity: "20", unit: "vests", details: "Adult & child sizes" },
          { id: 6, item_name: "Emergency Trauma & First Aid Kit", quantity: "2", unit: "kits", details: "Wound dressings & splints" }
        ],
        images: [
          { id: 3, image_url: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80", caption: "Rising water around homes", stage: "REPORTED", uploaded_by: "Sita Sharma" }
        ],
        comments: [],
        followups: [
          { id: 2, status_recorded: "IN_PROGRESS", assigned_team: "Red Cross Swift Water Rescue #1", action_note: "DISPATCHED EN ROUTE via Trishuli highway. ETA 10:00 AM.", updated_by: "Rescue Command", created_at: "2026-08-30T09:10:00Z" }
        ]
      },
      {
        id: 3,
        reference_code: "REQ-2026-0803",
        title: "Cold-Chain Insulin Storage & Diabetic Medical Supplies",
        category: "items",
        urgency: "HIGH",
        status: "OPEN",
        verification: "UNVERIFIED",
        description: "Community health post backup generator fuel exhausted. Need portable ice boxes and insulin pens for 6 diabetic patients before supplies spoil in heat.",
        people_count: 6,
        vulnerable_groups: "6 chronic diabetic patients",
        cover_image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80",
        location_address: "Battar Health Post, Bidur Ward 3, Nuwakot",
        location_precision: "EXACT",
        latitude: 27.9050,
        longitude: 85.1710,
        contact_name: "Dr. K. Adhikari",
        contact_phone: "+977 9812345678",
        dispatch_status: "NONE",
        created_at: "2026-08-30T08:30:00Z",
        items: [
          { id: 7, item_name: "Medical Ice Cooler Boxes (Active 48h)", quantity: "3", unit: "boxes", details: "2-8°C cold storage" },
          { id: 8, item_name: "Human Mixtard Insulin Vials (100IU/ml)", quantity: "15", unit: "vials", details: "Urgent" },
          { id: 9, item_name: "Glucometer Strips & Syringes", quantity: "100", unit: "pcs", details: "Standard 31G" }
        ],
        images: [
          { id: 4, image_url: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80", caption: "Clinic thermometer rising", stage: "REPORTED", uploaded_by: "Dr. K. Adhikari" }
        ],
        comments: [],
        followups: []
      }
    ];

    this.saveLocalStorage();
    this.calculateLocalStats();
    this.notify();
  }
};

window.Store = Store;
