// Speed Reader Content Script
// Handles Bionic Reading transformation and RSVP mode

(function() {
  'use strict';

  let bionicEnabled = false;
  let rsvpOverlay = null;
  let rsvpWords = [];
  let rsvpIndex = 0;
  let rsvpInterval = null;
  let rsvpWPM = 300;
  let rsvpPaused = true;

  // Store original HTML for restoration
  const originalContent = new Map();

  // ============================================
  // HELPER FUNCTIONS
  // ============================================

  function isGoogleDocs() {
    return window.location.hostname === 'docs.google.com';
  }

  function isNotion() {
    return window.location.hostname.includes('notion.so') || 
           window.location.hostname.includes('notion.site');
  }

  function getContentRoot() {
    // Returns the element that contains the actual document content
    // For regular websites, try common content selectors
    const root = document.querySelector('article') || 
           document.querySelector('[role="main"]') || 
           document.querySelector('main') ||
           document.querySelector('.content') ||
           document.querySelector('#content') ||
           document.body;
    console.log('Speed Reader: Content root:', root?.tagName || root?.className);
    return root;
  }

  // ============================================
  // BIONIC READING MODE
  // ============================================

  function bionicifyWord(word) {
    if (word.length <= 1) return word;
    
    // Bold approximately 40% of the word, minimum 1 character
    const boldLength = Math.max(1, Math.ceil(word.length * 0.4));
    const boldPart = word.substring(0, boldLength);
    const normalPart = word.substring(boldLength);
    
    return `<span class="sr-bionic-bold">${boldPart}</span>${normalPart}`;
  }

  function bionicifyText(text) {
    // Split by word boundaries while preserving spaces and punctuation
    return text.replace(/\b([a-zA-Z]+)\b/g, (match) => bionicifyWord(match));
  }

  function processTextNode(node) {
    const text = node.textContent;
    if (!text.trim()) return;

    // Skip if already processed
    if (node.parentElement && node.parentElement.classList.contains('sr-bionic-processed')) return;

    const span = document.createElement('span');
    span.className = 'sr-bionic-processed';
    span.innerHTML = bionicifyText(text);
    
    // Store original for restoration
    originalContent.set(span, text);
    
    node.parentNode.replaceChild(span, node);
  }

  function walkTextNodes(element) {
    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          // Skip script, style, and already processed elements
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          
          const tagName = parent.tagName.toLowerCase();
          if (['script', 'style', 'noscript', 'textarea', 'input', 'code', 'pre'].includes(tagName)) {
            return NodeFilter.FILTER_REJECT;
          }
          
          if (parent.classList.contains('sr-bionic-processed') || 
              parent.classList.contains('sr-bionic-bold') ||
              parent.closest('.sr-rsvp-overlay')) {
            return NodeFilter.FILTER_REJECT;
          }
          
          if (node.textContent.trim()) {
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_REJECT;
        }
      }
    );

    const textNodes = [];
    while (walker.nextNode()) {
      textNodes.push(walker.currentNode);
    }
    
    return textNodes;
  }

  function enableBionic() {
    console.log('Speed Reader: Enabling Bionic mode');
    
    // Site-specific handling - show messages for unsupported sites
    if (isGoogleDocs()) {
      enableBionicGoogleDocs();
      return;
    }
    
    if (isNotion()) {
      enableBionicNotion();
      return;
    }
    
    // Generic approach for regular websites
    const contentRoot = getContentRoot();
    if (!contentRoot) {
      alert('Speed Reader: Could not find content area.');
      return;
    }
    
    const textNodes = walkTextNodes(contentRoot);
    console.log('Speed Reader: Found', textNodes.length, 'text nodes');
    
    if (textNodes.length === 0) {
      alert('Speed Reader: No text found to transform.');
      return;
    }
    
    textNodes.forEach(processTextNode);
    bionicEnabled = true;
    document.body.classList.add('sr-bionic-active');
    console.log('Speed Reader: Bionic mode enabled');
  }

  function enableBionicGoogleDocs() {
    console.log('Speed Reader: Google Docs detected');
    
    // Google Docs uses canvas-based rendering since 2021
    // DOM-based text manipulation doesn't work
    alert('Speed Reader: Bionic mode is not supported in Google Docs.\n\nGoogle Docs uses canvas-based rendering, which means the text isn\'t accessible as HTML.\n\nAlternatives:\n• Use RSVP mode (select text first with Cmd/Ctrl+A)\n• Copy text to another app\n• Try on regular websites or Notion');
    return;
  }

  function enableBionicNotion() {
    console.log('Speed Reader: Notion detected');
    
    // Notion actively reverts DOM modifications made by extensions
    alert('Speed Reader: Bionic mode is not supported in Notion.\n\nNotion automatically reverts DOM changes made by extensions.\n\nAlternative:\n• Use RSVP mode instead (Alt+R) – it works great in Notion!');
    return;
  }

  function disableBionic() {
    // Restore original content
    document.querySelectorAll('.sr-bionic-processed').forEach(el => {
      const original = originalContent.get(el);
      if (original && el.parentNode) {
        const textNode = document.createTextNode(original);
        el.parentNode.replaceChild(textNode, el);
      }
    });
    
    originalContent.clear();
    bionicEnabled = false;
    document.body.classList.remove('sr-bionic-active');
    console.log('Speed Reader: Bionic mode disabled');
  }

  function toggleBionic() {
    if (bionicEnabled) {
      disableBionic();
    } else {
      enableBionic();
    }
    return bionicEnabled;
  }

  // ============================================
  // RSVP MODE
  // ============================================

  function extractPageText() {
    // Get selected text first, if any (works on most sites)
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) {
      console.log('Speed Reader: Using selected text');
      return selection.toString();
    }

    // Google Docs - needs special handling
    if (isGoogleDocs()) {
      console.log('Speed Reader: Extracting from Google Docs');
      
      // Method 1: Get text from all spans in line views
      const allSpans = document.querySelectorAll('.kix-lineview span');
      if (allSpans.length > 0) {
        let text = '';
        allSpans.forEach(span => {
          const spanText = span.textContent;
          if (spanText && spanText.trim()) {
            text += spanText;
          }
        });
        if (text.trim()) {
          console.log('Speed Reader: Got text from spans, length:', text.length);
          return text.trim();
        }
      }
      
      // Method 2: Try line views directly
      const lineViews = document.querySelectorAll('.kix-lineview');
      if (lineViews.length > 0) {
        let text = '';
        lineViews.forEach(line => {
          const lineText = line.innerText;
          if (lineText && lineText.trim()) {
            text += lineText + ' ';
          }
        });
        if (text.trim()) {
          console.log('Speed Reader: Got text from lineViews, length:', text.length);
          return text.trim();
        }
      }

      // Method 3: try paragraph renderers
      const paragraphs = document.querySelectorAll('.kix-paragraphrenderer');
      if (paragraphs.length > 0) {
        let text = '';
        paragraphs.forEach(para => {
          const content = para.innerText.trim();
          if (content) text += content + ' ';
        });
        if (text.trim()) {
          console.log('Speed Reader: Got text from paragraphs, length:', text.length);
          return text.trim();
        }
      }
      
      // Method 4: Try the canvas text layer
      const textLayer = document.querySelector('.kix-appview-editor');
      if (textLayer) {
        const text = textLayer.innerText;
        if (text && text.trim()) {
          console.log('Speed Reader: Got text from editor, length:', text.length);
          return text.trim();
        }
      }

      // Method 5: Last resort - get from pages
      const pages = document.querySelectorAll('.kix-page-paginated, .kix-page');
      if (pages.length > 0) {
        let text = '';
        pages.forEach(page => {
          text += page.innerText + ' ';
        });
        if (text.trim()) {
          console.log('Speed Reader: Got text from pages, length:', text.length);
          return text.trim();
        }
      }
      
      console.log('Speed Reader: Could not extract text from Google Docs');
      return '';
    }

    // Notion - content is in specific blocks
    if (isNotion()) {
      // Try to get content from the main page area only, not sidebar
      const mainFrame = document.querySelector('.notion-frame');
      if (mainFrame) {
        // Get blocks only within the main frame (excludes sidebar)
        const blocks = mainFrame.querySelectorAll('[data-block-id]');
        if (blocks.length > 0) {
          let text = '';
          blocks.forEach(block => {
            const blockText = block.innerText;
            if (blockText && blockText.trim()) {
              text += blockText + ' ';
            }
          });
          if (text.trim()) return text.trim();
        }
        // Fallback to frame's inner text
        return mainFrame.innerText;
      }

      // Alternative: look for the scroller which contains the page
      const scroller = document.querySelector('.notion-scroller.vertical');
      if (scroller) {
        return scroller.innerText;
      }

      // Last resort for Notion
      const notionPage = document.querySelector('.notion-page-content');
      if (notionPage) {
        return notionPage.innerText;
      }
    }

    // Generic fallback - try to find main content area
    const contentRoot = getContentRoot();
    return contentRoot.innerText;
  }

  function createRSVPOverlay() {
    const overlay = document.createElement('div');
    overlay.className = 'sr-rsvp-overlay';
    overlay.innerHTML = `
      <div class="sr-rsvp-container">
        <div class="sr-rsvp-close" title="Close (Esc)">&times;</div>
        <div class="sr-rsvp-progress">
          <div class="sr-rsvp-progress-bar"></div>
        </div>
        <div class="sr-rsvp-word-container">
          <div class="sr-rsvp-word"></div>
          <div class="sr-rsvp-focus-line"></div>
        </div>
        <div class="sr-rsvp-controls">
          <button class="sr-rsvp-btn sr-rsvp-restart" title="Restart">⏮</button>
          <button class="sr-rsvp-btn sr-rsvp-back" title="Back 5 words">⏪</button>
          <button class="sr-rsvp-btn sr-rsvp-play-pause" title="Play/Pause (Space)">▶</button>
          <button class="sr-rsvp-btn sr-rsvp-forward" title="Forward 5 words">⏩</button>
        </div>
        <div class="sr-rsvp-speed">
          <label>Speed: <span class="sr-rsvp-wpm-display">${rsvpWPM}</span> WPM</label>
          <input type="range" class="sr-rsvp-wpm-slider" min="100" max="800" value="${rsvpWPM}" step="25">
        </div>
        <div class="sr-rsvp-counter"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    return overlay;
  }

  function formatWordWithFocus(word) {
    if (!word || word.length === 0) return '';
    
    // Find optimal recognition point (ORP)
    // Usually slightly left of center
    let focusIndex;
    const len = word.length;
    
    if (len === 1) focusIndex = 0;
    else if (len <= 3) focusIndex = 0;
    else if (len <= 5) focusIndex = 1;
    else if (len <= 9) focusIndex = 2;
    else if (len <= 13) focusIndex = 3;
    else focusIndex = 4;

    const before = word.substring(0, focusIndex);
    const focus = word.charAt(focusIndex);
    const after = word.substring(focusIndex + 1);

    return `<span class="sr-rsvp-before">${before}</span><span class="sr-rsvp-focus">${focus}</span><span class="sr-rsvp-after">${after}</span>`;
  }

  function updateRSVPDisplay() {
    if (!rsvpOverlay) return;

    const wordEl = rsvpOverlay.querySelector('.sr-rsvp-word');
    const counterEl = rsvpOverlay.querySelector('.sr-rsvp-counter');
    const progressBar = rsvpOverlay.querySelector('.sr-rsvp-progress-bar');

    if (rsvpIndex < rsvpWords.length) {
      wordEl.innerHTML = formatWordWithFocus(rsvpWords[rsvpIndex]);
      counterEl.textContent = `${rsvpIndex + 1} / ${rsvpWords.length}`;
      progressBar.style.width = `${((rsvpIndex + 1) / rsvpWords.length) * 100}%`;
    } else {
      wordEl.innerHTML = '<span class="sr-rsvp-done">Done!</span>';
      pauseRSVP();
    }
  }

  function playRSVP() {
    if (rsvpIndex >= rsvpWords.length) {
      rsvpIndex = 0;
    }
    
    rsvpPaused = false;
    const playBtn = rsvpOverlay.querySelector('.sr-rsvp-play-pause');
    playBtn.textContent = '⏸';
    
    const msPerWord = 60000 / rsvpWPM;
    
    rsvpInterval = setInterval(() => {
      rsvpIndex++;
      if (rsvpIndex >= rsvpWords.length) {
        pauseRSVP();
      }
      updateRSVPDisplay();
    }, msPerWord);
  }

  function pauseRSVP() {
    rsvpPaused = true;
    if (rsvpInterval) {
      clearInterval(rsvpInterval);
      rsvpInterval = null;
    }
    if (rsvpOverlay) {
      const playBtn = rsvpOverlay.querySelector('.sr-rsvp-play-pause');
      playBtn.textContent = '▶';
    }
  }

  function togglePlayPause() {
    if (rsvpPaused) {
      playRSVP();
    } else {
      pauseRSVP();
    }
  }

  function openRSVP() {
    // Extract text
    const text = extractPageText();
    
    console.log('Speed Reader: Extracted text length:', text ? text.length : 0);
    console.log('Speed Reader: First 200 chars:', text ? text.substring(0, 200) : 'none');
    
    rsvpWords = text.split(/\s+/).filter(w => w.trim().length > 0);
    
    if (rsvpWords.length === 0) {
      // More helpful error message
      if (isGoogleDocs()) {
        alert('Google Docs uses canvas rendering, so text extraction is limited.\n\nTry selecting all text first (Cmd/Ctrl+A), then use RSVP mode.');
      } else {
        alert('No text found on page. Try selecting text first.');
      }
      return;
    }

    console.log('Speed Reader: Found', rsvpWords.length, 'words');
    
    rsvpIndex = 0;
    rsvpPaused = true;

    // Create overlay
    rsvpOverlay = createRSVPOverlay();

    // Set up event listeners
    const closeBtn = rsvpOverlay.querySelector('.sr-rsvp-close');
    closeBtn.addEventListener('click', closeRSVP);

    const playPauseBtn = rsvpOverlay.querySelector('.sr-rsvp-play-pause');
    playPauseBtn.addEventListener('click', togglePlayPause);

    const restartBtn = rsvpOverlay.querySelector('.sr-rsvp-restart');
    restartBtn.addEventListener('click', () => {
      rsvpIndex = 0;
      updateRSVPDisplay();
    });

    const backBtn = rsvpOverlay.querySelector('.sr-rsvp-back');
    backBtn.addEventListener('click', () => {
      rsvpIndex = Math.max(0, rsvpIndex - 5);
      updateRSVPDisplay();
    });

    const forwardBtn = rsvpOverlay.querySelector('.sr-rsvp-forward');
    forwardBtn.addEventListener('click', () => {
      rsvpIndex = Math.min(rsvpWords.length - 1, rsvpIndex + 5);
      updateRSVPDisplay();
    });

    const wpmSlider = rsvpOverlay.querySelector('.sr-rsvp-wpm-slider');
    const wpmDisplay = rsvpOverlay.querySelector('.sr-rsvp-wpm-display');
    wpmSlider.addEventListener('input', (e) => {
      rsvpWPM = parseInt(e.target.value);
      wpmDisplay.textContent = rsvpWPM;
      
      // If playing, restart with new speed
      if (!rsvpPaused) {
        pauseRSVP();
        playRSVP();
      }
    });

    // Keyboard controls
    document.addEventListener('keydown', handleRSVPKeyboard);

    updateRSVPDisplay();
  }

  function closeRSVP() {
    pauseRSVP();
    if (rsvpOverlay) {
      rsvpOverlay.remove();
      rsvpOverlay = null;
    }
    document.removeEventListener('keydown', handleRSVPKeyboard);
    rsvpWords = [];
    rsvpIndex = 0;
  }

  function handleRSVPKeyboard(e) {
    if (!rsvpOverlay) return;

    switch(e.key) {
      case ' ':
        e.preventDefault();
        togglePlayPause();
        break;
      case 'Escape':
        closeRSVP();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        rsvpIndex = Math.max(0, rsvpIndex - 1);
        updateRSVPDisplay();
        break;
      case 'ArrowRight':
        e.preventDefault();
        rsvpIndex = Math.min(rsvpWords.length - 1, rsvpIndex + 1);
        updateRSVPDisplay();
        break;
      case 'ArrowUp':
        e.preventDefault();
        rsvpWPM = Math.min(800, rsvpWPM + 25);
        updateSpeedUI();
        break;
      case 'ArrowDown':
        e.preventDefault();
        rsvpWPM = Math.max(100, rsvpWPM - 25);
        updateSpeedUI();
        break;
    }
  }

  function updateSpeedUI() {
    if (!rsvpOverlay) return;
    const wpmSlider = rsvpOverlay.querySelector('.sr-rsvp-wpm-slider');
    const wpmDisplay = rsvpOverlay.querySelector('.sr-rsvp-wpm-display');
    wpmSlider.value = rsvpWPM;
    wpmDisplay.textContent = rsvpWPM;
    
    if (!rsvpPaused) {
      pauseRSVP();
      playRSVP();
    }
  }

  function toggleRSVP() {
    if (rsvpOverlay) {
      closeRSVP();
      return false;
    } else {
      openRSVP();
      return true;
    }
  }

  // ============================================
  // MESSAGE HANDLING
  // ============================================

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    switch(request.action) {
      case 'toggleBionic':
        const bionicState = toggleBionic();
        sendResponse({ enabled: bionicState });
        break;
      case 'toggleRSVP':
        const rsvpState = toggleRSVP();
        sendResponse({ enabled: rsvpState });
        break;
      case 'getStatus':
        sendResponse({ 
          bionicEnabled: bionicEnabled,
          rsvpEnabled: !!rsvpOverlay
        });
        break;
    }
    return true;
  });

})();
