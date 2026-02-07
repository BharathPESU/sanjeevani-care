import React, { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2 } from 'lucide-react';

interface LiquidGlassPlayerProps {
  albumArt?: string;
  songTitle?: string;
  artistName?: string;
  duration?: number;
  currentTime?: number;
  onPlay?: () => void;
  onPause?: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  onSeek?: (time: number) => void;
}

const LiquidGlassPlayer: React.FC<LiquidGlassPlayerProps> = ({
  albumArt = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&h=300&fit=crop',
  songTitle = 'Midnight Dreams',
  artistName = 'Aurora Waves',
  duration = 240,
  currentTime: initialTime = 67,
  onPlay,
  onPause,
  onNext,
  onPrevious,
  onSeek,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [isDragging, setIsDragging] = useState(false);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progress = (currentTime / duration) * 100;

  const handlePlayPause = () => {
    if (isPlaying) {
      onPause?.();
    } else {
      onPlay?.();
    }
    setIsPlaying(!isPlaying);
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const newTime = percentage * duration;
    setCurrentTime(newTime);
    onSeek?.(newTime);
  };

  return (
    <div style={styles.container}>
      {/* Animated Mesh Gradient Background */}
      <div style={styles.meshBackground}>
        <div style={styles.gradientOrb1} />
        <div style={styles.gradientOrb2} />
        <div style={styles.gradientOrb3} />
        <div style={styles.gradientOrb4} />
      </div>

      {/* Glass Card */}
      <div style={styles.glassCard}>
        {/* Album Art */}
        <div style={styles.albumArtContainer}>
          <img
            src={albumArt}
            alt={`${songTitle} album art`}
            style={styles.albumArt}
          />
          <div style={styles.albumArtGlow} />
        </div>

        {/* Song Info */}
        <div style={styles.songInfo}>
          <h2 style={styles.songTitle}>{songTitle}</h2>
          <p style={styles.artistName}>{artistName}</p>
        </div>

        {/* Progress Bar */}
        <div style={styles.progressContainer}>
          <span style={styles.timeText}>{formatTime(currentTime)}</span>
          <div
            style={styles.progressBar}
            onClick={handleProgressClick}
            onMouseDown={() => setIsDragging(true)}
            onMouseUp={() => setIsDragging(false)}
            onMouseLeave={() => setIsDragging(false)}
          >
            <div style={styles.progressTrack}>
              <div
                style={{
                  ...styles.progressFill,
                  width: `${progress}%`,
                }}
              />
              <div
                style={{
                  ...styles.progressKnob,
                  left: `${progress}%`,
                  transform: isDragging ? 'translate(-50%, -50%) scale(1.3)' : 'translate(-50%, -50%) scale(1)',
                }}
              />
            </div>
          </div>
          <span style={styles.timeText}>{formatTime(duration)}</span>
        </div>

        {/* Playback Controls */}
        <div style={styles.controls}>
          <button
            style={styles.controlButton}
            onClick={() => onPrevious?.()}
            aria-label="Previous track"
          >
            <SkipBack size={24} color="#ffffff" fill="#ffffff" />
          </button>

          <button
            style={styles.playButton}
            onClick={handlePlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause size={32} color="#0a1628" fill="#0a1628" />
            ) : (
              <Play size={32} color="#0a1628" fill="#0a1628" style={{ marginLeft: 4 }} />
            )}
          </button>

          <button
            style={styles.controlButton}
            onClick={() => onNext?.()}
            aria-label="Next track"
          >
            <SkipForward size={24} color="#ffffff" fill="#ffffff" />
          </button>
        </div>

        {/* Volume Indicator */}
        <div style={styles.volumeContainer}>
          <Volume2 size={18} color="rgba(255, 255, 255, 0.7)" />
          <div style={styles.volumeBar}>
            <div style={styles.volumeFill} />
          </div>
        </div>
      </div>

      {/* Inline Keyframes */}
      <style>{keyframes}</style>
    </div>
  );
};

