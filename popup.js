// Popup script for Speed Reader extension

document.addEventListener('DOMContentLoaded', async () => {
  const bionicCard = document.getElementById('bionic-card');
  const rsvpCard = document.getElementById('rsvp-card');
  const bionicStatus = document.getElementById('bionic-status');
  const bionicStatusText = document.getElementById('bionic-status-text');
  const rsvpStatus = document.getElementById('rsvp-status');
  const rsvpStatusText = document.getElementById('rsvp-status-text');

  // Get current tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  // Check current status
  async function updateStatus() {
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStatus' });
      
      if (response.bionicEnabled) {
        bionicStatus.classList.add('active');
        bionicStatusText.textContent = 'Active - click to disable';
        bionicCard.classList.add('active');
      } else {
        bionicStatus.classList.remove('active');
        bionicStatusText.textContent = 'Click to enable';
        bionicCard.classList.remove('active');
      }

      if (response.rsvpEnabled) {
        rsvpStatus.classList.add('active');
        rsvpStatusText.textContent = 'Open - click to close';
        rsvpCard.classList.add('active');
      } else {
        rsvpStatus.classList.remove('active');
        rsvpStatusText.textContent = 'Click to start';
        rsvpCard.classList.remove('active');
      }
    } catch (e) {
      // Content script not loaded yet
      bionicStatusText.textContent = 'Refresh page to enable';
      rsvpStatusText.textContent = 'Refresh page to enable';
    }
  }

  // Initial status check
  updateStatus();

  // Toggle Bionic Reading
  bionicCard.addEventListener('click', async () => {
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'toggleBionic' });
      updateStatus();
    } catch (e) {
      alert('Please refresh the page first');
    }
  });

  // Toggle RSVP
  rsvpCard.addEventListener('click', async () => {
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'toggleRSVP' });
      window.close(); // Close popup when opening RSVP
    } catch (e) {
      alert('Please refresh the page first');
    }
  });
});
