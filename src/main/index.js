const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const Store = require('electron-store')
const ffmpegStatic = require('ffmpeg-static')
const { spawn, spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const { pathToFileURL } = require('url')

// We will use dynamic import for @google/genai as it might be an ES module, or require if it's commonjs.
// @google/genai v0.1.1 supports CommonJS require.
const { GoogleGenAI } = require('@google/genai')

const store = new Store()

let mainWindow

function getExportFfmpegPath() {
  const candidates = [
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/usr/bin/ffmpeg',
    ffmpegStatic
  ]

  const available = candidates.filter((candidate) => candidate && fs.existsSync(candidate))
  const shapedRenderer = available.find((candidate) => {
    const result = spawnSync(candidate, ['-hide_banner', '-version'], { encoding: 'utf8' })
    const versionOutput = `${result.stdout || ''}\n${result.stderr || ''}`
    return result.status === 0 && versionOutput.includes('--enable-libass') && versionOutput.includes('--enable-libharfbuzz')
  })

  return shapedRenderer || ffmpegStatic
}

function getBundledFontDir() {
  const candidates = [
    path.join(__dirname, '../../public/fonts'),
    path.join(__dirname, '../../dist/fonts'),
    path.join(process.resourcesPath || '', 'fonts')
  ]

  return candidates.find((fontDir) => fs.existsSync(path.join(fontDir, 'NotoSansSinhala-Regular.ttf'))) || null
}

function getCustomFontDir() {
  const fontDir = path.join(app.getPath('userData'), 'custom-fonts')
  fs.mkdirSync(fontDir, { recursive: true })
  return fontDir
}

function getFontFamily(fontPath) {
  const buffer = fs.readFileSync(fontPath)
  const fontOffset = buffer.toString('ascii', 0, 4) === 'ttcf' ? buffer.readUInt32BE(12) : 0
  const numTables = buffer.readUInt16BE(fontOffset + 4)
  let nameTableOffset = null

  for (let i = 0; i < numTables; i += 1) {
    const tableRecordOffset = fontOffset + 12 + (i * 16)
    const tag = buffer.toString('ascii', tableRecordOffset, tableRecordOffset + 4)
    if (tag === 'name') {
      nameTableOffset = buffer.readUInt32BE(tableRecordOffset + 8)
      break
    }
  }

  if (nameTableOffset === null) return null

  const count = buffer.readUInt16BE(nameTableOffset + 2)
  const stringOffset = nameTableOffset + buffer.readUInt16BE(nameTableOffset + 4)
  const names = []

  for (let i = 0; i < count; i += 1) {
    const recordOffset = nameTableOffset + 6 + (i * 12)
    const platformId = buffer.readUInt16BE(recordOffset)
    const languageId = buffer.readUInt16BE(recordOffset + 4)
    const nameId = buffer.readUInt16BE(recordOffset + 6)
    const length = buffer.readUInt16BE(recordOffset + 8)
    const offset = buffer.readUInt16BE(recordOffset + 10)
    const raw = buffer.subarray(stringOffset + offset, stringOffset + offset + length)

    let value = ''
    if ((platformId === 0 || platformId === 3) && raw.length % 2 === 0) {
      value = Buffer.from(raw).swap16().toString('utf16le')
    } else {
      value = raw.toString('latin1')
    }

    value = value.replace(/\0/g, '').trim()
    if (value) names.push({ nameId, languageId, value })
  }

  const preferredNameIds = [16, 1, 4, 6]
  for (const nameId of preferredNameIds) {
    const englishName = names.find((name) => name.nameId === nameId && [0x0409, 0].includes(name.languageId))
    if (englishName) return englishName.value

    const anyName = names.find((name) => name.nameId === nameId)
    if (anyName) return anyName.value
  }

  return null
}

function sanitizeFontFileName(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const baseName = path.basename(filePath, ext)
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'custom-font'
  return `${baseName}-${Date.now()}${ext}`
}

function getCustomFonts() {
  return store.get('customFonts', [])
    .filter((font) => font.path && fs.existsSync(font.path))
    .map((font) => ({ ...font, url: pathToFileURL(font.path).toString() }))
}

function quoteCssString(value) {
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

function getSubtitleFontFaceCss() {
  const fontFaces = []
  const bundledFontDir = getBundledFontDir()
  const notoFontPath = bundledFontDir ? path.join(bundledFontDir, 'NotoSansSinhala-Regular.ttf') : null

  if (notoFontPath && fs.existsSync(notoFontPath)) {
    fontFaces.push(`@font-face {
      font-family: 'Noto Sans Sinhala';
      src: url("${pathToFileURL(notoFontPath).toString()}") format('truetype');
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }`)
  }

  getCustomFonts().forEach((font) => {
    fontFaces.push(`@font-face {
      font-family: ${quoteCssString(font.family)};
      src: url("${pathToFileURL(font.path).toString()}");
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }`)
  })

  return fontFaces.join('\n')
}

function srtTimeToSeconds(srtTime) {
  const [hms, ms = '000'] = String(srtTime || '0:00:00,000').split(',')
  const [h = '0', m = '0', s = '0'] = hms.split(':')
  return (Number(h) * 3600) + (Number(m) * 60) + Number(s) + (Number(ms.padEnd(3, '0').slice(0, 3)) / 1000)
}

async function renderSubtitleOverlays(subtitles, renderConfig) {
  const {
    playResX,
    playResY,
    fontFamily,
    fontSize,
    outlineSize,
    verticalOffset,
    textColor,
    bgColor,
    outlineColor,
    previewToVideoScale
  } = renderConfig
  const overlayDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sinhala-sub-overlays-'))
  const paddingY = Math.max(2, Math.round(4 * previewToVideoScale))
  const paddingX = Math.max(4, Math.round(8 * previewToVideoScale))
  const radius = Math.max(0, Math.round(4 * previewToVideoScale))
  const fontStack = `${quoteCssString(fontFamily)}, 'Noto Sans Sinhala', sans-serif`

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      ${getSubtitleFontFaceCss()}
      html, body {
        width: ${playResX}px;
        height: ${playResY}px;
        margin: 0;
        padding: 0;
        overflow: hidden;
        background: transparent;
      }
      #subtitle {
        position: absolute;
        left: 10%;
        right: 10%;
        top: ${verticalOffset}%;
        transform: translateY(-50%);
        text-align: center;
        pointer-events: none;
      }
      #subtitleText {
        display: inline-block;
        max-width: 100%;
        box-sizing: border-box;
        font-family: ${fontStack};
        font-size: ${fontSize}px;
        line-height: 1.2;
        color: ${textColor};
        background: ${bgColor};
        padding: ${paddingY}px ${paddingX}px;
        border-radius: ${radius}px;
        white-space: pre-wrap;
        overflow-wrap: break-word;
        text-shadow:
          ${outlineSize}px ${outlineSize}px 0 ${outlineColor},
          -${outlineSize}px -${outlineSize}px 0 ${outlineColor},
          ${outlineSize}px -${outlineSize}px 0 ${outlineColor},
          -${outlineSize}px ${outlineSize}px 0 ${outlineColor};
      }
    </style>
  </head>
  <body>
    <div id="subtitle"><span id="subtitleText"></span></div>
    <script>
      window.setSubtitleText = (text) => {
        document.getElementById('subtitleText').textContent = text || '';
      };
    </script>
  </body>
</html>`

  const renderWindow = new BrowserWindow({
    show: false,
    width: playResX,
    height: playResY,
    frame: false,
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      offscreen: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  })

  try {
    await renderWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    await renderWindow.webContents.executeJavaScript('document.fonts.ready')

    const overlays = []
    for (let index = 0; index < subtitles.length; index += 1) {
      const sub = subtitles[index]
      const text = String(sub.text || '').normalize('NFC')
      const pngPath = path.join(overlayDir, `subtitle_${String(index + 1).padStart(5, '0')}.png`)

      await renderWindow.webContents.executeJavaScript(`window.setSubtitleText(${JSON.stringify(text)})`)
      await renderWindow.webContents.executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

      let image = await renderWindow.webContents.capturePage()
      const size = image.getSize()
      if (size.width !== playResX || size.height !== playResY) {
        image = image.resize({ width: playResX, height: playResY, quality: 'best' })
      }

      fs.writeFileSync(pngPath, image.toPNG())
      overlays.push({
        path: pngPath,
        startSeconds: srtTimeToSeconds(sub.start),
        endSeconds: srtTimeToSeconds(sub.end)
      })
    }

    return { overlayDir, overlays }
  } finally {
    renderWindow.destroy()
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false // allow local video loading
    }
  })

  // In production, we load the bundled index.html
  // In development, we load localhost from Vite
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit()
})

// --- IPC HANDLERS ---

ipcMain.handle('get-settings', () => {
  return {
    apiKey: store.get('apiKey', ''),
    modelName: store.get('modelName', 'gemini-2.5-flash')
  }
})

ipcMain.handle('save-settings', (event, settings) => {
  if (settings.apiKey !== undefined) store.set('apiKey', settings.apiKey)
  if (settings.modelName !== undefined) store.set('modelName', settings.modelName)
  return true
})

ipcMain.handle('select-video', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Videos', extensions: ['mp4', 'mkv', 'avi', 'mov'] }]
  })
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0]
  }
  return null
})

ipcMain.handle('get-custom-fonts', () => {
  const customFonts = getCustomFonts()
  store.set('customFonts', customFonts)
  return customFonts
})

ipcMain.handle('import-font', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Font Files', extensions: ['ttf', 'otf', 'ttc'] }]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  const sourcePath = result.filePaths[0]
  const destinationPath = path.join(getCustomFontDir(), sanitizeFontFileName(sourcePath))

  try {
    fs.copyFileSync(sourcePath, destinationPath)
    const family = getFontFamily(destinationPath)

    if (!family) {
      fs.unlinkSync(destinationPath)
      throw new Error('Could not read the font family name from this font file.')
    }

    const customFonts = getCustomFonts()
    const nextFonts = [
      ...customFonts.filter((font) => font.family !== family),
      {
        family,
        path: destinationPath,
        fileName: path.basename(destinationPath)
      }
    ].sort((a, b) => a.family.localeCompare(b.family))

    store.set('customFonts', nextFonts)

    return nextFonts.find((font) => font.family === family)
  } catch (error) {
    if (fs.existsSync(destinationPath)) fs.unlinkSync(destinationPath)
    throw error
  }
})

ipcMain.handle('generate-subtitles', async (event, videoPath, apiKey, modelName, videoDurationMs) => {
  if (!apiKey) throw new Error("API Key is required")
  
  const tempDir = os.tmpdir()
  const audioPath = path.join(tempDir, `extracted_audio_${Date.now()}.mp3`)
  
  // 1. Extract Audio
  mainWindow.webContents.send('progress-update', { status: 'extracting', message: 'Extracting audio from video...' })
  
  await new Promise((resolve, reject) => {
    const ffmpegProcess = spawn(ffmpegStatic, [
      '-i', videoPath,
      '-vn', // no video
      '-acodec', 'libmp3lame',
      '-ar', '44100',
      '-ac', '2',
      '-q:a', '4',
      '-y', // overwrite
      audioPath
    ])
    
    ffmpegProcess.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg exited with code ${code}`))
    })
  })

  // 2. Upload to Gemini and Generate
  mainWindow.webContents.send('progress-update', { status: 'uploading', message: 'Uploading audio to Gemini...' })
  
  try {
    const ai = new GoogleGenAI({ apiKey })
    
    // Upload file
    const fileResult = await ai.files.upload({
      file: audioPath,
      mimeType: 'audio/mp3'
    })

    mainWindow.webContents.send('progress-update', { status: 'generating', message: 'Generating Sinhala subtitles...' })

    const durationSeconds = Number(videoDurationMs) > 0 ? Math.round(Number(videoDurationMs) / 1000) : null
    const durationInstruction = durationSeconds
      ? `- The video/audio is about ${durationSeconds} seconds long. Generate subtitles from 00:00:00,000 until the end of the audio, near 00:${String(Math.floor(durationSeconds / 60)).padStart(2, '0')}:${String(durationSeconds % 60).padStart(2, '0')},000. Do not stop after the first few seconds.`
      : '- Generate subtitles for the entire audio from the first spoken word until the final spoken word. Do not stop after the first few seconds.'

    const prompt = `Transcribe this full audio file and generate Sinhala/English subtitles in SRT format.
IMPORTANT: These subtitles are for TikTok/Facebook Reels captions.
- Cover the entire audio from beginning to end.
${durationInstruction}
- Create many very short subtitle entries.
- Each subtitle text line must contain 1 to 4 words only. Never put more than 4 words in one segment.
- If a spoken phrase is longer than 4 words, split it into multiple consecutive SRT entries with adjusted timestamps.
- Keep each segment's timestamp tightly matched to the exact spoken words in that segment.
- Do not merge separate phrases into one long subtitle.
- Preserve the spoken language word by word: Sinhala words must be written in Sinhala script, and English words must stay in English.
- Do not translate English words into Sinhala, and do not transliterate English words into Sinhala letters.
- Use standard SRT timestamps like 00:00:01,200 --> 00:00:02,000.
Return ONLY the raw SRT format content. Do not include markdown code block characters.`

    const response = await ai.models.generateContent({
      model: modelName || 'gemini-2.5-flash',
      contents: [
        {
          fileData: {
            fileUri: fileResult.uri,
            mimeType: fileResult.mimeType
          }
        },
        prompt
      ]
    })

    let srtContent = response.text
    if (srtContent.startsWith('```srt')) {
      srtContent = srtContent.replace(/```srt\n?/g, '').replace(/```\n?/g, '')
    }

    // Clean up temp audio file
    if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath)

    return srtContent

  } catch (error) {
    if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath)
    throw error
  }
})