const keyframes = `
  @keyframes float1 {
    0%, 100% { transform: translate(0, 0) scale(1); }
    33% { transform: translate(30px, -30px) scale(1.1); }
    66% { transform: translate(-20px, 20px) scale(0.95); }
  }
  
  @keyframes float2 {
    0%, 100% { transform: translate(0, 0) scale(1); }
    33% { transform: translate(-40px, 20px) scale(1.05); }
    66% { transform: translate(30px, -40px) scale(1.1); }
  }
  
  @keyframes float3 {
    0%, 100% { transform: translate(0, 0) scale(1); }
    33% { transform: translate(20px, 40px) scale(1.15); }
    66% { transform: translate(-30px, -20px) scale(0.9); }
  }
  
  @keyframes float4 {
    0%, 100% { transform: translate(0, 0) scale(1); }
    33% { transform: translate(-25px, -35px) scale(1.08); }
    66% { transform: translate(35px, 25px) scale(0.95); }
  }
  
  @keyframes pulse {
    0%, 100% { box-shadow: 0 0 20px rgba(34, 211, 238, 0.6), 0 0 40px rgba(34, 211, 238, 0.4); }
    50% { box-shadow: 0 0 30px rgba(34, 211, 238, 0.8), 0 0 60px rgba(34, 211, 238, 0.5); }
  }
  
  @keyframes shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
`;

