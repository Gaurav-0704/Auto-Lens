// Owner: Sai Pranay Gundu
// Alpine.js state + handlers for the AutoLens SPA.
//
// Bound to <div x-data="autolens()"> in index.html. Each tab gets its
// own small block of fields and methods below; find Batch logic under
// "BATCH", Analytics under "ANALYTICS", etc. No build step.

function autolens() {
  return {
    // ---------- Top-level UI state ----------
    view: 'scan',
    navItems: [
      {id: 'scan',      icon: '🔍', label: 'Scan'},
      {id: 'examples',  icon: '🎯', label: 'Examples'},
      {id: 'batch',     icon: '📦', label: 'Batch'},
      {id: 'video',     icon: '🎬', label: 'Video'},
      {id: 'analytics', icon: '📊', label: 'Analytics'},
    ],
    providers: {},
    providerSummary: 'loading...',
    providerDesc: {
      plate_recognizer: 'Cloud OCR (platerecognizer.com)',
      local_yolo:       'Trained YOLO ONNX model',
      carsxe:           'Plate -> VIN lookup',
      nhtsa_vpic:       'VIN decode (NHTSA, free)',
      mock_fallback:    'Demo data when everything else is off',
    },

    // ---------- Scan tab ----------
    // inputMode: 'upload' | 'camera' | 'manual'
    inputMode: 'upload', dragging: false,
    previewUrl: null, currentImage: null,
    manualPlate: '',
    state: 'CA',
    states: US_STATES,
    loading: false, loadingStep: '',
    result: null, error: null, saved: false, resultTab: 'overlay',
    stream: null,

    // ---------- Examples tab ----------
    samples: [],
    sampleResult: null,
    sampleLoading: null,

    // ---------- Batch tab ----------
    batchFiles: [], batchLoading: false, batchResults: null,

    // ---------- Video tab ----------
    videoFile: null,
    videoInterval: 1.0,
    videoMaxFrames: 30,
    videoLoading: false,
    videoResults: null,

    // ---------- Analytics tab ----------
    analytics: null,
    _charts: {},

    // ---------- ⌘K palette ----------
    showCmdK: false,
    cmdQuery: '',

    // ---------- About tab data ----------
    compareRows: [
      ['Plate OCR (raw pipeline)',      'YOLO+EasyOCR',  '-',       'own model',    'via API',   'own model'],
      ['VIN decode to full specs',      'NHTSA (free)',  'yes',     'no',           'yes',       'no'],
      ['Recall lookup',                 'NHTSA (free)',  'yes',     'no',           'yes',       'no'],
      ['Self-hostable server',          'yes',           'no',      'no',           'no',        'yes'],
      ['Free to run',                   'yes',           'no',      '2,500/mo',     'trial',     'yes'],
      ['Batch image scan',              'yes',           'no',      'yes',          'no',        'yes'],
      ['Video frame scanning',          'yes',           'no',      'yes (stream)', 'no',        'yes'],
      ['Analytics dashboard',           'yes',           'yes',     'yes',          'partial',   'no'],
      ['CSV / JSON export',             'yes',           'yes',     'yes',          'yes',       'yes'],
      ['Mobile app included',           'yes',           'yes',     'yes (Stream)', 'no',        'no'],
      ['Owner PII shown (would be illegal)', 'no (by design)', 'no', 'no',          'no',        'no'],
      ['Source code available',         'yes',           'no',      'no',           'no',        'yes'],
    ],

    get filteredCommands() {
      const cmds = [
        {icon:'🔍', label:'Go to Scan',      action: () => this.view = 'scan'},
        {icon:'🎯', label:'Go to Examples',  action: () => { this.view = 'examples'; this.loadSamples(); }},
        {icon:'📦', label:'Go to Batch',     action: () => this.view = 'batch'},
        {icon:'🎬', label:'Go to Video',     action: () => this.view = 'video'},
        {icon:'📊', label:'Go to Analytics', action: () => { this.view = 'analytics'; this.loadAnalytics(); }},
        {icon:'⚙️', label:'Settings',        action: () => this.view = 'settings'},
        {icon:'ℹ️', label:'About',           action: () => this.view = 'about'},
        {icon:'⬇',  label:'Export JSON',    action: () => window.open('/api/export/json')},
        {icon:'⬇',  label:'Export CSV',     action: () => window.open('/api/export/csv')},
        {icon:'📷', label:'Toggle webcam',  action: () => {
          this.inputMode = this.inputMode === 'camera' ? 'upload' : 'camera';
          if (this.inputMode === 'camera') this.startCamera(); else this.stopCamera();
        }},
        {icon:'🗑',  label:'Clear history', action: () => this.clearScans()},
      ];
      const q = this.cmdQuery.toLowerCase();
      return q ? cmds.filter(c => c.label.toLowerCase().includes(q)) : cmds;
    },

    // ---------- init ----------
    async init() {
      try {
        const r = await fetch('/api/providers').then(r => r.json());
        this.providers = r.providers || {};
        const active = Object.entries(this.providers)
          .filter(([k, v]) => v && k !== 'mock_fallback').length;
        this.providerSummary = active ? `${active} provider${active === 1 ? '' : 's'} active` : 'demo mode';
      } catch {
        this.providerSummary = 'backend offline';
      }

      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
          e.preventDefault();
          this.showCmdK = true;
          this.$nextTick(() => this.$refs.cmdkInput && this.$refs.cmdkInput.focus());
        }
      });
    },

    // ============================================================
    // SCAN
    // ============================================================

    confColor(c) {
      const p = c * 100;
      return p >= 80 ? '#10b981' : p >= 50 ? '#f59e0b' : '#ef4444';
    },

    vehicleSpecs(v) {
      const spec = (label, value) => value ? {label, value} : null;
      return [
        spec('Body',         v.body_class),
        spec('Type',         v.vehicle_type),
        spec('Engine',       v.engine),
        spec('Displacement', v.displacement_l ? `${v.displacement_l} L` : null),
        spec('Cylinders',    v.engine_cylinders),
        spec('Transmission', v.transmission),
        spec('Drivetrain',   v.drive_type),
        spec('Fuel',         v.fuel_type),
        spec('Doors',        v.doors),
        spec('Color',        v.color),
        spec('Plant', v.plant_city && v.plant_country
          ? `${v.plant_city}, ${v.plant_country}`
          : v.plant_country),
        spec('GVWR',         v.gvwr),
        spec('Registration', v.registration_status),
      ].filter(Boolean);
    },

    handleFile(e) {
      const f = e.target.files && e.target.files[0];
      if (f) this.setImage(f);
    },
    handleDrop(e) {
      this.dragging = false;
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) this.setImage(f);
    },
    setImage(file) {
      this.currentImage = file;
      this.previewUrl = URL.createObjectURL(file);
      this.result = null;
      this.error = null;
      this.saved = false;
    },

    async startCamera() {
      this.stopCamera();
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({video: true});
        this.$nextTick(() => { if (this.$refs.video) this.$refs.video.srcObject = this.stream; });
      } catch (e) {
        this.error = 'Could not access webcam: ' + e.message;
      }
    },
    stopCamera() {
      if (this.stream) {
        this.stream.getTracks().forEach(t => t.stop());
        this.stream = null;
      }
    },
    captureFrame() {
      const v = this.$refs.video;
      const c = this.$refs.canvas;
      c.width  = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      c.toBlob((b) => {
        if (!b) return;
        this.setImage(new File([b], 'webcam.jpg', {type: 'image/jpeg'}));
        this.scan();
      }, 'image/jpeg', 0.92);
    },

    async scan() {
      if (!this.currentImage) return;
      this.loading = true;
      this.loadingStep = 'Uploading image...';
      this.result = null; this.error = null; this.saved = false;
      try {
        const fd = new FormData();
        fd.append('image', this.currentImage);
        fd.append('state', this.state);
        this.loadingStep = 'Running detection + OCR...';
        const r = await fetch('/api/scan', {method: 'POST', body: fd}).then(r => r.json());
        this.result = r;
        this.resultTab = r.overlay_png_b64 ? 'overlay' : 'json';
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },

    /** Clean plate text as the user types: upper-case, alnum only. */
    cleanPlate() {
      return (this.manualPlate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    },

    /** Fire a manual-entry lookup (no OCR). Uses the same result slot as scan(). */
    async runManual() {
      const cleaned = this.cleanPlate();
      if (cleaned.length < 2) return;
      this.loading = true;
      this.loadingStep = 'Decoding VIN + pulling specs...';
      this.result = null; this.error = null; this.saved = false;
      try {
        const fd = new FormData();
        fd.append('plate', cleaned);
        fd.append('state', this.state);
        this.result = await fetch('/api/lookup-plate', {method: 'POST', body: fd}).then(r => r.json());
        this.resultTab = 'json';
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },

    /** Route the single "Scan" button to the right handler for the current mode. */
    runScan() {
      if (this.inputMode === 'manual') return this.runManual();
      return this.scan();
    },

    scanDisabled() {
      if (this.loading) return true;
      if (this.inputMode === 'manual') return this.cleanPlate().length < 2;
      return !this.currentImage;
    },

    async savePlate() {
      if (!this.result || !this.result.plate) return;
      try {
        await fetch('/api/scans', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            plate_text:      this.result.plate.text,
            confidence:      this.result.plate.confidence,
            state:           this.state,
            vehicle:         this.result.vehicle,
            image_thumbnail: this.result.image_b64,
          }),
        });
        this.saved = true;
      } catch (e) {
        alert('Save failed: ' + e.message);
      }
    },

    downloadJson() {
      if (!this.result) return;
      const blob = new Blob([JSON.stringify(this.result, null, 2)], {type: 'application/json'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `autolens_${this.result.plate ? this.result.plate.text : 'scan'}.json`;
      a.click();
    },

    // ============================================================
    // EXAMPLES
    // ============================================================

    async loadSamples() {
      if (this.samples.length) return;
      try {
        const r = await fetch('/api/samples').then(r => r.json());
        this.samples = r.samples || [];
      } catch {
        this.samples = [];
      }
    },

    async runSample(sample) {
      this.sampleResult = null;
      this.sampleLoading = sample.name;
      try {
        const fd = new FormData();
        fd.append('name', sample.name);
        this.sampleResult = await fetch('/api/scan-sample', {method: 'POST', body: fd})
          .then(r => r.json());
      } catch (e) {
        this.sampleResult = {success: false, message: e.message};
      } finally {
        this.sampleLoading = null;
      }
    },

    // ============================================================
    // BATCH
    // ============================================================

    handleBatchDrop(e) {
      this.batchFiles = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    },

    async runBatch() {
      if (!this.batchFiles.length) return;
      this.batchLoading = true; this.batchResults = null;
      const fd = new FormData();
      this.batchFiles.forEach(f => fd.append('images', f));
      fd.append('state', this.state);
      try {
        this.batchResults = await fetch('/api/batch', {method: 'POST', body: fd}).then(r => r.json());
      } catch (e) {
        alert('Batch failed: ' + e.message);
      } finally {
        this.batchLoading = false;
      }
    },

    downloadBatchCsv() {
      if (!this.batchResults) return;
      const rows = [['file', 'plate', 'confidence', 'year', 'make', 'model', 'vin', 'source', 'latency_ms']];
      this.batchResults.results.forEach(r => rows.push([
        r.file,
        r.plate ? r.plate.text : '',
        r.plate ? r.plate.confidence : '',
        (r.vehicle && r.vehicle.year) || '',
        (r.vehicle && r.vehicle.make) || '',
        (r.vehicle && r.vehicle.model) || '',
        (r.vehicle && r.vehicle.vin) || '',
        r.plate ? r.plate.source : '',
        r.timing_ms,
      ]));
      const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], {type: 'text/csv'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'autolens_batch.csv';
      a.click();
    },

    // ============================================================
    // VIDEO
    // ============================================================

    async runVideo() {
      if (!this.videoFile) return;
      this.videoLoading = true; this.videoResults = null;
      const fd = new FormData();
      fd.append('video', this.videoFile);
      fd.append('state', this.state);
      fd.append('sample_interval_s', this.videoInterval);
      fd.append('max_frames', this.videoMaxFrames);
      try {
        this.videoResults = await fetch('/api/video', {method: 'POST', body: fd}).then(r => r.json());
      } catch (e) {
        alert('Video processing failed: ' + e.message);
      } finally {
        this.videoLoading = false;
      }
    },

    // ============================================================
    // ANALYTICS
    // ============================================================

    async loadAnalytics() {
      try {
        this.analytics = await fetch('/api/analytics').then(r => r.json());
        if (!this.analytics.empty) this.$nextTick(() => this.renderCharts());
      } catch {
        this.analytics = {empty: true};
      }
    },

    renderCharts() {
      Chart.defaults.color = '#9ca3af';
      Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';

      const destroy = (k) => { if (this._charts[k]) this._charts[k].destroy(); };

      destroy('t');
      this._charts.t = new Chart(document.getElementById('chartTimeline'), {
        type: 'line',
        data: {
          labels: this.analytics.timeline.map(x => x.day),
          datasets: [{
            label: 'scans',
            data: this.analytics.timeline.map(x => x.count),
            borderColor: '#818cf8',
            backgroundColor: 'rgba(129,140,248,0.15)',
            fill: true, tension: 0.35, pointRadius: 3,
          }],
        },
        options: {plugins: {legend: {display: false}}, scales: {x: {grid: {display: false}}}},
      });

      destroy('c');
      const cb = this.analytics.confidence_buckets;
      this._charts.c = new Chart(document.getElementById('chartConf'), {
        type: 'bar',
        data: {
          labels: Object.keys(cb),
          datasets: [{
            data: Object.values(cb),
            backgroundColor: ['#ef4444', '#f59e0b', '#facc15', '#84cc16', '#22c55e', '#10b981'],
          }],
        },
        options: {plugins: {legend: {display: false}}, scales: {x: {grid: {display: false}}}},
      });

      destroy('s');
      this._charts.s = new Chart(document.getElementById('chartStates'), {
        type: 'bar',
        data: {
          labels: Object.keys(this.analytics.by_state),
          datasets: [{data: Object.values(this.analytics.by_state), backgroundColor: '#ec4899'}],
        },
        options: {indexAxis: 'y', plugins: {legend: {display: false}}},
      });

      destroy('m');
      this._charts.m = new Chart(document.getElementById('chartMakes'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(this.analytics.top_make_model),
          datasets: [{
            data: Object.values(this.analytics.top_make_model),
            backgroundColor: ['#6366f1','#ec4899','#10b981','#f59e0b','#06b6d4',
                              '#8b5cf6','#f43f5e','#22c55e','#eab308','#3b82f6'],
          }],
        },
        options: {plugins: {legend: {position: 'right'}}},
      });
    },

    async clearScans() {
      if (!confirm('Delete all saved scans?')) return;
      await fetch('/api/scans', {method: 'DELETE'});
      this.analytics = {empty: true};
      alert('History cleared.');
    },
  };
}

