// @name Lab Barcode Auto Print
// @match https://apphiss1vi.moh.gov.sa/*

(function (window, document) {
    'use strict';

    const BTN_ID = 'ngh-auto-print-lab-btn';
    const STYLE_ID = 'ngh-auto-print-lab-style';
    const TOAST_ID = 'ngh-auto-print-lab-toast';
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
                z-index: 999999;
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
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    }

    function waitForCondition(predicate, timeout = 8000, interval = 150) {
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
                    // Ignore transient DOM errors during re-render
                }
                if (Date.now() - start >= timeout) {
                    clearInterval(timer);
                    reject(new Error('Timeout waiting for element'));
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
        return rows.find((row) => /\bLABORATORY\b/i.test(row.textContent || ''));
    }

    function getLaboratoryCheckboxes() {
        const labRow = findLaboratoryGroupRow();
        if (labRow) {
            const labLevel = parseInt(labRow.getAttribute('aria-level') || '1', 10);
            const allRows = Array.from(
                document.querySelectorAll('.ag-center-cols-container .ag-row, .ag-pinned-left-cols-container .ag-row, [role="row"]')
            );

            // Sort rows vertically by screen position to accurately capture rows below LABORATORY
            const sortedRows = allRows
                .filter((r) => isVisible(r))
                .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

            const labTop = labRow.getBoundingClientRect().top;
            const targetCheckboxes = [];
            const seenInputs = new Set();

            for (const row of sortedRows) {
                const top = row.getBoundingClientRect().top;
                if (top <= labTop + 2) continue;

                const rowLevel = parseInt(row.getAttribute('aria-level') || '2', 10);
                const isGroupHeader = Boolean(
                    row.querySelector('.ag-group-contracted, .ag-group-expanded')
                );

                // Stop when reaching the next group header at the same or higher hierarchy level
                if (isGroupHeader && rowLevel <= labLevel) {
                    break;
                }

                const inputs = row.querySelectorAll('input[id^="ag-input-id-"][type="checkbox"], .ag-selection-checkbox input[type="checkbox"]');
                inputs.forEach((input) => {
                    if (!seenInputs.has(input)) {
                        seenInputs.add(input);
                        targetCheckboxes.push(input);
                    }
                });
            }

            if (targetCheckboxes.length > 0) {
                return targetCheckboxes;
            }
        }

        // Fallback: select all visible AG Grid row checkboxes
        return Array.from(
            document.querySelectorAll('input[id^="ag-input-id-"][type="checkbox"]')
        ).filter((input) => isVisible(input) || isVisible(input.parentElement));
    }

    async function runAutoPrintWorkflow() {
        if (isRunning) return;
        isRunning = true;

        const customBtn = document.getElementById(BTN_ID);
        if (customBtn) customBtn.disabled = true;

        try {
            // Step 1: Click Task List button
            const taskListBtn = findTaskListButton();
            if (!taskListBtn) {
                throw new Error('Task List button not found.');
            }
            showToast('Step 1/5: Opening Task List...');
            taskListBtn.click();

            // Step 2: Wait for LABORATORY group and expand it if contracted
            showToast('Step 2/5: Locating Laboratory section...');
            const labTarget = await waitForCondition(() => {
                const labRow = findLaboratoryGroupRow();
                if (labRow) {
                    const closedIcon = labRow.querySelector('span.ag-icon.ag-icon-tree-closed');
                    const openIcon = labRow.querySelector('span.ag-icon.ag-icon-tree-open');
                    if (closedIcon && isVisible(closedIcon)) return { type: 'closed', el: closedIcon };
                    if (openIcon && isVisible(openIcon)) return { type: 'open', el: openIcon };
                }
                const fallbackIcon = document.querySelector(
                    'span.ag-group-contracted:nth-of-type(2) > span.ag-icon.ag-icon-tree-closed'
                );
                if (fallbackIcon && isVisible(fallbackIcon)) {
                    return { type: 'closed', el: fallbackIcon };
                }
                return null;
            }, 8000);

            if (labTarget.type === 'closed') {
                labTarget.el.click();
                await sleep(450);
            }

            // Step 3: Select all checkboxes under Laboratory
            showToast('Step 3/5: Selecting all lab items...');
            const checkboxes = await waitForCondition(() => {
                const list = getLaboratoryCheckboxes();
                return list.length > 0 ? list : null;
            }, 6000);

            let selectedCount = 0;
            for (const cb of checkboxes) {
                if (!cb.checked) {
                    cb.click();
                    if (!cb.checked && cb.parentElement) {
                        cb.parentElement.click();
                    }
                }
                if (cb.checked) selectedCount++;
                await sleep(60);
            }

            if (selectedCount === 0) {
                throw new Error('No laboratory checkboxes could be selected.');
            }

            // Step 4: Click Collect Selected button
            showToast(`Step 4/5: Collecting ${selectedCount} item(s)...`);
            const collectBtn = await waitForCondition(() => {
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
            }, 6000);

            collectBtn.click();

            // Step 5: Click Print button inside modal
            showToast('Step 5/5: Clicking Print...');
            const printBtn = await waitForCondition(() => {
                const modalBtns = Array.from(
                    document.querySelectorAll('div.modal-footer button.btn.btn-primary.ladda-button')
                );
                const byText = modalBtns.find(
                    (b) => /\bPrint\b/i.test(b.textContent || '') && !b.disabled && isVisible(b)
                );
                if (byText) return byText;

                const fallback = document.querySelector(
                    'div.modal-footer:nth-of-type(3) > button.btn.btn-primary.ladda-button:nth-of-type(1)'
                );
                return fallback && !fallback.disabled && isVisible(fallback) ? fallback : null;
            }, 8000);

            await sleep(200);
            printBtn.click();
            showToast('Lab barcodes sent to print.', 'success', 3500);
        } catch (err) {
            console.error('[Lab Barcode Auto Print]', err);
            showToast(`Auto Print stopped: ${err.message}`, 'error', 4500);
        } finally {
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
        customBtn.title = 'Automatically open Task List, select all Lab items, collect, and print barcodes';
        customBtn.textContent = 'Print Lab Barcodes';

        // Match width/layout of the Task List button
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