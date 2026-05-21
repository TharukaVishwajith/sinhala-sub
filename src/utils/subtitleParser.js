export function parseSRT(srtString) {
  if (!srtString) return [];

  const timingLineRegex = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})(?:\s+.*)?$/;
  const lines = srtString
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(line => line.trimEnd())
    .filter(line => !/^```(?:srt)?\s*$/i.test(line.trim()));

  const subtitles = [];
  let index = 0;

  while (index < lines.length) {
    const timingMatch = lines[index].match(timingLineRegex);

    if (!timingMatch) {
      index += 1;
      continue;
    }

    const start = normalizeSrtTime(timingMatch[1]);
    const end = normalizeSrtTime(timingMatch[2]);
    const textLines = [];
    index += 1;

    while (index < lines.length) {
      const line = lines[index];
      const trimmed = line.trim();
      const nextLine = lines[index + 1] || '';

      if (!trimmed) {
        index += 1;
        break;
      }
      if (timingLineRegex.test(trimmed)) break;
      if (/^\d+$/.test(trimmed) && timingLineRegex.test(nextLine.trim())) break;

      textLines.push(line);
      index += 1;
    }

    const text = textLines.join('\n').trim();
    const startTimeMs = timeToMs(start);
    const endTimeMs = timeToMs(end);

    if (text && endTimeMs > startTimeMs) {
      subtitles.push({
        id: String(subtitles.length + 1),
        start,
        end,
        text,
        startTimeMs,
        endTimeMs
      });
    }
  }

  return subtitles.sort((a, b) => a.startTimeMs - b.startTimeMs);
}

export function toSRT(subtitles) {
  return subtitles.map((sub, index) => {
    return `${index + 1}\n${normalizeSrtTime(sub.start)} --> ${normalizeSrtTime(sub.end)}\n${sub.text}\n`;
  }).join('\n');
}

export function splitLongSubtitles(subtitles, maxWords = 4) {
  const splitSubtitles = [];

  subtitles.forEach((sub) => {
    const words = sub.text.split(/\s+/).filter(Boolean);
    const duration = sub.endTimeMs - sub.startTimeMs;

    if (words.length <= maxWords || duration <= 0) {
      splitSubtitles.push(sub);
      return;
    }

    const chunks = [];
    for (let index = 0; index < words.length; index += maxWords) {
      chunks.push(words.slice(index, index + maxWords));
    }

    let cursor = sub.startTimeMs;
    chunks.forEach((chunk, chunkIndex) => {
      const isLastChunk = chunkIndex === chunks.length - 1;
      const chunkDuration = isLastChunk
        ? sub.endTimeMs - cursor
        : Math.round(duration * (chunk.length / words.length));
      const endTimeMs = isLastChunk ? sub.endTimeMs : Math.min(sub.endTimeMs, cursor + chunkDuration);

      splitSubtitles.push({
        ...sub,
        id: String(splitSubtitles.length + 1),
        start: msToTime(cursor),
        end: msToTime(endTimeMs),
        text: chunk.join(' '),
        startTimeMs: cursor,
        endTimeMs
      });

      cursor = endTimeMs;
    });
  });

  return splitSubtitles.map((sub, index) => ({
    ...sub,
    id: String(index + 1)
  }));
}

export function normalizeSrtTime(timeString) {
  if (!timeString) return '00:00:00,000';

  const normalized = timeString.trim().replace('.', ',');
  const parts = normalized.split(':');
  let hours = '00';
  let minutes = '00';
  let secondsAndMs = '00,000';

  if (parts.length >= 3) {
    hours = parts[0];
    minutes = parts[1];
    secondsAndMs = parts[2];
  } else if (parts.length === 2) {
    minutes = parts[0];
    secondsAndMs = parts[1];
  } else {
    secondsAndMs = parts[0];
  }

  const [seconds = '00', ms = '000'] = secondsAndMs.split(',');
  const milliseconds = ms.replace(/\D/g, '').padEnd(3, '0').substring(0, 3);

  return [
    String(parseInt(hours, 10) || 0).padStart(2, '0'),
    String(parseInt(minutes, 10) || 0).padStart(2, '0'),
    String(parseInt(seconds, 10) || 0).padStart(2, '0')
  ].join(':') + `,${milliseconds || '000'}`;
}

export function timeToMs(timeString) {
  if (!timeString) return 0;
  // Normalize dot to comma for standard parsing
  const normalized = timeString.trim().replace('.', ',');
  const parts = normalized.split(':');
  
  let hours = '0', minutes = '0', secondsAndMs = '0,0';
  
  if (parts.length >= 3) {
    hours = parts[0];
    minutes = parts[1];
    secondsAndMs = parts[2];
  } else if (parts.length === 2) {
    minutes = parts[0];
    secondsAndMs = parts[1];
  } else if (parts.length === 1) {
    secondsAndMs = parts[0];
  }

  const secParts = secondsAndMs.split(',');
  const seconds = secParts[0] || '0';
  const ms = secParts[1] || '0';

  return (
    (parseInt(hours, 10) || 0) * 3600000 +
    (parseInt(minutes, 10) || 0) * 60000 +
    (parseInt(seconds, 10) || 0) * 1000 +
    (parseInt(ms.padEnd(3, '0').substring(0,3), 10) || 0)
  );
}

export function msToTime(ms) {
  const date = new Date(ms);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  const milliseconds = String(date.getUTCMilliseconds()).padStart(3, '0');
  return `${hours}:${minutes}:${seconds},${milliseconds}`;
}
