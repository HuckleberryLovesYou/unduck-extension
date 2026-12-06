// Inject Unduck marker for detection on Unduck host only (runs at document_start)
(function() {
    try {
        if (location.hostname !== 'search.timmatheis.com') return;
        document.documentElement.dataset.unduckExtension = '1';
    } catch (e) {
        // Ignore error
    }
})();

// Helper to extract query param
function getUnduckQuery() {
    const params = new URLSearchParams(window.location.search);
    return params.get('unduck');
}

function injectGemini(input, query, autoSubmit) {
    input.focus();
    // Set content simulating rich text paragraph
    const p = document.createElement('p');
    p.textContent = query;
    input.innerHTML = '';
    input.appendChild(p);
    input.dispatchEvent(new Event('input', { bubbles: true }));

    // Only submit if enabled
    if (autoSubmit) {
        const attemptSubmit = () => {
            const sendButton = document.querySelector('button[aria-label="Send message"]');
            if (sendButton && sendButton.getAttribute('aria-disabled') !== 'true') {
                sendButton.click();
                return true;
            }
            return false;
        };

        if (!attemptSubmit()) {
            // If not ready (e.g. disabled), check rapidly for 5s
            const buttonObserver = new MutationObserver(() => {
                if (attemptSubmit()) {
                    buttonObserver.disconnect();
                    cleanupObserver();
                }
            });

            buttonObserver.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['aria-disabled']
            });

            const cleanupObserver = () => clearTimeout(fallbackTimer);
            const fallbackTimer = setTimeout(() => buttonObserver.disconnect(), 5000);
        }
    }
}

// Gemini specific handler
function handleGemini(query) {
    chrome.storage.local.get(['autoSubmit'], (result) => {
        const autoSubmit = result.autoSubmit !== false; // Default to true
        const selector = 'div.ql-editor[contenteditable="true"]';

        // Check existing DOM once before observing future changes
        const existingInput = document.querySelector(selector);
        if (existingInput) {
            injectGemini(existingInput, query, autoSubmit);
            return;
        }

        const observer = new MutationObserver((mutations, obs) => {
            const input = document.querySelector(selector);
            if (input) {
                obs.disconnect();
                clearTimeout(overallTimer);
                injectGemini(input, query, autoSubmit);
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        const overallTimer = setTimeout(() => observer.disconnect(), 10000);
    });
}

function injectDocs(input, query, autoSubmit) {
    input.focus();
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));

    if (autoSubmit) {
        // Delay for site to finish loading the search results, since pressing enter before doesn't work.
        setTimeout(() => {
            input.focus();
            const enterEvent = {
                key: 'Enter',
                code: 'Enter',
                keyCode: 13,
                which: 13,
                bubbles: true
            };
            input.dispatchEvent(new KeyboardEvent('keydown', enterEvent));
            input.dispatchEvent(new KeyboardEvent('keypress', enterEvent));
            input.dispatchEvent(new KeyboardEvent('keyup', enterEvent));
        }, 750);
    }
}

// Docs specific handler
function handleDocs(query) {
    chrome.storage.local.get(['autoSubmit'], (result) => {
        const autoSubmit = result.autoSubmit !== false; // Default to true

        // Check existing DOM once before polling for changes
        const existingInput = document.querySelector('.search-bar');
        if (existingInput) {
            injectDocs(existingInput, query, autoSubmit);
            return;
        }

        const waitForSearchBar = setInterval(() => {
            const input = document.querySelector('.search-bar');
            if (input) {
                clearInterval(waitForSearchBar);
                clearTimeout(timeoutTimer);
                injectDocs(input, query, autoSubmit);
            }
        }, 100);

        const timeoutTimer = setTimeout(() => clearInterval(waitForSearchBar), 10000);
    });
}

function injectCopilot(input, query, autoSubmit) {
    input.focus();
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));

    // Only submit if enabled
    if (autoSubmit) {
        const attemptSubmit = () => {
            const sendButton = document.querySelector('button[data-testid="submit-button"]');
            if (sendButton && !sendButton.disabled && sendButton.getAttribute('aria-disabled') !== 'true') {
                sendButton.click();
                return true;
            }
            return false;
        };

        if (!attemptSubmit()) {
            const buttonObserver = new MutationObserver(() => {
                if (attemptSubmit()) {
                    buttonObserver.disconnect();
                    cleanupObserver();
                }
            });

            buttonObserver.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['disabled', 'aria-disabled']
            });

            const cleanupObserver = () => clearTimeout(fallbackTimer);
            const fallbackTimer = setTimeout(() => buttonObserver.disconnect(), 5000);
        }
    }
}

// Copilot specific handler
function handleCopilot(query) {
    chrome.storage.local.get(['autoSubmit'], (result) => {
        const autoSubmit = result.autoSubmit !== false; // Default to true

        // Check existing DOM once before observing future changes
        const existingInput = document.getElementById('userInput');
        if (existingInput) {
            injectCopilot(existingInput, query, autoSubmit);
            return;
        }

        const observer = new MutationObserver((mutations, obs) => {
            const input = document.getElementById('userInput');
            if (input) {
                obs.disconnect();
                clearTimeout(overallTimer);
                injectCopilot(input, query, autoSubmit);
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        const overallTimer = setTimeout(() => observer.disconnect(), 10000);
    });
}

// Main logic
const main = () => {
    const query = getUnduckQuery();
    if (query) {
        if (location.hostname.includes('gemini.google.com')) {
            handleGemini(query);
        } else if (location.hostname.includes('docs.timmatheis.com')) {
            handleDocs(query);
        } else if (location.hostname.includes('copilot.microsoft.com')) {
            handleCopilot(query);
        }
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main);
} else {
    main();
}
