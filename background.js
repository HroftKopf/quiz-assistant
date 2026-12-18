// Use an explicit action handler so clicking Q grants activeTab and opens the panel.
const configure = () => chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:false}).catch(console.error);
chrome.runtime.onInstalled.addListener(configure);
chrome.runtime.onStartup.addListener(configure);
chrome.action.onClicked.addListener(tab => {
  if (!Number.isInteger(tab.id)) return;
  chrome.sidePanel.open({windowId:tab.windowId}).then(() => {
    chrome.runtime.sendMessage({type:'quiz:activate',tabId:tab.id,windowId:tab.windowId}).catch(()=>{});
  }).catch(console.error);
});
