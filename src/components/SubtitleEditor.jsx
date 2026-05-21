import React, { useState } from 'react';
import { timeToMs } from '../utils/subtitleParser';

export default function SubtitleEditor({ subtitles, setSubtitles }) {
  const [editingId, setEditingId] = useState(null);

  const handleTextChange = (id, newText) => {
    setSubtitles(subtitles.map(sub => sub.id === id ? { ...sub, text: newText } : sub));
  };

  if (!subtitles || subtitles.length === 0) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.2)' }}>
        No subtitles yet.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', flex: 1, paddingRight: '8px' }}>
      {subtitles.map(sub => (
        <div key={sub.id} style={{
          background: 'rgba(0,0,0,0.3)',
          padding: '10px',
          borderRadius: '8px',
          border: '1px solid var(--border)'
        }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', gap: '8px' }}>
            <input 
              type="text" 
              value={sub.start} 
              onChange={(e) => {
                const newSub = { 
                  ...sub, 
                  start: e.target.value,
                  startTimeMs: timeToMs(e.target.value)
                };
                setSubtitles(subtitles.map(s => s.id === sub.id ? newSub : s));
              }}
              style={{ width: '100px', background: 'rgba(0,0,0,0.4)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: '4px', padding: '2px 4px', textAlign: 'center' }}
            />
            <span>➔</span>
            <input 
              type="text" 
              value={sub.end} 
              onChange={(e) => {
                const newSub = { 
                  ...sub, 
                  end: e.target.value,
                  endTimeMs: timeToMs(e.target.value)
                };
                setSubtitles(subtitles.map(s => s.id === sub.id ? newSub : s));
              }}
              style={{ width: '100px', background: 'rgba(0,0,0,0.4)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: '4px', padding: '2px 4px', textAlign: 'center' }}
            />
          </div>
          {editingId === sub.id ? (
            <textarea
              autoFocus
              value={sub.text}
              onChange={(e) => handleTextChange(sub.id, e.target.value)}
              onBlur={() => setEditingId(null)}
              style={{ width: '100%', minHeight: '40px', background: 'rgba(255,255,255,0.1)', color: 'white', border: '1px solid var(--accent)', borderRadius: '4px', padding: '4px', fontSize: '0.9rem' }}
            />
          ) : (
            <div
              onDoubleClick={() => setEditingId(sub.id)}
              style={{ fontSize: '0.9rem', cursor: 'pointer', whiteSpace: 'pre-wrap' }}
              title="Double click to edit"
            >
              {sub.text}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
