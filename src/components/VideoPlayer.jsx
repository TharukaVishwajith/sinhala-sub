import React, { useRef, useEffect, useState } from 'react';

export default function VideoPlayer({ videoFile, subtitles, styleConfig, onDurationChange, onGeometryChange }) {
  const videoRef = useRef(null);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setCurrentTime(video.currentTime * 1000);
    let animationFrameId;
    let isPlaying = false;

    const updateTime = () => {
      if (video) {
        setCurrentTime(video.currentTime * 1000); // ms
      }
      if (isPlaying) {
        animationFrameId = requestAnimationFrame(updateTime);
      }
    };

    const handlePlay = () => {
      isPlaying = true;
      animationFrameId = requestAnimationFrame(updateTime);
    };

    const handlePause = () => {
      isPlaying = false;
      cancelAnimationFrame(animationFrameId);
      if (video) setCurrentTime(video.currentTime * 1000);
    };

    // Also listen to timeupdate as a fallback
    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime * 1000);
    };

    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('seeked', handlePause);
    video.addEventListener('timeupdate', handleTimeUpdate);

    return () => {
      isPlaying = false;
      cancelAnimationFrame(animationFrameId);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('seeked', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
    };
  }, [videoFile]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !onGeometryChange) return;

    const updateGeometry = () => {
      if (!video.videoWidth || !video.videoHeight || !video.clientWidth || !video.clientHeight) return;

      const mediaAspect = video.videoWidth / video.videoHeight;
      const boxAspect = video.clientWidth / video.clientHeight;
      const renderedWidth = boxAspect > mediaAspect
        ? video.clientHeight * mediaAspect
        : video.clientWidth;
      const renderedHeight = boxAspect > mediaAspect
        ? video.clientHeight
        : video.clientWidth / mediaAspect;

      onGeometryChange({
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        renderedWidth,
        renderedHeight
      });
    };

    updateGeometry();
    video.addEventListener('loadedmetadata', updateGeometry);

    const resizeObserver = new ResizeObserver(updateGeometry);
    resizeObserver.observe(video);

    return () => {
      video.removeEventListener('loadedmetadata', updateGeometry);
      resizeObserver.disconnect();
    };
  }, [videoFile, onGeometryChange]);

  // Find active subtitle
  const activeSub = subtitles.find(sub => {
    return currentTime >= sub.startTimeMs && currentTime <= sub.endTimeMs;
  });

  return (
    <div className="video-container" style={{ position: 'relative' }}>
      {!videoFile ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <h3>No Video Selected</h3>
          <p style={{ marginTop: '8px' }}>Select a video to generate subtitles</p>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            className="video-player"
            controls
            src={`file://${videoFile}`}
            onLoadedMetadata={(event) => {
              onDurationChange?.(event.currentTarget.duration * 1000);
            }}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
          {activeSub && (
            <div
              style={{
                position: 'absolute',
                left: '10%',
                right: '10%',
                textAlign: 'center',
                pointerEvents: 'none',
                top: `${styleConfig.verticalOffset}%`,
                transform: 'translateY(-50%)',
                zIndex: 5
              }}
            >
              <span
                style={{
                  fontFamily: styleConfig.fontFamily !== 'System Default' ? styleConfig.fontFamily : 'inherit',
                  fontSize: `${styleConfig.fontSize}px`,
                  color: styleConfig.textColor,
                  backgroundColor: styleConfig.bgColor,
                  padding: '4px 8px',
                  borderRadius: '4px',
                  textShadow: `1px 1px 0 ${styleConfig.outlineColor}, -1px -1px 0 ${styleConfig.outlineColor}, 1px -1px 0 ${styleConfig.outlineColor}, -1px 1px 0 ${styleConfig.outlineColor}`
                }}
              >
                {activeSub.text}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
