// Clicking the toolbar icon opens the todo page in a new tab.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
});

// Right-click menu on the toolbar icon.
// Chrome doesn't let an extension switch itself off without the broad
// "management" permission, so this opens summit's own page in
// chrome://extensions, where the on/off toggle is one click away.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'disable-summit',
    title: 'Disable summit (use another new tab)…',
    contexts: ['action'],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'disable-summit') {
    chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
  }
});

// Pomodoro: the new-tab page sets an alarm named "summit-pomodoro:<mode>"
// for the moment the running session ends, so the notice arrives even
// when no summit tab is open.
const POMO_DONE = {
  focus: ['Focus session done', 'Nice work. Time for a break.'],
  short: ['Break over', 'Back to focus.'],
  long: ['Long break over', 'Back to focus.'],
};
chrome.alarms.onAlarm.addListener((alarm) => {
  if (!alarm.name.startsWith('summit-pomodoro:')) return;
  const [title, message] = POMO_DONE[alarm.name.split(':')[1]] || POMO_DONE.focus;
  chrome.notifications.create('summit-pomodoro', {
    type: 'basic', iconUrl: 'icons/icon128.png', title, message, priority: 2,
  });
});
chrome.notifications.onClicked.addListener((id) => {
  if (id !== 'summit-pomodoro') return;
  chrome.notifications.clear(id);
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
});