// ---- US states (keyed by Alpine's `states` field) ----

const US_STATES = [
  {code: 'AL', name: 'Alabama'},       {code: 'AK', name: 'Alaska'},
  {code: 'AZ', name: 'Arizona'},       {code: 'AR', name: 'Arkansas'},
  {code: 'CA', name: 'California'},    {code: 'CO', name: 'Colorado'},
  {code: 'CT', name: 'Connecticut'},   {code: 'DE', name: 'Delaware'},
  {code: 'FL', name: 'Florida'},       {code: 'GA', name: 'Georgia'},
  {code: 'HI', name: 'Hawaii'},        {code: 'ID', name: 'Idaho'},
  {code: 'IL', name: 'Illinois'},      {code: 'IN', name: 'Indiana'},
  {code: 'IA', name: 'Iowa'},          {code: 'KS', name: 'Kansas'},
  {code: 'KY', name: 'Kentucky'},      {code: 'LA', name: 'Louisiana'},
  {code: 'ME', name: 'Maine'},         {code: 'MD', name: 'Maryland'},
  {code: 'MA', name: 'Massachusetts'}, {code: 'MI', name: 'Michigan'},
  {code: 'MN', name: 'Minnesota'},     {code: 'MS', name: 'Mississippi'},
  {code: 'MO', name: 'Missouri'},      {code: 'MT', name: 'Montana'},
  {code: 'NE', name: 'Nebraska'},      {code: 'NV', name: 'Nevada'},
  {code: 'NH', name: 'New Hampshire'}, {code: 'NJ', name: 'New Jersey'},
  {code: 'NM', name: 'New Mexico'},    {code: 'NY', name: 'New York'},
  {code: 'NC', name: 'North Carolina'},{code: 'ND', name: 'North Dakota'},
  {code: 'OH', name: 'Ohio'},          {code: 'OK', name: 'Oklahoma'},
  {code: 'OR', name: 'Oregon'},        {code: 'PA', name: 'Pennsylvania'},
  {code: 'RI', name: 'Rhode Island'},  {code: 'SC', name: 'South Carolina'},
  {code: 'SD', name: 'South Dakota'},  {code: 'TN', name: 'Tennessee'},
  {code: 'TX', name: 'Texas'},         {code: 'UT', name: 'Utah'},
  {code: 'VT', name: 'Vermont'},       {code: 'VA', name: 'Virginia'},
  {code: 'WA', name: 'Washington'},    {code: 'WV', name: 'West Virginia'},
  {code: 'WI', name: 'Wisconsin'},     {code: 'WY', name: 'Wyoming'},
  {code: 'DC', name: 'District of Columbia'},
];
