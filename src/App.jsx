import React, { useState, useEffect } from 'react'
import { Upload, Settings, Video, FileAudio, Subtitles, Download, Loader2 } from 'lucide-react'
import VideoPlayer from './components/VideoPlayer'
import SubtitleEditor from './components/SubtitleEditor'
import StyleConfig from './components/StyleConfig'
import SettingsModal from './components/SettingsModal'
import { parseSRT, splitLongSubtitles } from './utils/subtitleParser'

function App() {
  const [videoFile, setVideoFile] = useState(null)
  const [subtitles, setSubtitles] = useState([])
  const [showSettings, setShowSettings] = useState(false)
  const [loading, setLoading] = useState(false)
  const [progressMsg, setProgressMsg] = useState('')
  const [videoDurationMs, setVideoDurationMs] = useState(0)
  const [videoGeometry, setVideoGeometry] = useState(null)
  const [coverageWarning, setCoverageWarning] = useState('')
  const [customFonts, setCustomFonts] = useState([])
  const [styleConfig, setStyleConfig] = useState({
    fontFamily: 'Noto Sans Sinhala',
    fontSize: 24,
    textColor: '#ffffff',
    bgColor: '#00000000',
    outlineColor: '#000000',
    verticalOffset: 85
  })

  useEffect(() => {
    if (window.api) {
      window.api.onProgress((data) => {
        if (data.status !== 'idle') setLoading(true);
        setProgressMsg(data.message);
      })
      window.api.getCustomFonts?.().then(setCustomFonts).catch(console.error)
    }
    return () => {
      if (window.api) window.api.removeProgressListeners()
    }
  }, [])

  useEffect(() => {
    const styleId = 'custom-subtitle-fonts'
    let styleElement = document.getElementById(styleId)
    if (!styleElement) {
      styleElement = document.createElement('style')
      styleElement.id = styleId
      document.head.appendChild(styleElement)
    }

    styleElement.textContent = customFonts.map((font) => {
      const family = String(font.family).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
      const source = font.url || encodeURI(`file://${font.path}`)
      return `@font-face { font-family: '${family}'; src: url("${source}"); font-weight: 400; font-style: normal; font-display: swap; }`
    }).join('\n')
  }, [customFonts])

  const handleImportFont = async () => {
    if (!window.api?.importFont) return;

    try {
      const importedFont = await window.api.importFont()
      if (!importedFont) return;

      const nextFonts = await window.api.getCustomFonts()
      setCustomFonts(nextFonts)
      setStyleConfig((current) => ({ ...current, fontFamily: importedFont.family }))
    } catch (err) {
      alert("Font import failed: " + err.message)
    }
  }

  const handleSelectVideo = async () => {
    if (!window.api) return;
    const path = await window.api.selectVideo()
    if (path) {
      setVideoFile(path)
      setSubtitles([])
      setVideoDurationMs(0)
      setVideoGeometry(null)
      setCoverageWarning('')
    }
  }

  const handleGenerate = async () => {
    if (!window.api || !videoFile) return;
    setLoading(true)
    setProgressMsg('Starting generation...')
    try {
      const settings = await window.api.getSettings()
      if (!settings.apiKey) {
        alert("Please set your Gemini API Key in Settings first.")
        setShowSettings(true)
        setLoading(false)
        return;
      }
      const srtData = await window.api.extractAudioAndGenerate(videoFile, settings.apiKey, settings.modelName, videoDurationMs)
      const generatedSubtitles = splitLongSubtitles(parseSRT(srtData), 4)
      setSubtitles(generatedSubtitles)

      const lastSubtitle = generatedSubtitles[generatedSubtitles.length - 1]
      if (videoDurationMs && lastSubtitle && lastSubtitle.endTimeMs < videoDurationMs * 0.8) {
        setCoverageWarning(`Generated subtitles stop at ${Math.round(lastSubtitle.endTimeMs / 1000)}s, but the video is about ${Math.round(videoDurationMs / 1000)}s. Regenerate once; if it repeats, Gemini is truncating the transcript.`)
      } else {
        setCoverageWarning('')
      }
    } catch (err) {
      alert("Error generating subtitles: " + err.message)
    } finally {
      setLoading(false)
      setProgressMsg('')
    }
  }

  const handleExport = async () => {
    if (!window.api || !videoFile || subtitles.length === 0) return;
    try {
      // Don't show loading overlay yet because the save dialog will open first.
      // The main process will send a 'progress-update' event when the dialog is accepted and export starts,
      // which will set the loading state and progress message automatically.
      const result = await window.api.exportVideo(videoFile, subtitles, {
        ...styleConfig,
        videoGeometry
      })
      if (result) {
        alert("Video exported successfully to:\n" + result)
      }
    } catch (err) {
      alert("Export failed: " + err.message)
    } finally {
      // Reset loading state just in case it got stuck
      setLoading(false)
      setProgressMsg('')
    }
  }

  return (
    <div className="app-container">
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      
      {loading && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 999, display: 'flex',
          flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
        }}>
          <Loader2 className="animate-spin" size={48} color="var(--accent)" style={{ animation: 'spin 2s linear infinite' }} />
          <h2 style={{ marginTop: '20px' }}>{progressMsg}</h2>
          <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      <div className="left-panel">
        <div className="header">
          <h1>Sinhala Subtitle Studio</h1>
          <button className="btn" onClick={() => setShowSettings(true)} style={{ background: 'var(--bg-panel)', border: '1px solid var(--border)' }}>
            <Settings size={18} /> Settings
          </button>
        </div>

        <VideoPlayer
          videoFile={videoFile}
          subtitles={subtitles}
          styleConfig={styleConfig}
          onDurationChange={setVideoDurationMs}
          onGeometryChange={setVideoGeometry}
        />

        <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
          <button className="btn" onClick={handleSelectVideo}>
            <Upload size={18} /> Open Video
          </button>
          <button className="btn" disabled={!videoFile || loading} onClick={handleGenerate}>
            <FileAudio size={18} /> Generate Subtitles
          </button>
          <button className="btn" disabled={!videoFile || subtitles.length === 0 || loading} onClick={handleExport} style={{ marginLeft: 'auto' }}>
            <Download size={18} /> Export Video
          </button>
        </div>
      </div>

      <div className="right-panel">
        <h2 style={{ marginBottom: '20px', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Subtitles size={20} /> Subtitle Editor
        </h2>

        <div className="glass-panel">
          <h3 style={{ fontSize: '1rem', marginBottom: '12px', color: 'var(--text-muted)' }}>Style Settings</h3>
          <StyleConfig
            config={styleConfig}
            setConfig={setStyleConfig}
            customFonts={customFonts}
            onImportFont={handleImportFont}
          />
        </div>

        <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '12px', color: 'var(--text-muted)' }}>Segments</h3>
          {coverageWarning && (
            <div style={{
              border: '1px solid rgba(245, 158, 11, 0.45)',
              background: 'rgba(245, 158, 11, 0.12)',
              color: '#fbbf24',
              borderRadius: '6px',
              padding: '8px',
              fontSize: '0.82rem',
              marginBottom: '10px',
              lineHeight: 1.4
            }}>
              {coverageWarning}
            </div>
          )}
          <SubtitleEditor subtitles={subtitles} setSubtitles={setSubtitles} />
        </div>
      </div>
    </div>
  )
}

export default App
