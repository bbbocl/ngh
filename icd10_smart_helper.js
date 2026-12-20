// @name Smart ICD-10-AM Diagnosis Helper
// @match https://apphiss1vi.moh.gov.sa/*

(function () {
    'use strict';

    const WRAPPER_ID = 'ngh-icd10-helper-wrapper';
    const STYLE_ID = 'ngh-icd10-helper-style';
    const TARGET_SELECTOR = '#diagnosis-name';
    const HOSPITAL_API_PATH = '/csi-api/csi-java-ehr-template/ehr/opd/medicalDictionary/filter-disease-grid-data';
    const MODE_STORAGE_KEY = 'ngh_icd10_insert_mode';

    const ABBREVIATIONS = {
        uti: 'urinary tract infection',
        uri: 'upper respiratory infection',
        urti: 'upper respiratory infection',
        lrti: 'lower respiratory infection',
        age: 'acute gastroenteritis',
        htn: 'essential hypertension',
        dm: 'diabetes mellitus',
        dm2: 'type 2 diabetes mellitus',
        dm1: 'type 1 diabetes mellitus',
        sob: 'shortness of breath',
        cp: 'chest pain',
        acs: 'acute coronary syndrome',
        mi: 'myocardial infarction',
        cad: 'coronary artery disease',
        chf: 'heart failure',
        hf: 'heart failure',
        afib: 'atrial fibrillation',
        copd: 'chronic obstructive pulmonary disease',
        aki: 'acute kidney injury',
        ckd: 'chronic kidney disease',
        dvt: 'deep vein thrombosis',
        pe: 'pulmonary embolism',
        tia: 'transient ischemic attack',
        cva: 'cerebral infarction',
        gerd: 'gastroesophageal reflux',
        pud: 'peptic ulcer disease',
        dka: 'diabetic ketoacidosis',
        bph: 'benign prostatic hyperplasia',
        pid: 'pelvic inflammatory disease',
        om: 'otitis media',
        aom: 'acute otitis media',
        fx: 'fracture',
        lacer: 'laceration',
        ap: 'abdominal pain',
        nv: 'nausea vomiting',
        ha: 'headache',
        lba: 'low back pain',
        lbp: 'low back pain',
        rta: 'traffic accident',
        mva: 'motor vehicle accident',
        sz: 'seizure',
        loc: 'syncope'
    };

    const capturedHeaders = {};
    let debounceTimer = null;
    let requestCounter = 0;
    let currentInsertMode = 'name';

    try {
        if (typeof GM_getValue === 'function') {
            const saved = GM_getValue(MODE_STORAGE_KEY, 'name');
            if (saved === 'code' || saved === 'name') {
                currentInsertMode = saved;
            }
        }
    } catch (e) {
        currentInsertMode = 'name';
    }

    function saveInsertMode(mode) {
        currentInsertMode = mode;
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue(MODE_STORAGE_KEY, mode);
            }
        } catch (e) {
            // Ignore storage errors
        }
    }

    function installHeaderCapture() {
        const HEADER_KEYS = ['authorization', 'x-group', 'x-hospital', 'x-location', 'x-user', 'x-module'];

        function storeHeader(key, value) {
            if (!key || !value) return;
            const lower = String(key).toLowerCase();
            if (HEADER_KEYS.includes(lower)) {
                capturedHeaders[lower] = String(value);
            }
        }

        try {
            const origSetRequestHeader = window.XMLHttpRequest.prototype.setRequestHeader;
            if (origSetRequestHeader && !window.XMLHttpRequest.prototype.__nghHeaderHooked) {
                window.XMLHttpRequest.prototype.__nghHeaderHooked = true;
                window.XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
                    storeHeader(name, value);
                    return origSetRequestHeader.apply(this, arguments);
                };
            }
        } catch (e) {
            // Ignore hook errors
        }

        try {
            const origFetch = window.fetch;
            if (typeof origFetch === 'function' && !origFetch.__nghHeaderHooked) {
                const wrappedFetch = function (input, init) {
                    try {
                        const headers = init && init.headers;
                        if (headers) {
                            if (typeof headers.forEach === 'function') {
                                headers.forEach((v, k) => storeHeader(k, v));
                            } else if (Array.isArray(headers)) {
                                headers.forEach((pair) => {
                                    if (pair && pair.length >= 2) storeHeader(pair[0], pair[1]);
                                });
                            } else if (typeof headers === 'object') {
                                Object.keys(headers).forEach((k) => storeHeader(k, headers[k]));
                            }
                        }
                    } catch (err) {
                        // Ignore parsing errors
                    }
                    return origFetch.apply(this, arguments);
                };
                wrappedFetch.__nghHeaderHooked = true;
                window.fetch = wrappedFetch;
            }
        } catch (e) {
            // Ignore hook errors
        }
    }

    function injectStyles() {
        const oldStyle = document.getElementById(STYLE_ID);
        if (oldStyle) oldStyle.remove();

        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${WRAPPER_ID} {
                position: relative !important;
                display: flex !important;
                flex-direction: row !important;
                flex-wrap: nowrap !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 6px !important;
                width: 50% !important;
                min-width: 340px !important;
                max-width: 100% !important;
                box-sizing: border-box !important;
                margin: 4px 0 6px 0 !important;
                padding: 5px 7px !important;
                border-radius: 9px !important;
                background: linear-gradient(135deg, #0d7a4f 0%, #149963 60%, #1ab374 100%) !important;
                border: 1px solid #0a6340 !important;
                box-shadow: 0 2px 8px rgba(13, 122, 79, 0.22) !important;
                font-family: "Segoe UI", Tahoma, Arial, sans-serif !important;
                direction: ltr !important;
                overflow: visible !important;
                z-index: 9999 !important;
                float: none !important;
            }

            #${WRAPPER_ID} * {
                box-sizing: border-box !important;
                float: none !important;
                font-family: "Segoe UI", Tahoma, Arial, sans-serif !important;
            }

            #${WRAPPER_ID} .ngh-icd-search-box {
                position: relative !important;
                flex: 1 1 auto !important;
                display: flex !important;
                align-items: center !important;
                min-width: 100px !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
            }

            #${WRAPPER_ID} .ngh-icd-input {
                position: static !important;
                display: block !important;
                width: 100% !important;
                height: 28px !important;
                min-height: 28px !important;
                margin: 0 !important;
                padding: 2px 24px 2px 8px !important;
                border: 1px solid rgba(255, 255, 255, 0.55) !important;
                border-radius: 6px !important;
                background: #ffffff !important;
                color: #163325 !important;
                font-size: 12px !important;
                font-weight: 500 !important;
                line-height: 20px !important;
                outline: none !important;
                box-shadow: none !important;
            }

            #${WRAPPER_ID} .ngh-icd-input::placeholder {
                color: #6b8a7a !important;
                font-weight: 400 !important;
            }

            #${WRAPPER_ID} .ngh-icd-input:focus {
                border-color: #a7f3d0 !important;
                box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.35) !important;
            }

            #${WRAPPER_ID} .ngh-icd-clear {
                position: absolute !important;
                right: 5px !important;
                top: 50% !important;
                transform: translateY(-50%) !important;
                width: 16px !important;
                height: 16px !important;
                min-width: 16px !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                border-radius: 50% !important;
                background: #e2ebe6 !important;
                color: #365748 !important;
                font-size: 11px !important;
                line-height: 16px !important;
                text-align: center !important;
                cursor: pointer !important;
                display: none !important;
            }

            #${WRAPPER_ID} .ngh-icd-clear.visible {
                display: block !important;
            }

            #${WRAPPER_ID} .ngh-icd-right-controls {
                position: static !important;
                flex: 0 0 auto !important;
                display: flex !important;
                flex-direction: row !important;
                flex-wrap: nowrap !important;
                align-items: center !important;
                gap: 5px !important;
                margin: 0 !important;
                padding: 0 !important;
            }

            #${WRAPPER_ID} .ngh-icd-mode-btn {
                position: static !important;
                flex: 0 0 auto !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: auto !important;
                height: 24px !important;
                min-height: 24px !important;
                margin: 0 !important;
                padding: 0 7px !important;
                border: 1px solid rgba(255, 255, 255, 0.45) !important;
                border-radius: 5px !important;
                background: rgba(255, 255, 255, 0.18) !important;
                color: #ffffff !important;
                font-size: 10px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                cursor: pointer !important;
                white-space: nowrap !important;
                text-transform: none !important;
                box-shadow: none !important;
            }

            #${WRAPPER_ID} .ngh-icd-mode-btn:hover {
                background: rgba(255, 255, 255, 0.3) !important;
            }

            #${WRAPPER_ID} .ngh-icd-brand {
                position: static !important;
                flex: 0 0 auto !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: auto !important;
                height: 24px !important;
                margin: 0 !important;
                padding: 0 8px !important;
                border-radius: 999px !important;
                background: rgba(0, 0, 0, 0.28) !important;
                border: 1px solid rgba(255, 255, 255, 0.25) !important;
                color: #ecfdf5 !important;
                font-size: 10px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                white-space: nowrap !important;
                user-select: none !important;
            }

            #${WRAPPER_ID} .ngh-icd-dropdown {
                position: absolute !important;
                top: calc(100% + 4px) !important;
                left: 0 !important;
                width: 100% !important;
                min-width: 340px !important;
                max-height: 280px !important;
                overflow-y: auto !important;
                background: #ffffff !important;
                border: 1px solid #0d7a4f !important;
                border-radius: 8px !important;
                box-shadow: 0 10px 24px rgba(10, 56, 36, 0.24) !important;
                display: none !important;
                z-index: 100000 !important;
            }

            #${WRAPPER_ID} .ngh-icd-dropdown.open {
                display: block !important;
            }

            #${WRAPPER_ID} .ngh-icd-status {
                padding: 9px 11px !important;
                color: #4f6f60 !important;
                font-size: 11.5px !important;
                text-align: center !important;
                line-height: 1.4 !important;
            }

            #${WRAPPER_ID} .ngh-icd-status.error {
                color: #b42318 !important;
            }

            #${WRAPPER_ID} .ngh-icd-hint {
                padding: 5px 10px !important;
                background: #ecfdf5 !important;
                border-bottom: 1px solid #d1fae5 !important;
                color: #065f46 !important;
                font-size: 10.5px !important;
                font-weight: 600 !important;
            }

            #${WRAPPER_ID} .ngh-icd-item {
                position: static !important;
                display: flex !important;
                flex-direction: row !important;
                align-items: center !important;
                gap: 7px !important;
                padding: 7px 9px !important;
                margin: 0 !important;
                border-bottom: 1px solid #edf2ef !important;
                cursor: pointer !important;
                background: #ffffff !important;
            }

            #${WRAPPER_ID} .ngh-icd-item:last-child {
                border-bottom: none !important;
            }

            #${WRAPPER_ID} .ngh-icd-item:hover {
                background: #ecfdf5 !important;
            }

            #${WRAPPER_ID} .ngh-icd-code {
                position: static !important;
                flex: 0 0 auto !important;
                min-width: 58px !important;
                padding: 2px 6px !important;
                border-radius: 4px !important;
                background: #0d7a4f !important;
                color: #ffffff !important;
                font-size: 11px !important;
                font-weight: 700 !important;
                line-height: 1.3 !important;
                text-align: center !important;
                white-space: nowrap !important;
            }

            #${WRAPPER_ID} .ngh-icd-name {
                position: static !important;
                flex: 1 1 auto !important;
                min-width: 0 !important;
                color: #1c2e25 !important;
                font-size: 12px !important;
                line-height: 1.3 !important;
                word-break: break-word !important;
                text-align: left !important;
            }

            #${WRAPPER_ID} .ngh-icd-copy {
                position: static !important;
                flex: 0 0 auto !important;
                width: auto !important;
                height: auto !important;
                margin: 0 !important;
                padding: 2px 7px !important;
                border: 1px solid #b8d8c7 !important;
                border-radius: 4px !important;
                background: #f4fbf7 !important;
                color: #0d7a4f !important;
                font-size: 10px !important;
                font-weight: 600 !important;
                line-height: 1.3 !important;
                cursor: pointer !important;
                white-space: nowrap !important;
            }

            #${WRAPPER_ID} .ngh-icd-copy:hover {
                background: #0d7a4f !important;
                color: #ffffff !important;
                border-color: #0d7a4f !important;
            }
        `;
        document.head.appendChild(style);
    }

    function copyText(text, btnEl) {
        const done = () => {
            if (!btnEl) return;
            const prev = btnEl.textContent;
            btnEl.textContent = 'Copied';
            setTimeout(() => {
                btnEl.textContent = prev;
            }, 900);
        };

        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
        } else {
            fallbackCopy(text, done);
        }
    }

    function fallbackCopy(text, callback) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
            document.execCommand('copy');
        } catch (e) {
            // Ignore copy errors
        }
        document.body.removeChild(ta);
        if (callback) callback();
    }

    function setNativeInputValue(inputEl, value) {
        const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value'
        );
        if (nativeSetter && typeof nativeSetter.set === 'function') {
            nativeSetter.set.call(inputEl, value);
        } else {
            inputEl.value = value;
        }

        inputEl.focus();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    }

    function expandAbbreviation(raw) {
        const cleaned = raw.trim().toLowerCase();
        if (ABBREVIATIONS[cleaned]) {
            return { term: ABBREVIATIONS[cleaned], expandedFrom: raw.trim().toUpperCase() };
        }
        return { term: raw.trim(), expandedFrom: null };
    }

    function buildFuzzyVariants(term) {
        const variants = [];
        const t = term.trim().toLowerCase();
        if (t.length < 3) return variants;

        const deduped = t.replace(/(.)\1+/g, '$1');
        if (deduped !== t && deduped.length >= 3) variants.push(deduped);

        if (t.length >= 4) variants.push(t.slice(0, t.length - 1));
        if (t.length >= 5) variants.push(t.slice(0, t.length - 2));
        if (t.length >= 6) variants.push(t.slice(0, 4));

        return [...new Set(variants)];
    }

    function extractHospitalResults(payload) {
        const found = [];
        const seen = new Set();
        const exactCodeRegex = /^([A-Z]\d{2}(?:\.\d{1,4})?)$/i;
        const combinedRegex = /^([A-Z]\d{2}(?:\.\d{1,4})?)\s*[-:]?\s+(.+)$/i;

        function addItem(code, name) {
            const c = String(code || '').trim().toUpperCase();
            const n = String(name || '').trim();
            if (!c || !n || !exactCodeRegex.test(c)) return;
            const key = `${c}|${n.toLowerCase()}`;
            if (!seen.has(key)) {
                seen.add(key);
                found.push({ code: c, name: n });
            }
        }

        function walk(node) {
            if (!node) return;
            if (typeof node === 'string') {
                const match = node.trim().match(combinedRegex);
                if (match) addItem(match[1], match[2]);
                return;
            }
            if (Array.isArray(node)) {
                node.forEach(walk);
                return;
            }
            if (typeof node !== 'object') return;

            let codeCandidate = '';
            let nameCandidate = '';

            const keys = Object.keys(node);
            for (const k of keys) {
                const v = node[k];
                if (typeof v !== 'string') continue;
                const trimmed = v.trim();
                const lowerK = k.toLowerCase();

                if (!codeCandidate && exactCodeRegex.test(trimmed)) {
                    codeCandidate = trimmed;
                } else if (combinedRegex.test(trimmed)) {
                    const m = trimmed.match(combinedRegex);
                    addItem(m[1], m[2]);
                } else if (
                    !nameCandidate &&
                    trimmed.length >= 2 &&
                    !trimmed.startsWith('http') &&
                    (lowerK.includes('name') || lowerK.includes('desc') || lowerK.includes('title') || lowerK.includes('label') || lowerK.includes('text'))
                ) {
                    nameCandidate = trimmed;
                }
            }

            if (codeCandidate && nameCandidate) {
                addItem(codeCandidate, nameCandidate);
            }

            for (const k of keys) {
                const v = node[k];
                if (v && typeof v === 'object') {
                    walk(v);
                }
            }
        }

        walk(payload);

        // Prioritize more specific codes (containing '.') first, then shorter names
        found.sort((a, b) => {
            const aSpec = a.code.includes('.') ? 1 : 0;
            const bSpec = b.code.includes('.') ? 1 : 0;
            if (aSpec !== bSpec) return bSpec - aSpec;
            return a.name.length - b.name.length;
        });

        return found.slice(0, 25);
    }

    function queryHospitalApi(term, callback) {
        const url = `${HOSPITAL_API_PATH}?diseaseName=${encodeURIComponent(term)}&lang=en&internationalization=true`;
        const headers = Object.assign({ Accept: 'application/json, text/plain, */*' }, capturedHeaders);

        fetch(url, {
            method: 'GET',
            credentials: 'include',
            headers
        })
            .then((res) => {
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                return res.text();
            })
            .then((text) => {
                if (!text || !text.trim()) {
                    callback(null, [], false);
                    return;
                }
                const data = JSON.parse(text);
                const results = extractHospitalResults(data);
                callback(null, results, true);
            })
            .catch((err) => {
                callback(err, [], false);
            });
    }

    function searchWithFallback(rawQuery, reqId, onResults, onError) {
        const { term, expandedFrom } = expandAbbreviation(rawQuery);

        queryHospitalApi(term, (err, results, hadPayload) => {
            if (reqId !== requestCounter) return;
            if (err) {
                onError(err);
                return;
            }
            if (results.length > 0) {
                const hint = expandedFrom
                    ? `Hospital ICD-10-AM | Expanded "${expandedFrom}" to "${term}"`
                    : 'Hospital ICD-10-AM matches';
                onResults(results, hint, hadPayload);
                return;
            }

            const variants = buildFuzzyVariants(term);
            const tryNext = (idx) => {
                if (reqId !== requestCounter) return;
                if (idx >= variants.length) {
                    onResults([], null, hadPayload);
                    return;
                }
                const alt = variants[idx];
                queryHospitalApi(alt, (altErr, altResults, altHadPayload) => {
                    if (reqId !== requestCounter) return;
                    if (!altErr && altResults.length > 0) {
                        onResults(altResults, `Closest Hospital ICD-10-AM matches for "${rawQuery.trim()}"`, altHadPayload);
                    } else {
                        tryNext(idx + 1);
                    }
                });
            };
            tryNext(0);
        });
    }

    function attachHelper(targetInput) {
        if (!targetInput || document.getElementById(WRAPPER_ID)) return;

        injectStyles();

        const wrapper = document.createElement('div');
        wrapper.id = WRAPPER_ID;

        const searchBox = document.createElement('div');
        searchBox.className = 'ngh-icd-search-box';

        const helperInput = document.createElement('input');
        helperInput.type = 'text';
        helperInput.className = 'ngh-icd-input';
        helperInput.placeholder = 'ICD-10-AM search...';
        helperInput.setAttribute('autocomplete', 'off');
        helperInput.title = 'Search hospital ICD-10-AM codes with typo tolerance and ER abbreviations';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'ngh-icd-clear';
        clearBtn.textContent = 'x';
        clearBtn.title = 'Clear search';

        searchBox.appendChild(helperInput);
        searchBox.appendChild(clearBtn);

        const rightControls = document.createElement('div');
        rightControls.className = 'ngh-icd-right-controls';

        const modeBtn = document.createElement('button');
        modeBtn.type = 'button';
        modeBtn.className = 'ngh-icd-mode-btn';
        const updateModeLabel = () => {
            modeBtn.textContent = currentInsertMode === 'code' ? 'CODE' : 'NAME';
            modeBtn.title = currentInsertMode === 'code'
                ? 'Click to switch: inserts ICD-10-AM code into #diagnosis-name'
                : 'Click to switch: inserts diagnosis name into #diagnosis-name';
        };
        updateModeLabel();

        modeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            saveInsertMode(currentInsertMode === 'name' ? 'code' : 'name');
            updateModeLabel();
        });

        const brandBadge = document.createElement('span');
        brandBadge.className = 'ngh-icd-brand';
        brandBadge.textContent = 'by Tech Abdullah';

        rightControls.appendChild(modeBtn);
        rightControls.appendChild(brandBadge);

        const dropdown = document.createElement('div');
        dropdown.className = 'ngh-icd-dropdown';

        wrapper.appendChild(searchBox);
        wrapper.appendChild(rightControls);
        wrapper.appendChild(dropdown);

        // Place wrapper directly ABOVE #diagnosis-name
        if (targetInput.parentNode) {
            targetInput.parentNode.insertBefore(wrapper, targetInput);
        }

        function hideDropdown() {
            dropdown.classList.remove('open');
        }

        function openDropdown() {
            dropdown.classList.add('open');
        }

        function showMessage(text, isError) {
            dropdown.innerHTML = '';
            const status = document.createElement('div');
            status.className = isError ? 'ngh-icd-status error' : 'ngh-icd-status';
            status.textContent = text;
            dropdown.appendChild(status);
            openDropdown();
        }

        function renderResults(results, hintText, hadPayload) {
            dropdown.innerHTML = '';
            if (results.length === 0) {
                const msg = hadPayload
                    ? 'Hospital API responded, but no ICD-10-AM entries matched this format.'
                    : 'No matching ICD-10-AM codes found in hospital dictionary.';
                showMessage(msg, false);
                return;
            }

            if (hintText) {
                const hint = document.createElement('div');
                hint.className = 'ngh-icd-hint';
                hint.textContent = hintText;
                dropdown.appendChild(hint);
            }

            results.forEach((item) => {
                const row = document.createElement('div');
                row.className = 'ngh-icd-item';
                row.title = `Click to insert ${currentInsertMode === 'code' ? item.code : item.name}`;

                const codeBadge = document.createElement('span');
                codeBadge.className = 'ngh-icd-code';
                codeBadge.textContent = item.code;

                const nameSpan = document.createElement('span');
                nameSpan.className = 'ngh-icd-name';
                nameSpan.textContent = item.name;

                const copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'ngh-icd-copy';
                copyBtn.textContent = 'Copy';
                copyBtn.title = `Copy code ${item.code}`;
                copyBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    copyText(item.code, copyBtn);
                });

                row.addEventListener('click', () => {
                    const valueToInsert = currentInsertMode === 'code' ? item.code : item.name;
                    setNativeInputValue(targetInput, valueToInsert);
                    helperInput.value = `${item.code} - ${item.name}`;
                    clearBtn.classList.add('visible');
                    hideDropdown();
                });

                row.appendChild(codeBadge);
                row.appendChild(nameSpan);
                row.appendChild(copyBtn);
                dropdown.appendChild(row);
            });

            openDropdown();
        }

        helperInput.addEventListener('input', () => {
            const val = helperInput.value.trim();
            if (val) {
                clearBtn.classList.add('visible');
            } else {
                clearBtn.classList.remove('visible');
            }

            if (debounceTimer) clearTimeout(debounceTimer);
            if (val.length < 2) {
                hideDropdown();
                return;
            }

            const reqId = ++requestCounter;
            showMessage('Searching hospital ICD-10-AM...', false);

            debounceTimer = setTimeout(() => {
                searchWithFallback(
                    val,
                    reqId,
                    (results, hintText, hadPayload) => renderResults(results, hintText, hadPayload),
                    (err) => showMessage(`Hospital API error (${err && err.message ? err.message : 'blocked'}). Type 2 chars in the box below first.`, true)
                );
            }, 260);
        });

        helperInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideDropdown();
            }
        });

        clearBtn.addEventListener('click', () => {
            helperInput.value = '';
            clearBtn.classList.remove('visible');
            hideDropdown();
            helperInput.focus();
        });

        document.addEventListener('click', (e) => {
            if (!wrapper.contains(e.target)) {
                hideDropdown();
            }
        });
    }

    function scanForInput() {
        const target = document.querySelector(TARGET_SELECTOR);
        if (target && !document.getElementById(WRAPPER_ID)) {
            attachHelper(target);
        }
    }

    installHeaderCapture();
    scanForInput();

    const observer = new MutationObserver(() => {
        scanForInput();
    });

    if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
    }

    setInterval(scanForInput, 1500);
})();