ipcMain.handle('export-video', async (event, videoPath, subtitles, styles) => {
  const defaultOutputPath = videoPath.replace(/(\.[\w\d_-]+)$/i, '_subtitled$1')
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Video',
    defaultPath: defaultOutputPath,
    filters: [
      { name: 'Video Files', extensions: ['mp4', 'mkv', 'avi', 'mov'] }
    ]
  })

  if (canceled || !filePath) {
    return null;
  }

  mainWindow.webContents.send('progress-update', { status: 'exporting', message: 'Generating ASS subtitles...' })
  
  const outputPath = filePath
  
  const geometry = styles.videoGeometry || {}
  const playResX = Math.round(Number(geometry.videoWidth)) || 1080
  const playResY = Math.round(Number(geometry.videoHeight)) || 1920
  const renderedHeight = Number(geometry.renderedHeight) || playResY
  const defaultPreviewHeight = 720
  const measuredPreviewScale = renderedHeight > 0 ? playResY / renderedHeight : 1
  const fallbackPreviewScale = playResY / defaultPreviewHeight
  const previewToVideoScale = Math.max(measuredPreviewScale, fallbackPreviewScale)
  const fontSize = Math.max(1, Math.round((Number(styles.fontSize) || 24) * previewToVideoScale))
  const outlineSize = Math.max(1, Math.round(1 * previewToVideoScale))
  const verticalOffset = Number(styles.verticalOffset)
  const requestedFontFamily = styles.fontFamily && styles.fontFamily !== 'System Default'
    ? styles.fontFamily
    : 'Noto Sans Sinhala'
  const fontFamily = ['Sinhala Sangam MN', 'Sinhala MN', 'System Default'].includes(requestedFontFamily)
    ? 'Noto Sans Sinhala'
    : requestedFontFamily

  let overlayRender = null
  try {
    mainWindow.webContents.send('progress-update', { status: 'exporting', message: 'Rendering subtitles with Chromium...' })
    overlayRender = await renderSubtitleOverlays(subtitles, {
      playResX,
      playResY,
      fontFamily,
      fontSize,
      outlineSize,
      verticalOffset: Number.isFinite(verticalOffset) ? verticalOffset : 85,
      textColor: styles.textColor || '#ffffff',
      bgColor: styles.bgColor || '#00000000',
      outlineColor: styles.outlineColor || '#000000',
      previewToVideoScale
    })

    const activeOverlays = overlayRender.overlays.filter((overlay) => overlay.endSeconds > overlay.startSeconds)
    if (activeOverlays.length === 0) {
      throw new Error('No valid subtitle timings were available for export.')
    }

    mainWindow.webContents.send('progress-update', { status: 'exporting', message: 'Compositing subtitle overlays...' })

    await new Promise((resolve, reject) => {
      const exportFfmpeg = getExportFfmpegPath()
      const imageArgs = activeOverlays.flatMap((overlay) => ['-loop', '1', '-i', overlay.path])
      const filterParts = []
      let currentVideoLabel = '[0:v]'

      activeOverlays.forEach((overlay, index) => {
        const nextVideoLabel = `[v${index + 1}]`
        const start = overlay.startSeconds.toFixed(3)
        const end = overlay.endSeconds.toFixed(3)
        filterParts.push(`${currentVideoLabel}[${index + 1}:v]overlay=0:0:enable='between(t,${start},${end})':eof_action=pass${nextVideoLabel}`)
        currentVideoLabel = nextVideoLabel
      })

      const args = [
        '-i', videoPath,
        ...imageArgs,
        '-filter_complex', filterParts.join(';'),
        '-map', currentVideoLabel,
        '-map', '0:a?',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '23',
        '-preset', 'fast',
        '-c:a', 'aac',
        '-y',
        outputPath
      ]

      console.log('[FFmpeg] Running Chromium overlay export:', exportFfmpeg, args.join(' '))

      const ffmpegProcess = spawn(exportFfmpeg, args)
      let stderrOutput = ''

      ffmpegProcess.stderr.on('data', (data) => {
        stderrOutput += data.toString()
      })

      ffmpegProcess.on('close', (code) => {
        if (code === 0) {
          resolve()
        } else {
          console.error('[FFmpeg Error]', stderrOutput)
          reject(new Error(`FFmpeg exited with code ${code}. Check logs for details.`))
        }
      })
    })

    return outputPath
  } finally {
    if (overlayRender?.overlayDir) fs.rmSync(overlayRender.overlayDir, { recursive: true, force: true })
  }
})