const styles: { [key: string]: React.CSSProperties } = {
  container: {
    position: 'relative',
    width: '100%',
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    background: 'linear-gradient(135deg, #0a0a1a 0%, #1a1a3e 50%, #0d1f3c 100%)',
  },

  meshBackground: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    filter: 'blur(60px)',
  },

  gradientOrb1: {
    position: 'absolute',
    top: '10%',
    left: '20%',
    width: '400px',
    height: '400px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(56, 189, 248, 0.8) 0%, rgba(59, 130, 246, 0.4) 50%, transparent 70%)',
    animation: 'float1 8s ease-in-out infinite',
  },

  gradientOrb2: {
    position: 'absolute',
    top: '50%',
    right: '10%',
    width: '350px',
    height: '350px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(168, 85, 247, 0.8) 0%, rgba(139, 92, 246, 0.4) 50%, transparent 70%)',
    animation: 'float2 10s ease-in-out infinite',
  },

  gradientOrb3: {
    position: 'absolute',
    bottom: '10%',
    left: '30%',
    width: '300px',
    height: '300px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(34, 211, 238, 0.8) 0%, rgba(6, 182, 212, 0.4) 50%, transparent 70%)',
    animation: 'float3 12s ease-in-out infinite',
  },

  gradientOrb4: {
    position: 'absolute',
    top: '30%',
    left: '60%',
    width: '250px',
    height: '250px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(16, 185, 129, 0.7) 0%, rgba(52, 211, 153, 0.3) 50%, transparent 70%)',
    animation: 'float4 9s ease-in-out infinite',
  },

  glassCard: {
    position: 'relative',
    width: '340px',
    padding: '28px',
    borderRadius: '30px',
    background: 'rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    border: '1px solid rgba(255, 255, 255, 0.35)',
    boxShadow: `
      0 25px 50px -12px rgba(0, 0, 0, 0.4),
      0 10px 30px rgba(0, 0, 0, 0.3),
      inset 0 0 20px rgba(255, 255, 255, 0.15),
      inset 0 1px 0 rgba(255, 255, 255, 0.3)
    `,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '20px',
    zIndex: 10,
  },

  albumArtContainer: {
    position: 'relative',
    width: '200px',
    height: '200px',
  },

  albumArt: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    borderRadius: '20px',
    boxShadow: '0 15px 35px rgba(0, 0, 0, 0.4), 0 5px 15px rgba(0, 0, 0, 0.3)',
  },

  albumArtGlow: {
    position: 'absolute',
    inset: '-10px',
    borderRadius: '25px',
    background: 'radial-gradient(circle at center, rgba(34, 211, 238, 0.2) 0%, transparent 70%)',
    zIndex: -1,
    filter: 'blur(15px)',
  },

  songInfo: {
    textAlign: 'center',
    width: '100%',
  },

  songTitle: {
    margin: 0,
    fontSize: '22px',
    fontWeight: 700,
    color: '#ffffff',
    textShadow: '0 2px 10px rgba(0, 0, 0, 0.3)',
    letterSpacing: '0.5px',
  },

  artistName: {
    margin: '6px 0 0 0',
    fontSize: '15px',
    fontWeight: 500,
    color: 'rgba(255, 255, 255, 0.75)',
    textShadow: '0 1px 5px rgba(0, 0, 0, 0.2)',
  },

  progressContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    width: '100%',
  },

  timeText: {
    fontSize: '12px',
    fontWeight: 600,
    color: 'rgba(255, 255, 255, 0.85)',
    minWidth: '38px',
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
  },

  progressBar: {
    flex: 1,
    height: '24px',
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
  },

  progressTrack: {
    position: 'relative',
    width: '100%',
    height: '6px',
    borderRadius: '3px',
    background: 'rgba(255, 255, 255, 0.2)',
    boxShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.2)',
  },

  progressFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    borderRadius: '3px',
    background: 'linear-gradient(90deg, #22d3ee 0%, #10b981 50%, #34d399 100%)',
    boxShadow: '0 0 10px rgba(34, 211, 238, 0.5)',
    transition: 'width 0.1s ease-out',
  },

  progressKnob: {
    position: 'absolute',
    top: '50%',
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #ffffff 0%, #e0f2fe 100%)',
    boxShadow: '0 0 15px rgba(34, 211, 238, 0.7), 0 0 30px rgba(34, 211, 238, 0.4), 0 2px 8px rgba(0, 0, 0, 0.3)',
    transition: 'transform 0.15s ease-out',
    animation: 'pulse 2s ease-in-out infinite',
    cursor: 'grab',
  },

  controls: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '20px',
    marginTop: '4px',
  },

  controlButton: {
    width: '50px',
    height: '50px',
    borderRadius: '50%',
    border: '1px solid rgba(255, 255, 255, 0.3)',
    background: 'linear-gradient(135deg, rgba(34, 211, 238, 0.25) 0%, rgba(16, 185, 129, 0.2) 100%)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    boxShadow: `
      0 4px 15px rgba(0, 0, 0, 0.2),
      inset 0 0 10px rgba(255, 255, 255, 0.1),
      inset 0 1px 0 rgba(255, 255, 255, 0.2)
    `,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    outline: 'none',
  },

  playButton: {
    width: '70px',
    height: '70px',
    borderRadius: '50%',
    border: '2px solid rgba(255, 255, 255, 0.4)',
    background: 'linear-gradient(135deg, #22d3ee 0%, #10b981 50%, #34d399 100%)',
    boxShadow: `
      0 8px 25px rgba(34, 211, 238, 0.4),
      0 4px 15px rgba(16, 185, 129, 0.3),
      inset 0 2px 4px rgba(255, 255, 255, 0.4),
      inset 0 -2px 4px rgba(0, 0, 0, 0.1)
    `,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    outline: 'none',
  },

  volumeContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '60%',
    marginTop: '4px',
  },

  volumeBar: {
    flex: 1,
    height: '4px',
    borderRadius: '2px',
    background: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },

  volumeFill: {
    width: '70%',
    height: '100%',
    borderRadius: '2px',
    background: 'linear-gradient(90deg, rgba(34, 211, 238, 0.8), rgba(16, 185, 129, 0.8))',
  },
};

export default LiquidGlassPlayer;
