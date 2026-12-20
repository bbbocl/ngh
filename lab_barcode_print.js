// @name Lab Barcode Auto Print
// @match https://apphiss1vi.moh.gov.sa/*

(function (window, document) {
    'use strict';

    const BTN_ID = 'ngh-auto-print-lab-btn';
    const STYLE_ID = 'ngh-auto-print-lab-style';
    const TOAST_ID = 'ngh-auto-print-lab-toast';
    const STEALTH_CLASS = 'ngh-lab-bg-running';
    let isRunning = false;

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${BTN_ID} {
                margin-top: 4px;
                margin-bottom: 4px;
                background-color: #0d6efd !important;
                color: #ffffff !important;
                border-color: #0b5ed7 !important;
                font-weight: 600;
                transition: background-color 0.15s ease, opacity 0.15s ease;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
            }
            #${BTN_ID}:hover:not(:disabled) {
                background-color: #0b5ed7 !important;
            }
            #${BTN_ID}:disabled {
                opacity: 0.65;
                cursor: wait;
            }
            #${TOAST_ID} {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 2147483647;
                background: #1e293b;
                color: #f8fafc;
                padding: 10px 16px;
                border-radius: 8px;
                font-size: 13px;
                font-family: system-ui, -apple-system, sans-serif;
                box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
                border-left: 4px solid #0d6efd;
                opacity: 0;
                transform: translateY(10px);
                transition: opacity 0.2s ease, transform 0.2s ease;
                pointer-events: none;
            }
            #${TOAST_ID}.show {
                opacity: 1;
                transform: translateY(0);
            }
            #${TOAST_ID}.error {
                border-left-color: #ef4444;
            }
            #${TOAST_ID}.success {
                border-left-color: #10b981;
            }
            /* Visual stealth mode: keep layout and click events active while hiding modals */
            body.${STEALTH_CLASS} .modal,
            body.${STEALTH_CLASS} .modal-backdrop,
            body.${STEALTH_CLASS} [role="dialog"] {
                opacity: 0 !important;
                transition: none !important;
            }
        `;
        document.head.appendChild(style);
    }

    let toastTimer = null;
    function showToast(message, type = 'info', duration = 3000) {
        let toast = document.getElementById(TOAST_ID);
        if (!toast) {
            toast = document.createElement('div');
            toast.id = TOAST_ID;
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.className = 'show' + (type !== 'info' ? ` ${type}` : '');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, duration);
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function isVisible(el) {
        if (!el || !el.isConnected) return false;
        if (el.closest('.ag-invisible, .ag-hidden')) return false;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== 'hidden' &&
            style.display !== 'none'
        );
    }

    function waitForCondition(predicate, timeout = 8000, interval = 150, label = 'element') {
        return new Promise((resolve, reject) => {
            const start = Date.now();
            const timer = setInterval(() => {
                try {
                    const result = predicate();
                    if (result) {
                        clearInterval(timer);
                        resolve(result);
                        return;
                    }
                } catch (err) {
                    // Ignore transient DOM errors during Angular/AG Grid re-render
                }
                if (Date.now() - start >= timeout) {
                    clearInterval(timer);
                    reject(new Error(`Timeout waiting for ${label}`));
                }
            }, interval);
        });
    }

    function findTaskListButton() {
        const buttons = Array.from(
            document.querySelectorAll('button.nova-btn.nova-btn--md.nova-btn--with-icon')
        );
        const byText = buttons.find(
            (btn) => btn.id !== BTN_ID && /Task List/i.test(btn.textContent || '')
        );
        if (byText) return byText;

        const byNth = document.querySelector(
            'button.nova-btn.nova-btn--md.nova-btn--with-icon:nth-of-type(13)'
        );
        return byNth && byNth.id !== BTN_ID ? byNth : null;
    }

    function findLaboratoryGroupRow() {
        const rows = Array.from(document.querySelectorAll('.ag-row, [role="row"]'));
        return (
            rows.find((row) => {
                if (!isVisible(row)) return false;
                const text = (row.textContent || '').trim();
                const isGroup =
                    Boolean(row.querySelector('.ag-group-contracted, .ag-group-expanded')) ||
                    row.getAttribute('aria-level') === '1' ||
                    /\bLABORATORY\s*\(\d+\)/i.test(text);
                return isGroup && /\bLABORATORY\b/i.test(text);
            }) || rows.find((row) => isVisible(row) && /\bLABORATORY\b/i.test(row.textContent || ''))
        );
    }

    function getAgGridViewport(referenceEl) {
        if (referenceEl) {
            const root = referenceEl.closest('.ag-root-wrapper, .ag-root');
            if (root) {
                const vp = root.querySelector('.ag-body-viewport');
                if (vp) return vp;
            }
        }
        return document.querySelector('.ag-body-viewport');
    }

    function getRowsByIndex(gridRoot) {
        const scope = gridRoot || document;
        const rows = Array.from(scope.querySelectorAll('.ag-row[row-index]'));
        const map = new Map();

        for (const row of rows) {
            if (!isVisible(row)) continue;
            const idx = parseInt(row.getAttribute('row-index'), 10);
            if (Number.isNaN(idx)) continue;
            if (!map.has(idx)) {
                map.set(idx, []);
            }
            map.get(idx).push(row);
        }
        return map;
    }

    function isGroupHeaderRow(rowElements, labLevel) {
        return rowElements.some((r) => {
            const hasToggle = Boolean(r.querySelector('.ag-group-contracted, .ag-group-expanded'));
            const level = parseInt(r.getAttribute('aria-level') || '2', 10);
            return hasToggle && level <= labLevel;
        });
    }

    function getRowReprintButton(rowElements) {
        for (const r of rowElements) {
            const buttons = Array.from(
                r.querySelectorAll(
                    'app-do-action-cell-renderer button.btn.btn-primary.btn-sm, button.btn.btn-primary.btn-sm'
                )
            );
            const reprintBtn = buttons.find(
                (b) => /^\s*Reprint\s*$/i.test(b.textContent || '') && !b.disabled && isVisible(b)
            );
            if (reprintBtn) return reprintBtn;
        }
        return null;
    }

    function getRowCheckbox(rowElements) {
        // Already printed rows show Reprint and keep their AG Grid checkbox hidden in DOM
        if (getRowReprintButton(rowElements)) return null;

        for (const r of rowElements) {
            const cb = r.querySelector(
                'input[id^="ag-input-id-"][type="checkbox"], .ag-selection-checkbox input[type="checkbox"]'
            );
            if (!cb || cb.disabled) continue;

            const wrapper = cb.closest('.ag-selection-checkbox, .ag-checkbox-input-wrapper') || cb;
            if (isVisible(cb) || isVisible(wrapper)) {
                return cb;
            }
        }
        return null;
    }

    function isRowSelected(rowElements, cb) {
        if (cb && cb.checked) return true;
        return rowElements.some((r) => r.classList.contains('ag-row-selected'));
    }

    function findPrintButton() {
        const modalBtns = Array.from(
            document.querySelectorAll('div.modal-footer button.btn.btn-primary.ladda-button')
        );
        const matches = modalBtns.filter(
            (b) => /\bPrint\b/i.test(b.textContent || '') && !b.disabled && isVisible(b)
        );
        if (matches.length > 0) {
            return matches[matches.length - 1];
        }

        const fallback = document.querySelector(
            'div.modal-footer:nth-of-type(3) > button.btn.btn-primary.ladda-button:nth-of-type(1)'
        );
        return fallback && !fallback.disabled && isVisible(fallback) ? fallback : null;
    }

    function findCollectButton() {
        const candidates = Array.from(
            document.querySelectorAll('button.btn.btn-success.btn-margin')
        );
        const byText = candidates.find(
            (b) => /Collect Selected/i.test(b.textContent || '') && !b.disabled && isVisible(b)
        );
        if (byText) return byText;

        const fallback = document.querySelector(
            'button.btn.btn-success.btn-margin:nth-of-type(1)'
        );
        return fallback && !fallback.disabled && isVisible(fallback) ? fallback : null;
    }

    async function selectCheckboxSafely(rowElements, cb) {
        if (isRowSelected(rowElements, cb)) return true;

        cb.click();
        await sleep(100);
        if (isRowSelected(rowElements, cb)) return true;

        const wrapper = cb.closest('.ag-checkbox-input-wrapper, .ag-selection-checkbox');
        if (wrapper) {
            wrapper.click();
            await sleep(100);
        }
        return isRowSelected(rowElements, cb);
    }

    async function selectAllLabCheckboxes(gridRoot, viewport, labRowIndex, labLevel) {
        const processedIndices = new Set();
        let selectedCount = 0;

        if (viewport) {
            viewport.scrollTop = 0;
            await sleep(150);
        }

        let reachedNextGroup = false;
        for (let pass = 0; pass < 25; pass++) {
            const rowMap = getRowsByIndex(gridRoot);
            const sortedIndices = Array.from(rowMap.keys()).sort((a, b) => a - b);

            for (const idx of sortedIndices) {
                if (idx <= labRowIndex) continue;
                const rowElements = rowMap.get(idx);

                if (isGroupHeaderRow(rowElements, labLevel)) {
                    reachedNextGroup = true;
                    break;
                }

                if (processedIndices.has(idx)) continue;
                processedIndices.add(idx);

                const cb = getRowCheckbox(rowElements);
                if (cb) {
                    const ok = await selectCheckboxSafely(rowElements, cb);
                    if (ok) selectedCount++;
                }
            }

            if (reachedNextGroup || !viewport) break;

            const maxScroll = viewport.scrollHeight - viewport.clientHeight;
            if (maxScroll <= 0 || viewport.scrollTop >= maxScroll - 2) {
                break;
            }

            const prevScroll = viewport.scrollTop;
            viewport.scrollTop = Math.min(
                maxScroll,
                viewport.scrollTop + Math.max(120, Math.floor(viewport.clientHeight * 0.7))
            );
            await sleep(220);
            if (viewport.scrollTop === prevScroll) break;
        }

        return selectedCount;
    }

    async function runReprintAllLabs(gridRoot, viewport, labRowIndex, labLevel) {
        const processedIndices = new Set();
        let reprintedCount = 0;

        if (viewport) {
            viewport.scrollTop = 0;
            await sleep(150);
        }

        let reachedNextGroup = false;
        for (let pass = 0; pass < 25; pass++) {
            const rowMap = getRowsByIndex(gridRoot);
            const sortedIndices = Array.from(rowMap.keys()).sort((a, b) => a - b);

            for (const idx of sortedIndices) {
                if (idx <= labRowIndex) continue;
                const rowElements = rowMap.get(idx);

                if (isGroupHeaderRow(rowElements, labLevel)) {
                    reachedNextGroup = true;
                    break;
                }

                if (processedIndices.has(idx)) continue;

                const reprintBtn = getRowReprintButton(rowElements);
                if (!reprintBtn) {
                    processedIndices.add(idx);
                    continue;
                }

                processedIndices.add(idx);
                showToast(`Reprinting lab item #${reprintedCount + 1}...`);
                reprintBtn.click();

                const printBtn = await waitForCondition(
                    () => findPrintButton(),
                    8000,
                    150,
                    `Print button (item #${reprintedCount + 1})`
                );
                await sleep(180);
                printBtn.click();
                reprintedCount++;

                // Wait for print modal to close before moving to the next lab item
                try {
                    await waitForCondition(() => !findPrintButton(), 6000, 150, 'print modal close');
                } catch (e) {
                    const closeBtns = Array.from(
                        document.querySelectorAll('.modal .close, .modal button[data-dismiss="modal"]')
                    ).filter((el) => isVisible(el));
                    if (closeBtns.length > 0) {
                        closeBtns[closeBtns.length - 1].click();
                    }
                }
                await sleep(300);
            }

            if (reachedNextGroup || !viewport) break;

            const maxScroll = viewport.scrollHeight - viewport.clientHeight;
            if (maxScroll <= 0 || viewport.scrollTop >= maxScroll - 2) {
                break;
            }

            const prevScroll = viewport.scrollTop;
            viewport.scrollTop = Math.min(
                maxScroll,
                viewport.scrollTop + Math.max(120, Math.floor(viewport.clientHeight * 0.7))
            );
            await sleep(220);
            if (viewport.scrollTop === prevScroll) break;
        }

        return reprintedCount;
    }

    async function runAutoPrintWorkflow() {
        if (isRunning) return;
        isRunning = true;

        const customBtn = document.getElementById(BTN_ID);
        if (customBtn) customBtn.disabled = true;

        document.body.classList.add(STEALTH_CLASS);

        try {
            // Step 1: Open Task List
            const taskListBtn = findTaskListButton();
            if (!taskListBtn) {
                throw new Error('Task List button not found.');
            }
            showToast('Step 1: Opening Task List...');
            taskListBtn.click();

            // Step 2: Locate and expand LABORATORY group
            showToast('Step 2: Locating Laboratory section...');
            const labTarget = await waitForCondition(
                () => {
                    const labRow = findLaboratoryGroupRow();
                    if (labRow) {
                        const closedIcon = labRow.querySelector('span.ag-icon.ag-icon-tree-closed');
                        const openIcon = labRow.querySelector('span.ag-icon.ag-icon-tree-open');
                        if (closedIcon && isVisible(closedIcon)) return { type: 'closed', el: closedIcon, row: labRow };
                        if (openIcon && isVisible(openIcon)) return { type: 'open', el: openIcon, row: labRow };
                    }
                    const fallbackIcon = document.querySelector(
                        'span.ag-group-contracted:nth-of-type(2) > span.ag-icon.ag-icon-tree-closed'
                    );
                    if (fallbackIcon && isVisible(fallbackIcon)) {
                        return { type: 'closed', el: fallbackIcon, row: fallbackIcon.closest('.ag-row') };
                    }
                    return null;
                },
                8000,
                150,
                'LABORATORY group row'
            );

            if (labTarget.type === 'closed') {
                labTarget.el.click();
                await sleep(500);
            }

            const labRow = findLaboratoryGroupRow() || labTarget.row;
            if (!labRow) {
                throw new Error('Laboratory group row not found.');
            }

            const gridRoot = labRow.closest('.ag-root-wrapper, .ag-root') || document;
            const viewport = getAgGridViewport(labRow);
            const labRowIndex = parseInt(labRow.getAttribute('row-index') || '0', 10);
            const labLevel = parseInt(labRow.getAttribute('aria-level') || '1', 10);

            // Wait briefly for child rows to render
            await waitForCondition(
                () => {
                    const map = getRowsByIndex(gridRoot);
                    for (const idx of map.keys()) {
                        if (idx > labRowIndex) return true;
                    }
                    return false;
                },
                5000,
                150,
                'Laboratory child rows'
            );

            // Detect mode: visible Checkboxes (First Print) vs Reprint buttons (Second Print)
            const initialMap = getRowsByIndex(gridRoot);
            const sortedInitialIndices = Array.from(initialMap.keys()).sort((a, b) => a - b);
            let hasVisibleCheckboxes = false;
            let hasReprintButtons = false;

            for (const idx of sortedInitialIndices) {
                if (idx <= labRowIndex) continue;
                const rowElements = initialMap.get(idx);
                if (isGroupHeaderRow(rowElements, labLevel)) break;

                if (getRowReprintButton(rowElements)) {
                    hasReprintButtons = true;
                } else if (getRowCheckbox(rowElements)) {
                    hasVisibleCheckboxes = true;
                }
            }

            if (hasVisibleCheckboxes) {
                // Mode 1: First print workflow (Select All -> Collect Selected -> Print)
                showToast('Step 3: Selecting all lab items...');
                const selectedCount = await selectAllLabCheckboxes(gridRoot, viewport, labRowIndex, labLevel);

                if (selectedCount === 0) {
                    throw new Error('No laboratory checkboxes could be selected.');
                }

                showToast(`Step 4: Collecting ${selectedCount} item(s)...`);
                const collectBtn = await waitForCondition(
                    () => findCollectButton(),
                    6000,
                    150,
                    'Collect Selected button'
                );
                collectBtn.click();

                showToast('Step 5: Sending barcodes to print...');
                const printBtn = await waitForCondition(
                    () => findPrintButton(),
                    8000,
                    150,
                    'Print button'
                );
                await sleep(200);
                printBtn.click();

                try {
                    await waitForCondition(() => !findPrintButton(), 5000, 150, 'print modal close');
                } catch (e) {
                    // Proceed even if modal remains open
                }

                showToast(`Sent ${selectedCount} lab barcode(s) to print.`, 'success', 3500);
            } else if (hasReprintButtons) {
                // Mode 2: Reprint workflow (Click Reprint -> Print for each lab item)
                showToast('Reprint mode detected. Processing lab items...');
                const reprintedCount = await runReprintAllLabs(gridRoot, viewport, labRowIndex, labLevel);

                if (reprintedCount === 0) {
                    throw new Error('No Reprint buttons could be processed.');
                }

                showToast(`Reprinted ${reprintedCount} lab barcode(s) successfully.`, 'success', 3500);
            } else {
                throw new Error('No selectable lab checkboxes or Reprint buttons found.');
            }
        } catch (err) {
            console.error('[Lab Barcode Auto Print]', err);
            showToast(`Auto Print stopped: ${err.message}`, 'error', 4500);
        } finally {
            document.body.classList.remove(STEALTH_CLASS);
            isRunning = false;
            const btn = document.getElementById(BTN_ID);
            if (btn) btn.disabled = false;
        }
    }

    function ensureButtonInjected() {
        const taskListBtn = findTaskListButton();
        if (!taskListBtn || !isVisible(taskListBtn)) return;

        const existingBtn = document.getElementById(BTN_ID);
        if (existingBtn) {
            if (taskListBtn.nextElementSibling !== existingBtn) {
                taskListBtn.insertAdjacentElement('afterend', existingBtn);
            }
            return;
        }

        const customBtn = document.createElement('button');
        customBtn.id = BTN_ID;
        customBtn.type = 'button';
        customBtn.className = 'nova-btn nova-btn--md nova-btn--with-icon';
        customBtn.title = 'Automatically print or reprint all Lab barcodes';
        customBtn.textContent = 'Print Lab Barcodes';

        const computed = getComputedStyle(taskListBtn);
        if (computed.width && computed.width !== 'auto') {
            customBtn.style.width = computed.width;
        }

        customBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            runAutoPrintWorkflow();
        });

        taskListBtn.insertAdjacentElement('afterend', customBtn);
    }

    function init() {
        injectStyles();
        ensureButtonInjected();

        const observer = new MutationObserver(() => {
            ensureButtonInjected();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window, document);