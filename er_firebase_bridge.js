// @name ER Firebase Live Bridge & Multi-PC Notifier
// @match https://apphiss1vi.moh.gov.sa/*

(function(window, document, GM_xmlhttpRequest, GM_getValue, GM_setValue) {
  'use strict';

  const FB_BASE = 'https://ngh-ecg-default-rtdb.firebaseio.com';
  const DEFAULT_DIAGNOSES = [
    'Chest pain',
    'SOB',
    'EPIGASTRIC PAIN',
    'NAUSEA/VOMITING',
    'ABDOMINAL PAIN',
    'TRAUMA'
  ];

  const localMobileCache = new Map();
  let capturedHeaders = {};
  let lastBatchHash = '';
  let lastDischargedFlag = false;

  // Capture auth headers silently from existing /csi-api/ requests
  const origOpen = window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open = function(method, url) {
    this._reqUrl = url ? String(url) : '';
    return origOpen.apply(this, arguments);
  };

  const origSetHeader = window.XMLHttpRequest.prototype.setRequestHeader;
  window.XMLHttpRequest.prototype.setRequestHeader = function(header, value) {
    if (this._reqUrl && this._reqUrl.includes('/csi-api/') && header && value) {
      const lower = header.toLowerCase();
      if (lower === 'authorization' || lower.startsWith('x-')) {
        capturedHeaders[header] = value;
      }
    }
    return origSetHeader.apply(this, arguments);
  };

  // Passively intercept GetAdvancedGridData (Zero extra load on hospital server)
  const origSend = window.XMLHttpRequest.prototype.send;
  window.XMLHttpRequest.prototype.send = function(body) {
    if (this._reqUrl && this._reqUrl.includes('GetAdvancedGridData') && body) {
      try {
        const parsed = JSON.parse(body);
        lastDischargedFlag = Boolean(parsed && parsed.metaParams && parsed.metaParams.isDischargedPatient);
      } catch (e) {
        lastDischargedFlag = false;
      }
    }

    this.addEventListener('load', function() {
      if (this._reqUrl && this._reqUrl.includes('GetAdvancedGridData') && this.status === 200) {
        // Ignore discharged patients list so active ER board stays clean
        if (lastDischargedFlag) return;

        try {
          const json = JSON.parse(this.responseText);
          const rows = Array.isArray(json) ? json
            : Array.isArray(json.data) ? json.data
            : Array.isArray(json.rows) ? json.rows
            : [];
          if (rows.length > 0) {
            syncRowsToFirebase(rows);
          }
        } catch (e) {}
      }
    });

    return origSend.apply(this, arguments);
  };

  // Helper for GM_xmlhttpRequest promises (bypasses hospital CSP)
  function gmRequest(method, url, bodyObj, extraHeaders) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: method,
        url: url,
        headers: Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {}),
        data: bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              resolve(res.responseText ? JSON.parse(res.responseText) : null);
            } catch (e) {
              resolve(res.responseText);
            }
          } else {
            reject(new Error('HTTP ' + res.status));
          }
        },
        onerror: () => reject(new Error('Network error'))
      });
    });
  }

  function pickField(obj, keys) {
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
        return String(obj[k]).trim();
      }
    }
    return '';
  }

  function sanitizeKey(str) {
    return String(str || '').replace(/[.#$\[\]\/]/g, '_').trim();
  }

  function extractSaudiPhone(text) {
    if (!text) return 'N/A';
    const match = text.match(/(?:\+?966|0)?5\d{8}/);
    if (match) {
      let num = match[0];
      if (num.startsWith('5') && num.length === 9) num = '0' + num;
      return num;
    }
    return 'N/A';
  }

  // Fetch mobile number only once per unique MRN across all PCs
  async function resolvePatientMobile(mrn, inlineMobile, existingFbMobile) {
    if (inlineMobile && inlineMobile !== 'N/A') {
      localMobileCache.set(mrn, inlineMobile);
      return inlineMobile;
    }
    if (existingFbMobile && existingFbMobile !== 'N/A') {
      localMobileCache.set(mrn, existingFbMobile);
      return existingFbMobile;
    }
    if (!mrn || mrn === 'N/A') return 'N/A';
    if (localMobileCache.has(mrn)) return localMobileCache.get(mrn);

    try {
      const res = await window.fetch(`/csi-api/csi-net-empiread/api/patient/${encodeURIComponent(mrn)}?lang=en&internationalization=true`, {
        method: 'GET',
        headers: Object.assign({ 'Accept': 'application/json' }, capturedHeaders),
        credentials: 'include'
      });
      if (!res.ok) return 'N/A';
      const raw = await res.text();
      const phone = extractSaudiPhone(raw);
      localMobileCache.set(mrn, phone);
      return phone;
    } catch (e) {
      return 'N/A';
    }
  }

  // Load doctor subscriptions from Firebase (auto-seed default pat_ngh if empty)
  async function getActiveSubscriptions() {
    try {
      const subsObj = await gmRequest('GET', `${FB_BASE}/subscriptions.json`);
      if (!subsObj || typeof subsObj !== 'object') {
        const defaultSub = {
          pat_ngh: {
            topic: 'pat_ngh',
            diagnoses: DEFAULT_DIAGNOSES,
            enabled: true,
            updatedAt: new Date().toISOString()
          }
        };
        await gmRequest('PUT', `${FB_BASE}/subscriptions.json`, defaultSub);
        return Object.values(defaultSub);
      }
      return Object.values(subsObj);
    } catch (e) {
      return [{ topic: 'pat_ngh', diagnoses: DEFAULT_DIAGNOSES, enabled: true }];
    }
  }

  // Cross-PC deduplicated alert dispatcher
  async function evaluateAndNotify(patient, subscriptions, totalActiveCount) {
    const diagText = (patient.diagnosis || '').trim().toLowerCase();
    if (!diagText || diagText === 'pending triage') return;

    for (const sub of subscriptions) {
      if (!sub || sub.enabled === false || !sub.topic || !Array.isArray(sub.diagnoses)) continue;

      const matchedKeyword = sub.diagnoses.find(kw => {
        const clean = String(kw || '').trim().toLowerCase();
        return clean && diagText.includes(clean);
      });

      if (!matchedKeyword) continue;

      const safeTopic = sanitizeKey(sub.topic);
      const safeVisit = sanitizeKey(patient.visitId);
      const lockKey = `${safeVisit}__${safeTopic}`;

      try {
        // Check shared Firebase lock before sending to prevent multi-PC duplicates
        const alreadySent = await gmRequest('GET', `${FB_BASE}/notified/${lockKey}.json`);
        if (alreadySent) continue;

        // Claim lock immediately
        await gmRequest('PUT', `${FB_BASE}/notified/${lockKey}.json`, {
          sentAt: new Date().toISOString(),
          diagnosis: patient.diagnosis,
          topic: sub.topic
        });

        const title = `URGENT ER: ${matchedKeyword} [${patient.triage || 'Triage'}]`;
        const body = [
          `Diagnosis: ${patient.diagnosis}`,
          `Name: ${patient.name}`,
          `ID: ${patient.nationalId} | MRN: ${patient.mrn}`,
          `Age: ${patient.age} | Mobile: ${patient.mobile}`,
          `Bed: ${patient.bed} | Active ER: ${totalActiveCount}`
        ].join('\n');

        await new Promise((resolve) => {
          GM_xmlhttpRequest({
            method: 'POST',
            url: `https://ntfy.sh/${encodeURIComponent(sub.topic.trim())}`,
            headers: {
              'Title': title,
              'Priority': 'urgent',
              'Tags': 'rotating_light,hospital'
            },
            data: body,
            onload: resolve,
            onerror: resolve
          });
        });
      } catch (e) {}
    }
  }

  async function syncRowsToFirebase(rows) {
    try {
      const existingPatients = (await gmRequest('GET', `${FB_BASE}/patients.json`)) || {};
      const subscriptions = await getActiveSubscriptions();
      const nowMs = Date.now();
      const patchPayload = {};
      const normalizedList = [];

      for (const r of rows) {
        const rawVisitId = pickField(r, ['pomrId', 'patientPomrId', 'visitId', 'episodeId', 'mrn', 'patientMrn']);
        if (!rawVisitId) continue;

        const visitKey = sanitizeKey(rawVisitId);
        const prev = existingPatients[visitKey] || {};

        const mrn = pickField(r, ['mrn', 'patientMrn', 'localMrn', 'uhid']) || prev.mrn || 'N/A';
        const name = pickField(r, ['patientName', 'fullName', 'name', 'patientFullName']) || prev.name || 'N/A';
        const nationalId = pickField(r, ['nationalId', 'idNumber', 'iqamaNumber', 'patientIdNumber', 'identityNo']) || prev.nationalId || 'N/A';
        const age = pickField(r, ['age', 'patientAge', 'ageDisplay']) || prev.age || 'N/A';
        const gender = pickField(r, ['gender', 'sex', 'genderName']) || prev.gender || '';
        const triage = pickField(r, ['ctasLevel', 'triageLevel', 'triageCategory', 'acuity', 'priority', 'triageName']) || prev.triage || 'Pending';
        const diagnosis = pickField(r, ['diagnosis', 'provisionalDiagnosis', 'chiefComplaint', 'complaint', 'reasonForVisit', 'presentingComplaint']) || prev.diagnosis || 'Pending Triage';
        const bed = pickField(r, ['bedName', 'bedNo', 'bed', 'locationName', 'roomNo']) || prev.bed || 'Waiting';
        const inlineMobile = pickField(r, ['mobile', 'mobileNo', 'phone', 'phoneNumber', 'contactNo']);

        const mobile = await resolvePatientMobile(mrn, inlineMobile, prev.mobile);

        const record = {
          visitId: rawVisitId,
          name,
          nationalId,
          mrn,
          age,
          gender,
          mobile,
          triage,
          diagnosis,
          bed,
          firstSeenAt: prev.firstSeenAt || new Date().toISOString(),
          lastUpdatedAt: new Date().toISOString(),
          lastSeenMs: nowMs
        };

        patchPayload[visitKey] = record;
        normalizedList.push(record);
      }

      // Clean up stale patients not seen for over 2 hours (likely discharged)
      for (const [k, oldRec] of Object.entries(existingPatients)) {
        if (!patchPayload[k] && oldRec && oldRec.lastSeenMs && (nowMs - oldRec.lastSeenMs > 2 * 60 * 60 * 1000)) {
          patchPayload[k] = null;
        }
      }

      const currentHash = JSON.stringify(normalizedList.map(x => `${x.visitId}:${x.diagnosis}:${x.triage}:${x.bed}:${x.mobile}`));
      if (currentHash === lastBatchHash) return;
      lastBatchHash = currentHash;

      await gmRequest('PATCH', `${FB_BASE}/patients.json`, patchPayload);

      const totalCount = Object.keys(Object.assign({}, existingPatients, patchPayload)).filter(k => patchPayload[k] !== null).length;

      for (const pat of normalizedList) {
        await evaluateAndNotify(pat, subscriptions, totalCount);
      }

      updatePill(`FB Synced (${normalizedList.length})`, true);
    } catch (err) {
      updatePill('FB Sync Error', false);
    }
  }

  function updatePill(text, ok) {
    const el = document.getElementById('ngh-fb-status-pill');
    if (!el) return;
    el.textContent = text;
    el.style.borderColor = ok ? '#16a34a' : '#dc2626';
    el.style.color = ok ? '#4ade80' : '#f87171';
  }

  function injectStatusPill() {
    if (document.getElementById('ngh-fb-status-pill')) return;
    const pill = document.createElement('div');
    pill.id = 'ngh-fb-status-pill';
    pill.textContent = 'ER Bridge: Listening';
    pill.title = 'Real-time passive sync to Firebase active';

    Object.assign(pill.style, {
      position: 'fixed',
      bottom: '12px',
      left: '12px',
      zIndex: '99999',
      background: '#0f172a',
      color: '#38bdf8',
      border: '1px solid #334155',
      borderRadius: '6px',
      padding: '4px 10px',
      fontSize: '11px',
      fontWeight: 'bold',
      fontFamily: 'Arial, sans-serif',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
      pointerEvents: 'none'
    });

    document.body.appendChild(pill);
  }

  setInterval(injectStatusPill, 2000);
})();
