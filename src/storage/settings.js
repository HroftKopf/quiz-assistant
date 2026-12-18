import {presets} from '../providers/index.js';
export const defaults={key:'',provider:'deepseek',...presets.deepseek,bank:[]};
export const loadSettings=async()=>({...defaults,...await chrome.storage.local.get(Object.keys(defaults))});
export const saveSettings=config=>chrome.storage.local.set(config);
export const clearKey=()=>chrome.storage.local.remove('key');
