// @name Smart ICD-10-AM Diagnosis Helper
// @match https://apphiss1vi.moh.gov.sa/*

(function () {
    'use strict';

    const WRAPPER_ID = 'ngh-icd10-helper-wrapper';
    const TOGGLE_ID = 'ngh-icd10-toggle-btn';
    const STYLE_ID = 'ngh-icd10-helper-style';
    const TARGET_SELECTOR = '#diagnosis-name';
    const MODE_STORAGE_KEY = 'ngh_icd10_insert_mode';

    // Built-in ICD-10-AM high-frequency ER dictionary (instant, offline, zero API errors)
    const ICD_DB = [
        { code: 'R29.81', name: 'Falls', keys: ['fall', 'falls', 'falling', 'slipped', 'tripped'] },
        { code: 'R29.6', name: 'Repeated falls', keys: ['recurrent falls', 'frequent falls'] },
        { code: 'J18.9', name: 'Pneumonia, unspecified', keys: ['pneumonia', 'cap', 'lung infection', 'chest infection'] },
        { code: 'J06.9', name: 'Acute upper respiratory infection, unspecified', keys: ['uri', 'urti', 'cold', 'common cold', 'flu like'] },
        { code: 'J22', name: 'Unspecified acute lower respiratory infection', keys: ['lrti', 'bronchial infection'] },
        { code: 'J20.9', name: 'Acute bronchitis, unspecified', keys: ['bronchitis', 'acute bronchitis'] },
        { code: 'J45.909', name: 'Unspecified asthma, uncomplicated', keys: ['asthma', 'wheeze', 'wheezing', 'bronchospasm'] },
        { code: 'J44.1', name: 'Chronic obstructive pulmonary disease with acute exacerbation', keys: ['copd', 'copd exacerbation'] },
        { code: 'J03.9', name: 'Acute tonsillitis, unspecified', keys: ['tonsillitis', 'sore throat', 'tonsil'] },
        { code: 'J02.9', name: 'Acute pharyngitis, unspecified', keys: ['pharyngitis', 'throat infection'] },
        { code: 'J01.9', name: 'Acute sinusitis, unspecified', keys: ['sinusitis', 'sinus infection'] },
        { code: 'R06.0', name: 'Dyspnoea', keys: ['sob', 'shortness of breath', 'dyspnea', 'breathlessness'] },
        { code: 'R05', name: 'Cough', keys: ['cough', 'coughing'] },
        { code: 'R07.4', name: 'Chest pain, unspecified', keys: ['cp', 'chest pain', 'anginal pain'] },
        { code: 'R07.1', name: 'Chest pain on breathing', keys: ['pleuritic chest pain'] },
        { code: 'I20.0', name: 'Unstable angina', keys: ['unstable angina', 'acs', 'acute coronary syndrome'] },
        { code: 'I21.9', name: 'Acute myocardial infarction, unspecified', keys: ['mi', 'ami', 'heart attack', 'stemi', 'nstemi'] },
        { code: 'I10', name: 'Essential (primary) hypertension', keys: ['htn', 'hypertension', 'high blood pressure'] },
        { code: 'I50.9', name: 'Heart failure, unspecified', keys: ['hf', 'chf', 'heart failure', 'pulmonary edema'] },
        { code: 'I48.9', name: 'Atrial fibrillation and atrial flutter, unspecified', keys: ['af', 'afib', 'atrial fibrillation'] },
        { code: 'I26.9', name: 'Pulmonary embolism without mention of acute cor pulmonale', keys: ['pe', 'pulmonary embolism'] },
        { code: 'I80.2', name: 'Phlebitis and thrombophlebitis of other deep vessels of lower extremities', keys: ['dvt', 'deep vein thrombosis'] },
        { code: 'I63.9', name: 'Cerebral infarction, unspecified', keys: ['cva', 'stroke', 'ischemic stroke'] },
        { code: 'G45.9', name: 'Transient cerebral ischaemic attack, unspecified', keys: ['tia', 'mini stroke'] },
        { code: 'R55', name: 'Syncope and collapse', keys: ['syncope', 'faint', 'fainting', 'loc', 'collapse'] },
        { code: 'R00.0', name: 'Tachycardia, unspecified', keys: ['tachycardia', 'fast heart rate', 'palpitation'] },
        { code: 'R00.2', name: 'Palpitations', keys: ['palpitations', 'palpitation'] },
        { code: 'N39.0', name: 'Urinary tract infection, site not specified', keys: ['uti', 'urinary tract infection', 'dysuria'] },
        { code: 'N20.0', name: 'Calculus of kidney', keys: ['renal stone', 'kidney stone', 'nephrolithiasis', 'renal colic'] },
        { code: 'N23', name: 'Unspecified renal colic', keys: ['renal colic', 'flank pain'] },
        { code: 'N17.9', name: 'Acute kidney failure, unspecified', keys: ['aki', 'acute kidney injury', 'acute renal failure'] },
        { code: 'N18.9', name: 'Chronic kidney disease, unspecified', keys: ['ckd', 'chronic kidney disease'] },
        { code: 'A09.9', name: 'Gastroenteritis and colitis of unspecified origin', keys: ['age', 'gastroenteritis', 'diarrhea', 'diarrhoea', 'ge'] },
        { code: 'R10.4', name: 'Other and unspecified abdominal pain', keys: ['ap', 'abdominal pain', 'stomach pain', 'belly pain'] },
        { code: 'R10.31', name: 'Right lower quadrant pain', keys: ['rlq pain', 'right iliac fossa pain', 'rif pain'] },
        { code: 'K35.8', name: 'Acute appendicitis, other and unspecified', keys: ['appendicitis', 'acute appendicitis'] },
        { code: 'K80.2', name: 'Calculus of gallbladder without cholecystitis', keys: ['gallstone', 'cholelithiasis', 'biliary colic'] },
        { code: 'K81.0', name: 'Acute cholecystitis', keys: ['cholecystitis'] },
        { code: 'K21.9', name: 'Gastro-oesophageal reflux disease without oesophagitis', keys: ['gerd', 'acid reflux', 'heartburn'] },
        { code: 'K29.7', name: 'Gastritis, unspecified', keys: ['gastritis', 'epigastric pain'] },
        { code: 'K27.9', name: 'Peptic ulcer, site unspecified', keys: ['pud', 'peptic ulcer', 'stomach ulcer'] },
        { code: 'K59.0', name: 'Constipation', keys: ['constipation'] },
        { code: 'R11', name: 'Nausea and vomiting', keys: ['nv', 'nausea', 'vomiting', 'emesis'] },
        { code: 'E11.9', name: 'Type 2 diabetes mellitus without complications', keys: ['dm', 'dm2', 't2dm', 'diabetes', 'diabetes mellitus'] },
        { code: 'E10.9', name: 'Type 1 diabetes mellitus without complications', keys: ['dm1', 't1dm', 'type 1 diabetes'] },
        { code: 'E11.1', name: 'Type 2 diabetes mellitus with ketoacidosis', keys: ['dka', 'diabetic ketoacidosis', 'ketoacidosis'] },
        { code: 'E16.2', name: 'Hypoglycaemia, unspecified', keys: ['hypoglycemia', 'hypoglycaemia', 'low blood sugar'] },
        { code: 'E86', name: 'Volume depletion', keys: ['dehydration', 'hypovolemia'] },
        { code: 'E87.6', name: 'Hypokalaemia', keys: ['hypokalemia', 'low potassium'] },
        { code: 'E87.5', name: 'Hyperkalaemia', keys: ['hyperkalemia', 'high potassium'] },
        { code: 'E87.1', name: 'Hypo-osmolality and hyponatraemia', keys: ['hyponatremia', 'low sodium'] },
        { code: 'R50.9', name: 'Fever, unspecified', keys: ['fever', 'pyrexia', 'febrile'] },
        { code: 'R51', name: 'Headache', keys: ['ha', 'headache', 'cephalgia'] },
        { code: 'G43.9', name: 'Migraine, unspecified', keys: ['migraine'] },
        { code: 'R42', name: 'Dizziness and giddiness', keys: ['dizziness', 'vertigo', 'lightheaded'] },
        { code: 'R56.8', name: 'Other and unspecified convulsions', keys: ['sz', 'seizure', 'convulsion', 'fit'] },
        { code: 'M54.5', name: 'Low back pain', keys: ['lbp', 'lba', 'low back pain', 'backache', 'back pain'] },
        { code: 'M54.2', name: 'Cervicalgia', keys: ['neck pain', 'cervicalgia'] },
        { code: 'M25.5', name: 'Pain in joint', keys: ['arthralgia', 'joint pain', 'knee pain'] },
        { code: 'M79.1', name: 'Myalgia', keys: ['myalgia', 'muscle pain', 'body ache'] },
        { code: 'H66.9', name: 'Otitis media, unspecified', keys: ['om', 'aom', 'otitis media', 'ear infection'] },
        { code: 'H10.9', name: 'Conjunctivitis, unspecified', keys: ['conjunctivitis', 'red eye', 'pink eye'] },
        { code: 'L03.9', name: 'Cellulitis, unspecified', keys: ['cellulitis', 'skin infection'] },
        { code: 'L50.9', name: 'Urticaria, unspecified', keys: ['urticaria', 'hives', 'allergic rash'] },
        { code: 'T78.4', name: 'Allergy, unspecified', keys: ['allergy', 'allergic reaction'] },
        { code: 'T78.2', name: 'Anaphylactic shock, unspecified', keys: ['anaphylaxis', 'anaphylactic shock'] },
        { code: 'S09.9', name: 'Unspecified injury of head', keys: ['head injury', 'head trauma'] },
        { code: 'S61.9', name: 'Open wound of wrist and hand, part unspecified', keys: ['hand laceration', 'laceration', 'cut wound'] },
        { code: 'S93.4', name: 'Sprain and strain of ankle', keys: ['ankle sprain', 'sprain', 'twisted ankle'] },
        { code: 'T14.1', name: 'Open wound of unspecified body region', keys: ['open wound', 'laceration', 'wound'] },
        { code: 'T14.2', name: 'Fracture of unspecified body region', keys: ['fx', 'fracture', 'broken bone'] },
        { code: 'T14.0', name: 'Superficial injury of unspecified body region', keys: ['contusion', 'bruise', 'abrasion'] },
        { code: 'T30.0', name: 'Burn of unspecified body region, unspecified degree', keys: ['burn', 'burns'] },
        { code: 'V89.2', name: 'Person injured in unspecified motor-vehicle accident, traffic', keys: ['rta', 'mva', 'car accident', 'traffic accident'] },
        { code: 'D64.9', name: 'Anaemia, unspecified', keys: ['anemia', 'anaemia', 'low hb'] },
        { code: 'A41.9', name: 'Sepsis, unspecified', keys: ['sepsis', 'septic shock'] },
        { code: 'F41.9', name: 'Anxiety disorder, unspecified', keys: ['anxiety', 'panic attack'] },
        { code: 'F32.9', name: 'Depressive episode, unspecified', keys: ['depression'] },
        { code: 'R53', name: 'Malaise and fatigue', keys: ['fatigue', 'weakness', 'tiredness', 'malaise'] },
        { code: 'R04.0', name: 'Epistaxis', keys: ['epistaxis', 'nosebleed'] },
        { code: 'R21', name: 'Rash and other nonspecific skin eruption', keys: ['rash', 'skin rash'] },
        { code: 'B34.9', name: 'Viral infection, unspecified', keys: ['viral infection', 'viral illness', 'vurf'] }
    ];

    let currentInsertMode = 'name';

    try {
        if (typeof GM_getValue === 'function') {
            const saved = GM_getValue(MODE_STORAGE_KEY, 'name');
            if (saved === 'code' || saved === 'name') currentInsertMode = saved;
        }
    } catch (e) {
        currentInsertMode = 'name';
    }

    function saveInsertMode(mode) {
        currentInsertMode = mode;
        try {
            if (typeof GM_setValue === 'function') GM_setValue(MODE_STORAGE_KEY, mode);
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
            #${TOGGLE_ID} {
                display: inline-flex !important;
                flex-direction: row !important;
                align-items: center !important;
                gap: 7px !important;
                height: 30px !important;
                min-height: 30px !important;
                margin: 0 0 0 10px !important;
                padding: 0 12px !important;
                border-radius: 6px !important;
                background: linear-gradient(135deg, #0d7a4f 0%, #149963 60%, #1ab374 100%) !important;
                border: 1px solid #0a6340 !important;
                box-shadow: 0 2px 6px rgba(13, 122, 79, 0.22) !important;
                color: #ffffff !important;
                font-family: "Segoe UI", Tahoma, Arial, sans-serif !important;
                font-size: 12px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                cursor: pointer !important;
                vertical-align: middle !important;
                white-space: nowrap !important;
                text-transform: none !important;
                direction: ltr !important;
                z-index: 9999 !important;
            }
            #${TOGGLE_ID}:hover {
                filter: brightness(1.06) !important;
            }
            #${TOGGLE_ID}.active {
                background: linear-gradient(135deg, #09593a 0%, #0d7a4f 100%) !important;
            }
            #${TOGGLE_ID} .ngh-icd-brand-mini {
                display: inline-flex !important;
                align-items: center !important;
                padding: 2px 6px !important;
                border-radius: 999px !important;
                background: rgba(0, 0, 0, 0.25) !important;
                border: 1px solid rgba(255, 255, 255, 0.25) !important;
                color: #ecfdf5 !important;
                font-size: 9.5px !important;
                font-weight: 700 !important;
                line-height: 1.1 !important;
            }
            #${WRAPPER_ID} {
                position: relative !important;
                display: none !important;
                width: 100% !important;
                max-width: 720px !important;
                box-sizing: border-box !important;
                margin: 8px 0 12px 0 !important;
                padding: 0 !important;
                font-family: "Segoe UI", Tahoma, Arial, sans-serif !important;
                direction: ltr !important;
                overflow: visible !important;
                z-index: 9999 !important;
                clear: both !important;
                float: none !important;
            }
            #${WRAPPER_ID}.expanded {
                display: block !important;
            }
            #${WRAPPER_ID} * {
                box-sizing: border-box !important;
                float: none !important;
                font-family: "Segoe UI", Tahoma, Arial, sans-serif !important;
            }
            #${WRAPPER_ID} .ngh-icd-bar {
                display: flex !important;
                flex-direction: row !important;
                flex-wrap: nowrap !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 6px !important;
                width: 100% !important;
                padding: 6px 8px !important;
                border-radius: 9px !important;
                background: linear-gradient(135deg, #0d7a4f 0%, #149963 60%, #1ab374 100%) !important;
                border: 1px solid #0a6340 !important;
                box-shadow: 0 3px 10px rgba(13, 122, 79, 0.22) !important;
            }
            #${WRAPPER_ID} .ngh-icd-search-box {
                position: relative !important;
                flex: 1 1 auto !important;
                display: flex !important;
                align-items: center !important;
                min-width: 140px !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
            }
            #${WRAPPER_ID} .ngh-icd-input {
                position: static !important;
                display: block !important;
                width: 100% !important;
                height: 30px !important;
                min-height: 30px !important;
                margin: 0 !important;
                padding: 2px 26px 2px 9px !important;
                border: 1px solid rgba(255, 255, 255, 0.55) !important;
                border-radius: 6px !important;
                background: #ffffff !important;
                color: #163325 !important;
                font-size: 12.5px !important;
                font-weight: 500 !important;
                line-height: 20px !important;
                outline: none !important;
                box-shadow: none !important;
            }
            #${WRAPPER_ID} .ngh-icd-input::placeholder {
                color: #6b8a7a !important;
                font-weight: 400 !important;
            }
            #${WRAPPER_ID} .ngh-icd-clear {
                position: absolute !important;
                right: 6px !important;
                top: 50% !important;
                transform: translateY(-50%) !important;
                width: 17px !important;
                height: 17px !important;
                min-width: 17px !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                border-radius: 50% !important;
                background: #e2ebe6 !important;
                color: #365748 !important;
                font-size: 11px !important;
                line-height: 17px !important;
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
            #${WRAPPER_ID} .ngh-icd-google-btn,
            #${WRAPPER_ID} .ngh-icd-collapse-btn {
                position: static !important;
                flex: 0 0 auto !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: auto !important;
                height: 26px !important;
                min-height: 26px !important;
                margin: 0 !important;
                padding: 0 8px !important;
                border: 1px solid rgba(255, 255, 255, 0.45) !important;
                border-radius: 5px !important;
                background: rgba(255, 255, 255, 0.18) !important;
                color: #ffffff !important;
                font-size: 10.5px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                cursor: pointer !important;
                white-space: nowrap !important;
                text-transform: none !important;
                box-shadow: none !important;
            }
            #${WRAPPER_ID} .ngh-icd-google-btn {
                background: #1a73e8 !important;
                border-color: rgba(255, 255, 255, 0.6) !important;
            }
            #${WRAPPER_ID} .ngh-icd-collapse-btn {
                background: rgba(0, 0, 0, 0.25) !important;
                border-color: rgba(255, 255, 255, 0.35) !important;
            }
            #${WRAPPER_ID} .ngh-icd-mode-btn:hover {
                background: rgba(255, 255, 255, 0.3) !important;
            }
            #${WRAPPER_ID} .ngh-icd-google-btn:hover {
                background: #1558b0 !important;
            }
            #${WRAPPER_ID} .ngh-icd-collapse-btn:hover {
                background: rgba(0, 0, 0, 0.42) !important;
            }
            #${WRAPPER_ID} .ngh-icd-brand {
                position: static !important;
                flex: 0 0 auto !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: auto !important;
                height: 22px !important;
                margin: 0 !important;
                padding: 0 8px !important;
                border-radius: 999px !important;
                background: rgba(0, 0, 0, 0.28) !important;
                border: 1px solid rgba(255, 255, 255, 0.25) !important;
                color: #ecfdf5 !important;
                font-size: 9.5px !important;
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
                max-height: 290px !important;
                overflow-y: auto !important;
                background: #ffffff !important;
                border: 1px solid #0d7a4f !important;
                border-radius: 8px !important;
                box-shadow: 0 10px 24px rgba(10, 56, 36, 0.24) !important;
                display: none !important;
                z-index: 100000 !important;
            }
            #${WRAPPER_ID}.expanded .ngh-icd-dropdown.open {
                display: block !important;
            }
            #${WRAPPER_ID} .ngh-icd-status {
                padding: 9px 11px !important;
                color: #4f6f60 !important;
                font-size: 11.5px !important;
                text-align: center !important;
                line-height: 1.4 !important;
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

    function levenshtein(a, b) {
        const m = a.length;
        const n = b.length;
        if (m === 0) return n;
        if (n === 0) return m;
        const dp = new Array(n + 1);
        for (let j = 0; j <= n; j++) dp[j] = j;
        for (let i = 1; i <= m; i++) {
            let prev = dp[0];
            dp[0] = i;
            for (let j = 1; j <= n; j++) {
                const temp = dp[j];
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
                prev = temp;
            }
        }
        return dp[n];
    }

    function searchLocalIcd(rawQuery) {
        const q = rawQuery.trim().toLowerCase();
        if (q.length < 2) return [];

        const scored = [];
        for (let i = 0; i < ICD_DB.length; i++) {
            const entry = ICD_DB[i];
            const codeLow = entry.code.toLowerCase();
            const nameLow = entry.name.toLowerCase();
            const allTerms = [codeLow, nameLow, ...entry.keys];

            let bestScore = 0;

            for (let t = 0; t < allTerms.length; t++) {
                const term = allTerms[t];
                if (term === q) {
                    bestScore = Math.max(bestScore, 100);
                } else if (term.startsWith(q)) {
                    bestScore = Math.max(bestScore, 90);
                } else if (term.includes(q)) {
                    bestScore = Math.max(bestScore, 80);
                } else {
                    // Word-level fuzzy similarity for typos like "pnumonia", "astma", "diabetis"
                    const words = term.split(/[\s,()-]+/).filter((w) => w.length >= 3);
                    for (let w = 0; w < words.length; w++) {
                        const word = words[w];
                        const dist = levenshtein(q, word);
                        const maxLen = Math.max(q.length, word.length);
                        const ratio = 1 - dist / maxLen;
                        if (ratio >= 0.62) {
                            bestScore = Math.max(bestScore, Math.round(ratio * 75));
                        }
                    }
                }
            }

            if (bestScore > 0) {
                scored.push({ entry, score: bestScore });
            }
        }

        scored.sort((a, b) => b.score - a.score || a.entry.name.length - b.entry.name.length);
        return scored.slice(0, 7).map((s) => s.entry);
    }

    function openGoogleSearch(rawQuery) {
        const q = (rawQuery || '').trim();
        if (!q) return;
        const url = `https://www.google.com/search?q=${encodeURIComponent(`${q} icd-10-am`)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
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

    function findAiSuggestionButton() {
        const candidates = document.querySelectorAll('button, a, span, div, label');
        for (let i = 0; i < candidates.length; i++) {
            const el = candidates[i];
            if (el.id === TOGGLE_ID || el.id === WRAPPER_ID) continue;
            const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt || txt.length > 60) continue;
            if (/try\s+our\s+ai[-\s]*power\s+suggestions/i.test(txt)) {
                const clickable = el.closest('button, a') || el;
                return clickable;
            }
        }
        return null;
    }

    function findOuterFieldContainer(targetInput) {
        let el = targetInput;
        for (let i = 0; i < 4; i++) {
            if (!el.parentElement) break;
            const parent = el.parentElement;
            const text = (parent.textContent || '').toLowerCase();
            if (text.includes('diagnosis (icd') || parent.classList.contains('form-group') || parent.classList.contains('mat-form-field')) {
                return parent;
            }
            el = parent;
        }
        return targetInput.parentElement || targetInput;
    }

    function attachHelper(targetInput) {
        if (!targetInput || document.getElementById(WRAPPER_ID) || document.getElementById(TOGGLE_ID)) return;

        injectStyles();

        // Compact toggle button placed next to "Try Our AI-Power Suggestions"
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.id = TOGGLE_ID;
        toggleBtn.title = 'Open Smart ICD-10-AM Helper';

        const toggleText = document.createElement('span');
        toggleText.textContent = '+ Smart ICD-10-AM Helper';

        const toggleBrand = document.createElement('span');
        toggleBrand.className = 'ngh-icd-brand-mini';
        toggleBrand.textContent = 'by Tech Abdullah';

        toggleBtn.appendChild(toggleText);
        toggleBtn.appendChild(toggleBrand);

        // Expandable search bar container rendered cleanly in normal document flow
        const wrapper = document.createElement('div');
        wrapper.id = WRAPPER_ID;

        const bar = document.createElement('div');
        bar.className = 'ngh-icd-bar';

        const searchBox = document.createElement('div');
        searchBox.className = 'ngh-icd-search-box';

        const helperInput = document.createElement('input');
        helperInput.type = 'text';
        helperInput.className = 'ngh-icd-input';
        helperInput.placeholder = 'Fast ICD-10-AM search...';
        helperInput.setAttribute('autocomplete', 'off');
        helperInput.title = 'Instant typo-tolerant ICD-10-AM search (press Enter for Google if not listed)';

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
                ? 'Clicking a result inserts the code'
                : 'Clicking a result inserts the diagnosis name';
        };
        updateModeLabel();
        modeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            saveInsertMode(currentInsertMode === 'name' ? 'code' : 'name');
            updateModeLabel();
        });

        const googleBtn = document.createElement('button');
        googleBtn.type = 'button';
        googleBtn.className = 'ngh-icd-google-btn';
        googleBtn.textContent = 'Google';
        googleBtn.title = 'Open Google search for "<term> icd-10-am"';
        googleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const q = helperInput.value.trim() || targetInput.value.trim();
            if (q) openGoogleSearch(q);
        });

        const brandBadge = document.createElement('span');
        brandBadge.className = 'ngh-icd-brand';
        brandBadge.textContent = 'by Tech Abdullah';

        const collapseBtn = document.createElement('button');
        collapseBtn.type = 'button';
        collapseBtn.className = 'ngh-icd-collapse-btn';
        collapseBtn.textContent = 'Hide';
        collapseBtn.title = 'Collapse helper search bar';

        rightControls.appendChild(modeBtn);
        rightControls.appendChild(googleBtn);
        rightControls.appendChild(brandBadge);
        rightControls.appendChild(collapseBtn);

        const dropdown = document.createElement('div');
        dropdown.className = 'ngh-icd-dropdown';

        bar.appendChild(searchBox);
        bar.appendChild(rightControls);

        wrapper.appendChild(bar);
        wrapper.appendChild(dropdown);

        // Place next to "Try Our AI-Power Suggestions" button if present; otherwise above the outer diagnosis field container
        const aiBtn = findAiSuggestionButton();
        if (aiBtn && aiBtn.parentNode) {
            const aiRow = aiBtn.parentNode;
            aiRow.insertBefore(toggleBtn, aiBtn.nextSibling);
            if (aiRow.parentNode) {
                aiRow.parentNode.insertBefore(wrapper, aiRow.nextSibling);
            } else {
                aiRow.appendChild(wrapper);
            }
        } else {
            const outerContainer = findOuterFieldContainer(targetInput);
            toggleBtn.style.margin = '0 0 8px 0';
            if (outerContainer && outerContainer.parentNode) {
                outerContainer.parentNode.insertBefore(toggleBtn, outerContainer);
                outerContainer.parentNode.insertBefore(wrapper, outerContainer);
            }
        }

        function hideDropdown() {
            dropdown.classList.remove('open');
        }

        function openDropdown() {
            dropdown.classList.add('open');
        }

        function setExpanded(expanded) {
            if (expanded) {
                wrapper.classList.add('expanded');
                toggleBtn.classList.add('active');
                helperInput.focus();
                if (helperInput.value.trim().length >= 2) {
                    const results = searchLocalIcd(helperInput.value.trim());
                    renderResults(results, helperInput.value.trim());
                }
            } else {
                hideDropdown();
                wrapper.classList.remove('expanded');
                toggleBtn.classList.remove('active');
            }
        }

        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isExpanded = wrapper.classList.contains('expanded');
            setExpanded(!isExpanded);
        });

        collapseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            setExpanded(false);
        });

        function renderResults(results, queryText) {
            dropdown.innerHTML = '';

            if (results.length === 0) {
                const status = document.createElement('div');
                status.className = 'ngh-icd-status';
                status.textContent = `No local match for "${queryText}". Click "Google" button for exact ICD-10-AM.`;
                dropdown.appendChild(status);
                openDropdown();
                return;
            }

            const hint = document.createElement('div');
            hint.className = 'ngh-icd-hint';
            hint.textContent = `Instant ICD-10-AM matches for "${queryText}"`;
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

        helperInput.addEventListener('input', () => {
            const val = helperInput.value.trim();
            if (val) {
                clearBtn.classList.add('visible');
            } else {
                clearBtn.classList.remove('visible');
            }

            if (val.length < 2) {
                hideDropdown();
                return;
            }

            const results = searchLocalIcd(val);
            renderResults(results, val);
        });

        helperInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideDropdown();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const val = helperInput.value.trim();
                const results = searchLocalIcd(val);
                if (results.length > 0) {
                    const top = results[0];
                    setNativeInputValue(targetInput, currentInsertMode === 'code' ? top.code : top.name);
                    hideDropdown();
                } else if (val) {
                    openGoogleSearch(val);
                }
            }
        });

        clearBtn.addEventListener('click', () => {
            helperInput.value = '';
            clearBtn.classList.remove('visible');
            hideDropdown();
            helperInput.focus();
        });

        document.addEventListener('click', (e) => {
            if (!wrapper.contains(e.target) && !toggleBtn.contains(e.target)) {
                hideDropdown();
            }
        });
    }

    function scanForInput() {
        const target = document.querySelector(TARGET_SELECTOR);
        if (target && !document.getElementById(WRAPPER_ID) && !document.getElementById(TOGGLE_ID)) {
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