// @name Smart ICD-10 Diagnosis Helper
// @match https://apphiss1vi.moh.gov.sa/*

(function () {
    'use strict';

    const WRAPPER_ID = 'ngh-icd10-helper-wrapper';
    const STYLE_ID = 'ngh-icd10-helper-style';
    const TARGET_SELECTOR = '#diagnosis-name';
    const API_URL = 'https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search';
    const MODE_STORAGE_KEY = 'ngh_icd10_insert_mode';

    // Common ER abbreviations mapped to searchable medical terms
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
        ht: 'hypertension',
        ap: 'abdominal pain',
        n: 'nausea',
        nv: 'nausea vomiting',
        v: 'vomiting',
        ha: 'headache',
        lba: 'low back pain',
        lbp: 'low back pain',
        rta: 'traffic accident',
        mva: 'motor vehicle accident',
        sz: 'seizure',
        loc: 'syncope'
    };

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
            // Ignore storage errors silently
        }
    }

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${WRAPPER_ID} {
                position: relative;
                display: flex;
                align-items: center;
                gap: 8px;
                width: 100%;
                box-sizing: border-box;
                margin-top: 6px;
                margin-bottom: 6px;
                padding: 6px 8px;
                border-radius: 10px;
                background: linear-gradient(135deg, #0d7a4f 0%, #149963 60%, #1ab374 100%);
                border: 1px solid #0a6340;
                box-shadow: 0 3px 10px rgba(13, 122, 79, 0.22);
                font-family: "Segoe UI", Tahoma, Arial, sans-serif;
                direction: ltr;
                z-index: 9999;
            }

            #${WRAPPER_ID} .ngh-icd-search-box {
                position: relative;
                flex: 1 1 auto;
                display: flex;
                align-items: center;
                min-width: 0;
            }

            #${WRAPPER_ID} .ngh-icd-input {
                width: 100%;
                height: 32px;
                padding: 4px 28px 4px 10px;
                border: 1px solid rgba(255, 255, 255, 0.5);
                border-radius: 7px;
                background: #ffffff;
                color: #163325;
                font-size: 13px;
                font-weight: 500;
                outline: none;
                box-sizing: border-box;
                transition: box-shadow 0.15s ease, border-color 0.15s ease;
            }

            #${WRAPPER_ID} .ngh-icd-input::placeholder {
                color: #6b8a7a;
                font-weight: 400;
            }

            #${WRAPPER_ID} .ngh-icd-input:focus {
                border-color: #a7f3d0;
                box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.35);
            }

            #${WRAPPER_ID} .ngh-icd-clear {
                position: absolute;
                right: 6px;
                width: 18px;
                height: 18px;
                border: none;
                border-radius: 50%;
                background: #e2ebe6;
                color: #365748;
                font-size: 12px;
                line-height: 18px;
                text-align: center;
                cursor: pointer;
                padding: 0;
                display: none;
            }

            #${WRAPPER_ID} .ngh-icd-clear:hover {
                background: #c7d9cf;
                color: #133123;
            }

            #${WRAPPER_ID} .ngh-icd-mode-btn {
                flex: 0 0 auto;
                height: 28px;
                padding: 0 9px;
                border: 1px solid rgba(255, 255, 255, 0.4);
                border-radius: 6px;
                background: rgba(255, 255, 255, 0.16);
                color: #ffffff;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: 0.3px;
                cursor: pointer;
                white-space: nowrap;
                transition: background 0.15s ease;
            }

            #${WRAPPER_ID} .ngh-icd-mode-btn:hover {
                background: rgba(255, 255, 255, 0.28);
            }

            #${WRAPPER_ID} .ngh-icd-brand {
                flex: 0 0 auto;
                padding: 4px 10px;
                border-radius: 999px;
                background: rgba(0, 0, 0, 0.22);
                border: 1px solid rgba(255, 255, 255, 0.25);
                color: #ecfdf5;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: 0.4px;
                white-space: nowrap;
                user-select: none;
            }

            #${WRAPPER_ID} .ngh-icd-dropdown {
                position: absolute;
                top: calc(100% + 5px);
                left: 0;
                right: 0;
                max-height: 290px;
                overflow-y: auto;
                background: #ffffff;
                border: 1px solid #0d7a4f;
                border-radius: 9px;
                box-shadow: 0 10px 26px rgba(10, 56, 36, 0.22);
                display: none;
                z-index: 100000;
            }

            #${WRAPPER_ID} .ngh-icd-status {
                padding: 10px 12px;
                color: #4f6f60;
                font-size: 12px;
                text-align: center;
            }

            #${WRAPPER_ID} .ngh-icd-status.error {
                color: #b42318;
            }

            #${WRAPPER_ID} .ngh-icd-hint {
                padding: 5px 12px;
                background: #ecfdf5;
                border-bottom: 1px solid #d1fae5;
                color: #065f46;
                font-size: 11px;
                font-weight: 600;
            }

            #${WRAPPER_ID} .ngh-icd-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 8px 10px;
                border-bottom: 1px solid #edf2ef;
                cursor: pointer;
                transition: background 0.12s ease;
            }

            #${WRAPPER_ID} .ngh-icd-item:last-child {
                border-bottom: none;
            }

            #${WRAPPER_ID} .ngh-icd-item:hover {
                background: #ecfdf5;
            }

            #${WRAPPER_ID} .ngh-icd-code {
                flex: 0 0 auto;
                min-width: 62px;
                padding: 3px 7px;
                border-radius: 5px;
                background: #0d7a4f;
                color: #ffffff;
                font-size: 12px;
                font-weight: 700;
                text-align: center;
                letter-spacing: 0.3px;
            }

            #${WRAPPER_ID} .ngh-icd-name {
                flex: 1 1 auto;
                color: #1c2e25;
                font-size: 12.5px;
                line-height: 1.3;
                word-break: break-word;
            }

            #${WRAPPER_ID} .ngh-icd-copy {
                flex: 0 0 auto;
                padding: 3px 7px;
                border: 1px solid #b8d8c7;
                border-radius: 5px;
                background: #f4fbf7;
                color: #0d7a4f;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
            }

            #${WRAPPER_ID} .ngh-icd-copy:hover {
                background: #0d7a4f;
                color: #ffffff;
                border-color: #0d7a4f;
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
        if (t.length < 4) return variants;

        // Variant 1: collapse repeated letters (e.g., pnuemonia/astthma)
        const deduped = t.replace(/(.)\1+/g, '$1');
        if (deduped !== t && deduped.length >= 3) variants.push(deduped);

        // Variant 2: trim last 1-2 characters for prefix match
        variants.push(t.slice(0, t.length - 1));
        if (t.length >= 5) variants.push(t.slice(0, t.length - 2));

        // Variant 3: prefix of first 4 chars for severe typos
        if (t.length >= 6) variants.push(t.slice(0, 4));

        return [...new Set(variants)];
    }

    function queryApi(term, callback) {
        const url = `${API_URL}?sf=code,name&maxList=12&terms=${encodeURIComponent(term)}`;
        GM_xmlhttpRequest({
            method: 'GET',
            url: url,
            timeout: 8000,
            onload: function (res) {
                if (res.status < 200 || res.status >= 300) {
                    callback(new Error(`HTTP ${res.status}`), []);
                    return;
                }
                try {
                    const data = JSON.parse(res.responseText);
                    const pairs = Array.isArray(data && data[3]) ? data[3] : [];
                    const results = pairs.map((item) => ({
                        code: String(item[0] || '').trim(),
                        name: String(item[1] || '').trim()
                    })).filter((r) => r.code && r.name);
                    callback(null, results);
                } catch (err) {
                    callback(err, []);
                }
            },
            onerror: function () {
                callback(new Error('Network error'), []);
            },
            ontimeout: function () {
                callback(new Error('Request timed out'), []);
            }
        });
    }

    function searchWithFallback(rawQuery, reqId, onResults, onError) {
        const { term, expandedFrom } = expandAbbreviation(rawQuery);

        queryApi(term, (err, results) => {
            if (reqId !== requestCounter) return;
            if (err) {
                onError(err);
                return;
            }
            if (results.length > 0) {
                const hint = expandedFrom ? `Expanded "${expandedFrom}" to "${term}"` : null;
                onResults(results, hint);
                return;
            }

            // Automatic fuzzy fallback when no exact match is found
            const variants = buildFuzzyVariants(term);
            const tryNext = (idx) => {
                if (reqId !== requestCounter) return;
                if (idx >= variants.length) {
                    onResults([], null);
                    return;
                }
                const alt = variants[idx];
                queryApi(alt, (altErr, altResults) => {
                    if (reqId !== requestCounter) return;
                    if (!altErr && altResults.length > 0) {
                        onResults(altResults, `Closest matches for "${rawQuery.trim()}"`);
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
        helperInput.placeholder = 'Smart ICD-10 search (e.g. pnumonia, UTI, chest pain)...';
        helperInput.setAttribute('autocomplete', 'off');
        helperInput.title = 'Search ICD-10-CM codes with typo tolerance and ER abbreviations';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'ngh-icd-clear';
        clearBtn.textContent = 'x';
        clearBtn.title = 'Clear search';

        searchBox.appendChild(helperInput);
        searchBox.appendChild(clearBtn);

        const modeBtn = document.createElement('button');
        modeBtn.type = 'button';
        modeBtn.className = 'ngh-icd-mode-btn';
        const updateModeLabel = () => {
            modeBtn.textContent = currentInsertMode === 'code' ? 'Insert: CODE' : 'Insert: NAME';
            modeBtn.title = currentInsertMode === 'code'
                ? 'Click to switch: currently inserts ICD-10 code into #diagnosis-name'
                : 'Click to switch: currently inserts diagnosis name into #diagnosis-name';
        };
        updateModeLabel();

        modeBtn.addEventListener('click', () => {
            saveInsertMode(currentInsertMode === 'name' ? 'code' : 'name');
            updateModeLabel();
        });

        const brandBadge = document.createElement('span');
        brandBadge.className = 'ngh-icd-brand';
        brandBadge.textContent = 'by Tech Abdullah';

        const dropdown = document.createElement('div');
        dropdown.className = 'ngh-icd-dropdown';

        wrapper.appendChild(searchBox);
        wrapper.appendChild(modeBtn);
        wrapper.appendChild(brandBadge);
        wrapper.appendChild(dropdown);

        if (targetInput.parentNode) {
            targetInput.parentNode.insertBefore(wrapper, targetInput.nextSibling);
        }

        function hideDropdown() {
            dropdown.style.display = 'none';
        }

        function showMessage(text, isError) {
            dropdown.innerHTML = '';
            const status = document.createElement('div');
            status.className = isError ? 'ngh-icd-status error' : 'ngh-icd-status';
            status.textContent = text;
            dropdown.appendChild(status);
            dropdown.style.display = 'block';
        }

        function renderResults(results, hintText) {
            dropdown.innerHTML = '';
            if (results.length === 0) {
                showMessage('No matching ICD-10 codes found.', false);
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
                    clearBtn.style.display = 'block';
                    hideDropdown();
                });

                row.appendChild(codeBadge);
                row.appendChild(nameSpan);
                row.appendChild(copyBtn);
                dropdown.appendChild(row);
            });

            dropdown.style.display = 'block';
        }

        helperInput.addEventListener('input', () => {
            const val = helperInput.value.trim();
            clearBtn.style.display = val ? 'block' : 'none';

            if (debounceTimer) clearTimeout(debounceTimer);
            if (val.length < 2) {
                hideDropdown();
                return;
            }

            const reqId = ++requestCounter;
            showMessage('Searching ICD-10...', false);

            debounceTimer = setTimeout(() => {
                searchWithFallback(
                    val,
                    reqId,
                    (results, hintText) => renderResults(results, hintText),
                    () => showMessage('Search service unavailable. Please check network.', true)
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
            clearBtn.style.display = 'none';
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

    // Initial check + resilient dynamic DOM observer
    scanForInput();

    const observer = new MutationObserver(() => {
        scanForInput();
    });

    if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
    }

    setInterval(scanForInput, 1500);
})();