// Background service worker for Speed Reader
// Handles keyboard shortcut commands

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab) return;

  switch (command) {
    case 'toggle-bionic':
      chrome.tabs.sendMessage(tab.id, { action: 'toggleBionic' });
      break;
    case 'toggle-rsvp':
      chrome.tabs.sendMessage(tab.id, { action: 'toggleRSVP' });
      break;
  }
});
