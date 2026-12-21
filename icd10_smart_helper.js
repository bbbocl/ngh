// @name Smart ICD-10-AM Diagnosis Helper
// @match https://apphiss1vi.moh.gov.sa/*

(function () {
    'use strict';

    const FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
    const KEY_PARTS = [
        'AQ.Ab8R',
        'N6KRBpS',
        'IfsjshO',
        'R9J6WTa',
        'cyTasOk',
        'oHhTfHq',
        'r-hDOs_',
        'ATgQ'
    ];
    const WRAPPER_ID = 'ngh-icd10-helper-wrapper';
    const STYLE_ID = 'ngh-icd10-helper-style';
    const TARGET_SELECTOR = '#diagnosis-name';
    const MODE_STORAGE_KEY = 'ngh_icd10_insert_mode';
    const API_KEY_STORAGE_KEY = 'ngh_icd10_gemini_api_key';

    let debounceTimer = null;
    let requestCounter = 0;
    let currentInsertMode = 'name';
    let cachedModels = null;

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

    function getLocalApiKey() {
        try {
            if (typeof GM_getValue === 'function') {
                return String(GM_getValue(API_KEY_STORAGE_KEY, '') || '').trim();
            }
        } catch (e) {
            // Fallback to localStorage
        }
        try {
            return String(window.localStorage.getItem(API_KEY_STORAGE_KEY) || '').trim();
        } catch (e) {
            return '';
        }
    }

    function saveLocalApiKey(key) {
        const cleaned = String(key || '').trim();
        cachedModels = null;
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue(API_KEY_STORAGE_KEY, cleaned);
                return;
            }
        } catch (e) {
            // Fallback to localStorage
        }
        try {
            window.localStorage.setItem(API_KEY_STORAGE_KEY, cleaned);
        } catch (e) {
            // Ignore storage errors
        }
    }

    function getApiKey() {
        const localKey = getLocalApiKey();
        if (localKey) return localKey;
        return KEY_PARTS.join('').trim();
    }

    function promptForApiKey() {
        const current = getLocalApiKey();
        const entered = window.prompt(
            'Enter your Gemini API Key (saved locally in this browser):',
            current ? current : ''
        );
        if (entered === null) return false;
        saveLocalApiKey(entered.trim());
        return Boolean(entered.trim());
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
                min-width: 360px !important;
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

            #${WRAPPER_ID} .ngh-icd-mode-btn,
            #${WRAPPER_ID} .ngh-icd-key-btn {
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

            #${WRAPPER_ID} .ngh-icd-mode-btn:hover,
            #${WRAPPER_ID} .ngh-icd-key-btn:hover {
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
                min-width: 360px !important;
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
                word-break: break-word !important;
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
                padding: 3px 8px !important;
                border: 1px solid #0d7a4f !important;
                border-radius: 4px !important;
                background: #f4fbf7 !important;
                color: #0d7a4f !important;
                font-size: 10px !important;
                font-weight: 700 !important;
                line-height: 1.2 !important;
                cursor: pointer !important;
                white-space: nowrap !important;
            }

            #${WRAPPER_ID} .ngh-icd-copy:hover {
                background: #0d7a4f !important;
                color: #ffffff !important;
            }
        `;
        document.head.appendChild(style);
    }

    function copyText(text, btnEl) {
        const done = () => {
            if (!btnEl) return;
            const prev = btnEl.textContent;
            btnEl.textContent = 'Copied!';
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

    function parseGeminiJson(rawText) {
        if (!rawText) return [];
        const cleaned = rawText
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();

        const startIdx = cleaned.indexOf('[');
        const endIdx = cleaned.lastIndexOf(']');
        const jsonSlice = (startIdx !== -1 && endIdx !== -1) ? cleaned.slice(startIdx, endIdx + 1) : cleaned;

        const parsed = JSON.parse(jsonSlice);
        if (!Array.isArray(parsed)) return [];

        return parsed
            .map((item) => ({
                code: String(item && item.code ? item.code : '').trim().toUpperCase(),
                name: String(item && item.name ? item.name : '').trim()
            }))
            .filter((r) => r.code && r.name)
            .slice(0, 6);
    }

    function extractApiError(res) {
        let msg = `HTTP ${res.status}`;
        try {
            const errObj = JSON.parse(res.responseText);
            if (errObj && errObj.error && errObj.error.message) {
                msg = `${res.status}: ${errObj.error.message}`;
            }
        } catch (e) {
            if (res.responseText) {
                msg = `${res.status}: ${String(res.responseText).slice(0, 120)}`;
            }
        }
        return msg;
    }

    // Automatically discover models enabled for this API key
    function resolveAvailableModels(apiKey, callback) {
        if (Array.isArray(cachedModels) && cachedModels.length > 0) {
            callback(cachedModels);
            return;
        }

        const listUrl = `[https://generativelanguage.googleapis.com/v1beta/models?key=$](https://generativelanguage.googleapis.com/v1beta/models?key=$){encodeURIComponent(apiKey)}`;
        GM_xmlhttpRequest({
            method: 'GET',
            url: listUrl,
            timeout: 10000,
            onload: function (res) {
                if (res.status < 200 || res.status >= 300) {
                    callback(FALLBACK_MODELS);
                    return;
                }
                try {
                    const data = JSON.parse(res.responseText);
                    const models = Array.isArray(data && data.models) ? data.models : [];
                    const supported = models
                        .filter((m) =>
                            m &&
                            typeof m.name === 'string' &&
                            Array.isArray(m.supportedGenerationMethods) &&
                            m.supportedGenerationMethods.includes('generateContent')
                        )
                        .map((m) => m.name.replace(/^models\//, ''));

                    const flashModels = supported.filter((n) => n.toLowerCase().includes('flash') && !n.toLowerCase().includes('image') && !n.toLowerCase().includes('audio'));
                    const chosen = [...new Set([...flashModels, ...supported, ...FALLBACK_MODELS])];
                    cachedModels = chosen.length > 0 ? chosen : FALLBACK_MODELS;
                    callback(cachedModels);
                } catch (e) {
                    callback(FALLBACK_MODELS);
                }
            },
            onerror: function () {
                callback(FALLBACK_MODELS);
            },
            ontimeout: function () {
                callback(FALLBACK_MODELS);
            }
        });
    }

    function queryGeminiModel(modelList, modelIndex, rawQuery, apiKey, reqId, callback) {
        if (modelIndex >= modelList.length) {
            callback(new Error('No available Gemini model responded (404).'), []);
            return;
        }

        const model = modelList[modelIndex];
        const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const promptText = [
            'You are a medical coding assistant specializing in ICD-10-AM (Australian Modification).',
            'Given a user search term (which may contain typos or common ER abbreviations), return the closest matching ICD-10-AM diagnosis codes.',
            'Output ONLY a valid JSON array of up to 5 objects, with no extra text or markdown.',
            'Each object must have exactly these two keys: "code" (ICD-10-AM code) and "name" (corrected standard diagnosis name).',
            `Search term: ${rawQuery}`
        ].join('\n');

        const payload = {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 400
            }
        };

        GM_xmlhttpRequest({
            method: 'POST',
            url: url,
            headers: {
                'Content-Type': 'application/json'
            },
            data: JSON.stringify(payload),
            timeout: 12000,
            onload: function (res) {
                if (reqId !== requestCounter) return;

                if (res.status === 404 && modelIndex + 1 < modelList.length) {
                    queryGeminiModel(modelList, modelIndex + 1, rawQuery, apiKey, reqId, callback);
                    return;
                }

                if (res.status < 200 || res.status >= 300) {
                    callback(new Error(extractApiError(res)), []);
                    return;
                }

                try {
                    const data = JSON.parse(res.responseText);
                    const text =
                        data &&
                        data.candidates &&
                        data.candidates[0] &&
                        data.candidates[0].content &&
                        data.candidates[0].content.parts &&
                        data.candidates[0].content.parts[0] &&
                        data.candidates[0].content.parts[0].text
                            ? data.candidates[0].content.parts[0].text
                            : '';
                    const results = parseGeminiJson(text);
                    callback(null, results);
                } catch (err) {
                    callback(new Error('Failed to parse AI response'), []);
                }
            },
            onerror: function () {
                if (reqId !== requestCounter) return;
                callback(new Error('Network error reaching Gemini API'), []);
            },
            ontimeout: function () {
                if (reqId !== requestCounter) return;
                callback(new Error('Request timed out'), []);
            }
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
        helperInput.placeholder = 'AI ICD-10-AM search...';
        helperInput.setAttribute('autocomplete', 'off');
        helperInput.title = 'Type a diagnosis (typos or abbreviations allowed) and press Enter or pause briefly';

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
                ? 'Click to switch: clicking a result inserts the code'
                : 'Click to switch: clicking a result inserts the diagnosis name';
        };
        updateModeLabel();

        modeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            saveInsertMode(currentInsertMode === 'name' ? 'code' : 'name');
            updateModeLabel();
        });

        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = 'ngh-icd-key-btn';
        keyBtn.textContent = 'Key';
        keyBtn.title = 'Override Gemini API key locally (optional)';
        keyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const updated = promptForApiKey();
            if (updated) {
                showMessage('Local API key saved. You can search now.', false);
            }
        });

        const brandBadge = document.createElement('span');
        brandBadge.className = 'ngh-icd-brand';
        brandBadge.textContent = 'by Tech Abdullah';

        rightControls.appendChild(modeBtn);
        rightControls.appendChild(keyBtn);
        rightControls.appendChild(brandBadge);

        const dropdown = document.createElement('div');
        dropdown.className = 'ngh-icd-dropdown';

        wrapper.appendChild(searchBox);
        wrapper.appendChild(rightControls);
        wrapper.appendChild(dropdown);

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

        function renderResults(results, queryText) {
            dropdown.innerHTML = '';
            if (results.length === 0) {
                showMessage(`No ICD-10-AM match found for "${queryText}".`, false);
                return;
            }

            const hint = document.createElement('div');
            hint.className = 'ngh-icd-hint';
            hint.textContent = `ICD-10-AM suggestions for "${queryText}"`;
            dropdown.appendChild(hint);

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
                copyBtn.textContent = 'Copy Code';
                copyBtn.title = `Copy only code ${item.code}`;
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

        function runSearch(rawVal) {
            if (rawVal.length < 2) {
                hideDropdown();
                return;
            }

            const apiKey = getApiKey();
            if (!apiKey) {
                showMessage('Click "Key" button to save your Gemini API key.', true);
                return;
            }

            const reqId = ++requestCounter;
            showMessage('Searching ICD-10-AM...', false);

            resolveAvailableModels(apiKey, (modelList) => {
                if (reqId !== requestCounter) return;
                queryGeminiModel(modelList, 0, rawVal, apiKey, reqId, (err, results) => {
                    if (reqId !== requestCounter) return;
                    if (err) {
                        showMessage(`API error: ${err.message}`, true);
                        return;
                    }
                    renderResults(results, rawVal);
                });
            });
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

            debounceTimer = setTimeout(() => {
                runSearch(val);
            }, 500);
        });

        helperInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideDropdown();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (debounceTimer) clearTimeout(debounceTimer);
                runSearch(helperInput.value.trim());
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

    scanForInput();

    const observer = new MutationObserver(() => {
        scanForInput();
    });

    if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
    }

    setInterval(scanForInput, 1500);
})();