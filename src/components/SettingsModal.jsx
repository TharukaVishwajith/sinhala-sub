import React, { useState, useEffect } from 'react';

export default function SettingsModal({ onClose }) {
  const [apiKey, setApiKey] = useState('');
  const [modelName, setModelName] = useState('gemini-2.5-flash');

  useEffect(() => {
    // Load settings from main process
    window.api.getSettings().then(settings => {
      if (settings.apiKey) setApiKey(settings.apiKey);
      if (settings.modelName) setModelName(settings.modelName);
    });
  }, []);

  const handleSave = async () => {
    await window.api.saveSettings({ apiKey, modelName });
    onClose();
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
    }}>
      <div style={{
        background: 'var(--bg-dark)', padding: '24px', borderRadius: '12px',
        width: '400px', border: '1px solid var(--border)', boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
      }}>
        <h2 style={{ marginBottom: '20px', fontSize: '1.2rem' }}>Settings</h2>
        
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.9rem' }}>Gemini API Key</label>
          <input
            type="password"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            style={{ width: '100%', padding: '10px', borderRadius: '6px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border)' }}
            placeholder="AIza..."
          />
        </div>

        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.9rem' }}>Model</label>
          <select
            value={modelName}
            onChange={e => setModelName(e.target.value)}
            style={{ width: '100%', padding: '10px', borderRadius: '6px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border)' }}
          >
            <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
            <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
            <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
            <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite</option>
          </select>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button onClick={onClose} style={{ padding: '8px 16px', background: 'transparent', color: 'white', border: '1px solid var(--border)', borderRadius: '6px', cursor: 'pointer' }}>Cancel</button>
          <button onClick={handleSave} className="btn">Save Settings</button>
        </div>
      </div>
    </div>
  );
}
