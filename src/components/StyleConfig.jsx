import React from 'react';
import { Upload } from 'lucide-react';

export default function StyleConfig({ config, setConfig, customFonts = [], onImportFont }) {
  const handleChange = (key, value) => {
    setConfig({ ...config, [key]: value });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div>
        <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Font Family</label>
        <select
          value={config.fontFamily}
          onChange={(e) => handleChange('fontFamily', e.target.value)}
          style={{ width: '100%', padding: '8px', borderRadius: '6px', background: 'rgba(0,0,0,0.2)', color: 'white', border: '1px solid var(--border)' }}
        >
          <option value="System Default">System Default</option>
          <option value="Noto Sans Sinhala">Noto Sans Sinhala</option>
          <option value="Sinhala Sangam MN">Sinhala Sangam MN</option>
          <option value="Sinhala MN">Sinhala MN</option>
          <option value="Arial">Arial</option>
          <option value="Times New Roman">Times New Roman</option>
          {customFonts.length > 0 && (
            <optgroup label="Imported Fonts">
              {customFonts.map((font) => (
                <option key={font.path} value={font.family}>{font.family}</option>
              ))}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          className="btn"
          onClick={onImportFont}
          style={{ width: '100%', marginTop: '8px', padding: '8px 12px', background: 'rgba(255,255,255,0.08)', border: '1px solid var(--border)' }}
        >
          <Upload size={16} />
          Import Sinhala Font
        </button>
      </div>
      
      <div>
        <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Font Size (px): {config.fontSize}</label>
        <input
          type="range"
          min="12"
          max="72"
          value={config.fontSize}
          onChange={(e) => handleChange('fontSize', e.target.value)}
          style={{ width: '100%' }}
        />
      </div>

      <div>
        <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Vertical Position ({config.verticalOffset}% from Top)</label>
        <input
          type="range"
          min="0"
          max="100"
          value={config.verticalOffset}
          onChange={(e) => handleChange('verticalOffset', e.target.value)}
          style={{ width: '100%' }}
        />
      </div>
      
      <div style={{ display: 'flex', gap: '12px' }}>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Text Color</label>
          <input
            type="color"
            value={config.textColor}
            onChange={(e) => handleChange('textColor', e.target.value)}
            style={{ width: '100%', height: '32px', border: 'none', borderRadius: '4px' }}
          />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Outline Color</label>
          <input
            type="color"
            value={config.outlineColor}
            onChange={(e) => handleChange('outlineColor', e.target.value)}
            style={{ width: '100%', height: '32px', border: 'none', borderRadius: '4px' }}
          />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: '4px' }}>Background</label>
          <input
            type="color"
            value={config.bgColor}
            onChange={(e) => handleChange('bgColor', e.target.value)}
            style={{ width: '100%', height: '32px', border: 'none', borderRadius: '4px' }}
          />
        </div>
      </div>
    </div>
  );
}
