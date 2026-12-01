/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import {
  FloatingPopup,
  GAME_LEVELS,
  GameOverSummary,
  GameScreen,
  GameSettings,
  HighScoreEntry,
  HudSnapshot,
  TOTAL_TRACK_DISTANCE,
  TRAIN_DEPARTURE_SECONDS,
} from './types/game';
import {
  clearHighScores,
  getBestScore,
  loadHighScores,
  loadSettings,
  saveHighScore,
  saveSettings,
} from './utils/storage';
import { MainMenu } from './components/MainMenu';
import { GameplayHud } from './components/GameplayHud';
import { MobileControls } from './components/MobileControls';
import {
  GameOverModal,
  HighScoresModal,
  LevelsModal,
  PauseModal,
  SettingsModal,
  TargetGuideModal,
} from './components/Modals';
import { soundEngine } from './audio/soundEngine';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  bumps: 0,
  combo: 0,
  comboName: null,
  multiplier: 1,
  comboTimerRatio: 0,
  maxCombo: 0,
  perfectBumps: 0,
  obstaclesDodged: 0,
  timeRemaining: TRAIN_DEPARTURE_SECONDS,
  distanceMeters: 0,
  totalMeters: TOTAL_TRACK_DISTANCE,
  progressRatio: 0,
  currentZoneName: 'Station Entrance',
  currentZoneJapanese: '中央口エントランス',
  lives: 3,
  maxLives: 5,
  dangerLevel: 0,
  nearestDangerLabel: null,
  chaserActive: false,
  isFinalSprint: false,
  warningMessage: null,
  comboBanner: null,
  dashCooldownRatio: 0,
  speedKmh: 24,
  isJumping: false,
  isSliding: false,
  speechBubbles: [],
};

type ActiveModal =
  | null
  | 'highscores'
  | 'settings'
  | 'guide'
  | 'levels';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() =>
    loadHighScores()
  );
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [gameOverSummary, setGameOverSummary] =
    useState<GameOverSummary | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const bestScoreRef = useRef<number>(getBestScore());
  bestScoreRef.current =
    highScores.length > 0 ? highScores[0].score : 0;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    try {
      const engine = new GameEngine(mountEl, settings, {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPopup: (popup) => {
          setPopups((prev) => [...prev.slice(-8), popup]);
        },
        onGameOver: (summary) => {
          const updatedScores = saveHighScore({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            score: summary.score,
            bumps: summary.bumps,
            maxCombo: summary.maxCombo,
            perfectBumps: summary.perfectBumps,
            obstaclesDodged: summary.obstaclesDodged,
            levelId: 'tokyo-station',
            outcome: summary.outcome,
            date: new Date().toISOString(),
          });
          setHighScores(updatedScores);
          setGameOverSummary({
            ...summary,
            bestScore: updatedScores[0]?.score ?? summary.score,
          });
          setScreen('gameover');
        },
        getBestScore: () => bestScoreRef.current,
      });

      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL scene.'
      );
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (popups.length === 0) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setPopups((prev) => prev.filter((p) => now - p.createdAt < 950));
    }, 180);
    return () => window.clearInterval(timer);
  }, [popups.length]);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleStartGame = useCallback(() => {
    soundEngine.playUiClick();
    setActiveModal(null);
    setGameOverSummary(null);
    setPopups([]);
    setHud(INITIAL_HUD);
    const level = GAME_LEVELS[0];
    engineRef.current?.startNewRun(level.durationSeconds);
    setScreen('playing');
  }, []);

  const handlePause = useCallback(() => {
    soundEngine.playUiClick();
    engineRef.current?.pauseGame();
    setScreen('paused');
  }, []);

  const handleResume = useCallback(() => {
    soundEngine.playUiClick();
    setActiveModal(null);
    engineRef.current?.resumeGame();
    setScreen('playing');
  }, []);

  const handleReturnToMenu = useCallback(() => {
    soundEngine.playUiClick();
    setActiveModal(null);
    setGameOverSummary(null);
    setPopups([]);
    engineRef.current?.returnToMenu();
    setScreen('menu');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (screen === 'playing') {
          handlePause();
        } else if (screen === 'paused' && !activeModal) {
          handleResume();
        }
      } else if (
        (e.code === 'Enter' || e.code === 'Space') &&
        screen === 'menu' &&
        !activeModal
      ) {
        e.preventDefault();
        handleStartGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, activeModal, handlePause, handleResume, handleStartGame]);

  const handleJoystickMove = useCallback((nx: number, ny: number) => {
    engineRef.current?.setJoystickVector(nx, ny);
  }, []);

  const handleStepLane = useCallback((dir: -1 | 1) => {
    engineRef.current?.stepLane(dir);
  }, []);

  const handleJumpPress = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleSlidePress = useCallback(() => {
    engineRef.current?.triggerSlide();
  }, []);

  const handleBumpPress = useCallback(() => {
    engineRef.current?.triggerBumpDash();
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-slate-950">
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-arcade text-3xl text-amber-300">
              3D Graphics Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {screen === 'menu' && (
        <MainMenu
          bestScore={bestScoreRef.current}
          onPlay={handleStartGame}
          onOpenHighScores={() => {
            soundEngine.playUiClick();
            setActiveModal('highscores');
          }}
          onOpenSettings={() => {
            soundEngine.playUiClick();
            setActiveModal('settings');
          }}
          onOpenGuide={() => {
            soundEngine.playUiClick();
            setActiveModal('guide');
          }}
          onOpenLevels={() => {
            soundEngine.playUiClick();
            setActiveModal('levels');
          }}
        />
      )}

      {screen === 'playing' && (
        <>
          <GameplayHud hud={hud} popups={popups} onPause={handlePause} />
          <MobileControls
            onJoystickMove={handleJoystickMove}
            onStepLane={handleStepLane}
            onJumpPress={handleJumpPress}
            onSlidePress={handleSlidePress}
            onBumpPress={handleBumpPress}
            dashCooldownRatio={hud.dashCooldownRatio}
            isJumping={hud.isJumping}
            isSliding={hud.isSliding}
          />
        </>
      )}

      {screen === 'paused' && !activeModal && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleStartGame}
          onSettings={() => {
            soundEngine.playUiClick();
            setActiveModal('settings');
          }}
          onMainMenu={handleReturnToMenu}
        />
      )}

      {screen === 'gameover' && gameOverSummary && (
        <GameOverModal
          summary={gameOverSummary}
          onRetry={handleStartGame}
          onMainMenu={handleReturnToMenu}
        />
      )}

      {activeModal === 'highscores' && (
        <HighScoresModal
          scores={highScores}
          onClear={() => {
            soundEngine.playUiClick();
            setHighScores(clearHighScores());
          }}
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'guide' && (
        <TargetGuideModal
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'levels' && (
        <LevelsModal
          onPlayLevelOne={handleStartGame}
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
        />
      )}
    </main>
  );
}
