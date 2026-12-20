// Rooting Board on RedZone: the background part.
// A click on the toolbar icon (or Alt+Shift+R) on the YouTube TV tab shows or hides the overlay there. That click is
// also what lets the extension take screenshots of the tab (Chrome's activeTab), which is how the overlay tells
// which game RedZone is on. Nothing is captured until you click, and only that tab.
const isTV = (u) => /^https:\/\/tv\.youtube\.com\//.test(u || '');

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || tab.id == null) return;
  if (!isTV(tab.url)) {
    chrome.action.setBadgeText({ tabId: tab.id, text: '?' });
    chrome.action.setTitle({ tabId: tab.id, title: 'Open NFL RedZone in YouTube TV, then click here on that tab' });
    return;
  }
  let res = null;
  try { res = await chrome.tabs.sendMessage(tab.id, { type: 'rzw-toggle' }); } catch (e) { res = null; }
  if (!res) {
    // the tab was open before the extension was added: put the overlay script in now
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
      res = await chrome.tabs.sendMessage(tab.id, { type: 'rzw-toggle' });
    } catch (e) { res = null; }
  }
  chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#D81E2A' });
  chrome.action.setBadgeText({ tabId: tab.id, text: res && res.on ? 'ON' : '' });
});

// a screenshot of the tab, for the overlay to read (only while that tab is the one showing in its window)
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m || m.type !== 'rzw-cap' || !sender.tab) return undefined;
  if (!sender.tab.active) { reply({ err: 'The YouTube TV tab isn\u2019t the one showing.' }); return undefined; }
  chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 82 }).then(
    (url) => reply({ url }),
    (e) => reply({ err: /activeTab|all_urls|permission/i.test(String(e && e.message)) ? 'Click the extension\u2019s icon on this tab to let it read the screen.' : String((e && e.message) || e) }));
  return true;
});
