/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import {
  DailyChallengeConfig,
  DailyChallengeRecord,
  FloatingPopup,
  GameOverSummary,
  GameScreen,
  GameSettings,
  getLevelById,
  HighScoreEntry,
  HudSnapshot,
  LevelId,
  ResolvedQualityTier,
} from './types/game';
import {
  formatCountdownUntilReset,
  getDailyChallenge,
  getTodayUtcKey,
} from './game/dailyChallenge';
import {
  clearHighScores,
  getBestScore,
  loadDailyRecord,
  loadHighScores,
  loadSettings,
  recordDailyAttempt,
  saveHighScore,
  saveSettings,
} from './utils/storage';
import { MainMenu } from './components/MainMenu';
import { GameplayHud } from './components/GameplayHud';
import { MobileControls } from './components/MobileControls';
import {
  DailyChallengeModal,
  GameOverModal,
  HighScoresModal,
  LevelsModal,
  PauseModal,
  SettingsModal,
  TargetGuideModal,
} from './components/Modals';
import { SuperFinishGoalModal } from './components/SuperFinishGoalModal';
import { soundEngine } from './audio/soundEngine';
import { useDesktopGamepad } from './utils/desktopGamepad';

const STAGE_HOTKEYS: LevelId[] = [
  'tokyo-station',
  'shinjuku-express',
  'kyoto-samurai',
  'osaka-dotonbori',
  'shibuya-crossing',
];

function makeInitialHud(
  levelId: LevelId = 'tokyo-station',
  daily?: DailyChallengeConfig
): HudSnapshot {
  if (levelId === 'daily-challenge' && daily) {
    return {
      levelId: 'daily-challenge',
      levelNumber: 0,
      levelName: daily.title,
      characterId: daily.characterId,
      characterName: daily.characterName,
      trainLabel: daily.trainName,
      departureTimeLabel: daily.departureTimeLabel,
      platformLabel: daily.platformLabel,
      shortPlatformLabel: daily.shortPlatformLabel,
      onlyStaffFoul: daily.onlyStaffFoul,
      isKawaiiTheme: daily.characterId === 'school_kid',
      isSamuraiStage: daily.characterId === 'samurai',
      isDailyChallenge: true,
      dailyDateKey: daily.dateKey,
      dailyConstraintLabel: daily.constraintLabel,
      dailyObjectiveLabel: daily.objectiveLabel,
      dailyObjectiveProgress: '',
      dailyObjectiveMet: false,
      dailyNoJump: daily.noJumping,
      dailyNoAbilities: daily.noAbilities,
      score: 0,
      bumps: 0,
      combo: 0,
      comboName: null,
      multiplier: 1,
      comboTimerRatio: 0,
      maxCombo: 0,
      perfectBumps: 0,
      obstaclesDodged: 0,
      timeRemaining: daily.durationSeconds,
      distanceMeters: 0,
      totalMeters: daily.totalMeters,
      progressRatio: 0,
      currentZoneName: daily.zones[0].name,
      currentZoneJapanese: daily.zones[0].japaneseName,
      lives: daily.startLives,
      maxLives: daily.maxLives,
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
      comboCharge: 0,
      feverActive: false,
      feverTimerRatio: 0,
      shieldActive: false,
      activePerkLabel: null,
      crashFlashRatio: 0,
      bumpFlashRatio: 0,
      impactShakePx: 0,
      crowdDensityMultiplier: 1.0,
      crowdDensityTier: 'NORMAL',
      crowdDensityRatio: 0,
      radioStation: 'city-pop',
      radioOnAir: false,
      radioBpm: 128,
      speechBubbles: [],
    };
  }

  const level = getLevelById(levelId);
  return {
    levelId: level.id,
    levelNumber: level.number,
    levelName: level.name,
    characterId: level.characterId,
    characterName: level.characterName,
    trainLabel: level.trainName,
    departureTimeLabel: level.departureTimeLabel,
    platformLabel: level.platformLabel,
    shortPlatformLabel: level.shortPlatformLabel,
    onlyStaffFoul: level.onlyStaffFoul,
    staffBumpable: level.staffBumpable,
    chikanInstantLose: level.chikanInstantLose,
    isKawaiiTheme: level.isKawaiiTheme,
    isSamuraiStage: level.isSamuraiStage,
    isDrunkStage: level.isDrunkStage,
    isGaijinStage: level.isGaijinStage,
    gaijinGear: level.isGaijinStage
      ? { helmet: true, pads: true, jersey: true, cleats: true }
      : undefined,
    gaijinRageRatio: 0,
    gaijinWeedRatio: 0,
    trainCrossingAlert: false,
    sakeMeter: level.isDrunkStage ? 100 : undefined,
    isDrunkSpinning: false,
    nearTrackEdge: false,
    nearTrackEdgeSide: null,
    drunkLevelLabel: level.isDrunkStage ? 'TIPSY' : undefined,
    recentSakeCount: level.isDrunkStage ? 0 : undefined,
    isVomiting: false,
    vomitCooldownRemaining: 0,
    isStageIntro: Boolean(level.isDrunkStage),
    introCountdown: level.isDrunkStage ? 4 : 0,
    score: 0,
    bumps: 0,
    combo: 0,
    comboName: null,
    multiplier: 1,
    comboTimerRatio: 0,
    maxCombo: 0,
    perfectBumps: 0,
    obstaclesDodged: 0,
    timeRemaining: level.durationSeconds,
    distanceMeters: 0,
    totalMeters: level.totalMeters,
    progressRatio: 0,
    currentZoneName: level.zones[0].name,
    currentZoneJapanese: level.zones[0].japaneseName,
    lives: level.isGaijinStage ? 1 : 3,
    maxLives: level.isGaijinStage ? 1 : 5,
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
    comboCharge: 0,
    feverActive: false,
    feverTimerRatio: 0,
    shieldActive: false,
    activePerkLabel: null,
    crashFlashRatio: 0,
    bumpFlashRatio: 0,
    impactShakePx: 0,
    crowdDensityMultiplier: 1.0,
    crowdDensityTier: 'NORMAL',
    crowdDensityRatio: 0,
    radioStation: 'city-pop',
    radioOnAir: false,
    radioBpm: 128,
    speechBubbles: [],
  };
}

type ActiveModal =
  | null
  | 'highscores'
  | 'settings'
  | 'guide'
  | 'levels'
  | 'daily';

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return {
      error:
        error instanceof Error
          ? error.message
          : 'Unexpected error while loading the game.',
    };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
            <h2 className="font-arcade text-3xl text-amber-300">
              Game Load Error
            </h2>
            <p className="mt-2 text-sm text-slate-300">{this.state.error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl bg-amber-400 px-5 py-2.5 font-arcade text-xl text-slate-950 hover:bg-amber-300"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <GameErrorBoundary>
      <BumpingManApp />
    </GameErrorBoundary>
  );
}

function BumpingManApp() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [selectedLevelId, setSelectedLevelId] =
    useState<LevelId>('tokyo-station');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() =>
    loadHighScores()
  );

  const [dailyChallenge, setDailyChallenge] = useState<DailyChallengeConfig>(
    () => getDailyChallenge()
  );
  const [dailyRecord, setDailyRecord] = useState<DailyChallengeRecord>(() =>
    loadDailyRecord()
  );
  const [dailyCountdown, setDailyCountdown] = useState<string>(() =>
    formatCountdownUntilReset()
  );

  const [hud, setHud] = useState<HudSnapshot>(() =>
    makeInitialHud('tokyo-station')
  );
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [gameOverSummary, setGameOverSummary] =
    useState<GameOverSummary | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [detectedQualityTier, setDetectedQualityTier] =
    useState<ResolvedQualityTier>('medium');

  const bestScoreRef = useRef<number>(getBestScore());
  bestScoreRef.current = highScores.length > 0 ? highScores[0].score : 0;

  // Live 24-hour UTC reset countdown & automatic midnight rollover
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      const todayKey = getTodayUtcKey(now);
      setDailyCountdown(formatCountdownUntilReset(now));
      setDailyChallenge((prev) => {
        if (prev.dateKey === todayKey) return prev;
        const fresh = getDailyChallenge(todayKey);
        setDailyRecord(loadDailyRecord(todayKey));
        return fresh;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    try {
      const engine = new GameEngine(mountEl, settings, {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPopup: (popup) => {
          setPopups((prev) => [...prev.slice(-3), popup]);
        },
        onGameOver: (summary) => {
          if (summary.isDailyChallenge && summary.dailyDateKey) {
            const nextRec = recordDailyAttempt(
              summary.dailyDateKey,
              summary.score,
              Boolean(summary.dailyCompleted)
            );
            setDailyRecord(nextRec);
          }

          const updatedScores = saveHighScore({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            score: summary.score,
            bumps: summary.bumps,
            maxCombo: summary.maxCombo,
            perfectBumps: summary.perfectBumps,
            obstaclesDodged: summary.obstaclesDodged,
            levelId: summary.levelId,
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
      setDetectedQualityTier(engine.getDetectedQualityTier());
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'Unable to initialize 3D WebGL scene.'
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

  const handleSelectLevel = useCallback(
    (levelId: LevelId) => {
      soundEngine.playUiClick();
      setSelectedLevelId(levelId);
      try {
        if (levelId === 'daily-challenge') {
          setHud(makeInitialHud('daily-challenge', dailyChallenge));
          engineRef.current?.previewDailyChallenge(dailyChallenge);
        } else {
          setHud(makeInitialHud(levelId));
          engineRef.current?.previewLevel(levelId);
        }
      } catch (err) {
        setWebglError(
          err instanceof Error ? err.message : 'Unable to switch stage preview.'
        );
      }
    },
    [dailyChallenge]
  );

  const handleStartDaily = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) {
      setWebglError('3D engine failed to initialize. Please reload to retry.');
      return;
    }
    try {
      const freshDaily = getDailyChallenge();
      setDailyChallenge(freshDaily);
      setDailyRecord(loadDailyRecord(freshDaily.dateKey));
      soundEngine.playUiClick();
      setSelectedLevelId('daily-challenge');
      setActiveModal(null);
      setGameOverSummary(null);
      setPopups([]);
      setHud(makeInitialHud('daily-challenge', freshDaily));
      engine.startDailyRun(freshDaily);
      setScreen('playing');
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to start Daily Challenge.'
      );
    }
  }, []);

  const handleStartGame = useCallback(
    (levelId?: LevelId) => {
      const targetId = levelId ?? selectedLevelId;
      if (targetId === 'daily-challenge') {
        handleStartDaily();
        return;
      }
      const engine = engineRef.current;
      if (!engine) {
        setWebglError('3D engine failed to initialize. Please reload to retry.');
        return;
      }
      try {
        soundEngine.playUiClick();
        setSelectedLevelId(targetId);
        setActiveModal(null);
        setGameOverSummary(null);
        setPopups([]);
        setHud(makeInitialHud(targetId));
        engine.startNewRun(targetId);
        setScreen('playing');
      } catch (err) {
        setWebglError(
          err instanceof Error ? err.message : 'Unable to start stage.'
        );
      }
    },
    [selectedLevelId, handleStartDaily]
  );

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

  const handleCycleRadio = useCallback(() => {
    const nextStation =
      engineRef.current?.cycleRadioStation() ?? soundEngine.cycleRadioStation();
    setSettings((prev) => {
      const updated = { ...prev, radioStation: nextStation };
      saveSettings(updated);
      return updated;
    });
  }, []);

  const savedVolumesRef = useRef<{ sfx: number; ambience: number; voice: number }>({
    sfx: settings.sfxVolume > 0 ? settings.sfxVolume : 0.85,
    ambience: settings.ambienceVolume > 0 ? settings.ambienceVolume : 0.55,
    voice: settings.voiceVolume > 0 ? settings.voiceVolume : 1.0,
  });

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const isMuted =
        prev.sfxVolume <= 0.001 &&
        prev.ambienceVolume <= 0.001 &&
        prev.voiceVolume <= 0.001;
      if (!isMuted) {
        savedVolumesRef.current = {
          sfx: prev.sfxVolume,
          ambience: prev.ambienceVolume,
          voice: prev.voiceVolume,
        };
      }
      const next: GameSettings = isMuted
        ? {
            ...prev,
            sfxVolume: savedVolumesRef.current.sfx || 0.85,
            ambienceVolume: savedVolumesRef.current.ambience || 0.55,
            voiceVolume: savedVolumesRef.current.voice || 1.0,
          }
        : { ...prev, sfxVolume: 0, ambienceVolume: 0, voiceVolume: 0 };
      saveSettings(next);
      engineRef.current?.updateSettings(next);
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'F11' || (e.code === 'Enter' && e.altKey)) {
        e.preventDefault();
        handleToggleFullscreen();
        return;
      }

      if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activeModal && e.code === 'Escape') {
          setActiveModal(null);
        } else if (screen === 'playing') {
          handlePause();
        } else if (screen === 'paused' && !activeModal) {
          handleResume();
        }
      } else if (e.code === 'KeyR' && screen === 'playing' && !activeModal) {
        handleCycleRadio();
      } else if (
        (e.code === 'Enter' || e.code === 'Space') &&
        (screen === 'menu' || screen === 'gameover') &&
        !activeModal
      ) {
        e.preventDefault();
        handleStartGame();
      } else if (screen === 'menu' && !activeModal && e.code.startsWith('Digit')) {
        const idx = Number(e.code.slice(5)) - 1;
        if (idx >= 0 && idx < STAGE_HOTKEYS.length) {
          handleSelectLevel(STAGE_HOTKEYS[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    screen,
    activeModal,
    handlePause,
    handleResume,
    handleCycleRadio,
    handleStartGame,
    handleSelectLevel,
    handleToggleMute,
    handleToggleFullscreen,
  ]);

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

  const handleFeverPress = useCallback(() => {
    engineRef.current?.triggerFeverBlast();
  }, []);

  useDesktopGamepad({
    getScreen: () => screen,
    hasModal: () => Boolean(activeModal),
    onJoystickMove: handleJoystickMove,
    onStepLane: handleStepLane,
    onJump: handleJumpPress,
    onSlide: handleSlidePress,
    onBump: handleBumpPress,
    onFever: handleFeverPress,
    onPauseToggle: () => {
      if (screen === 'playing') handlePause();
      else if (screen === 'paused') handleResume();
    },
    onStartOrRestart: () => handleStartGame(),
    onCycleRadio: handleCycleRadio,
    onCloseModal: () => setActiveModal(null),
  });

  return (
    <main className="relative h-full w-full overflow-hidden bg-slate-950">
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
            <h2 className="font-arcade text-3xl text-amber-300">
              3D Graphics Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl bg-amber-400 px-5 py-2.5 font-arcade text-xl text-slate-950 hover:bg-amber-300"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {screen === 'menu' && (
        <MainMenu
          selectedLevelId={selectedLevelId}
          onSelectLevel={handleSelectLevel}
          bestScore={bestScoreRef.current}
          dailyChallenge={dailyChallenge}
          dailyRecord={dailyRecord}
          dailyResetCountdown={dailyCountdown}
          onPlay={() => handleStartGame(selectedLevelId)}
          onPlayDaily={handleStartDaily}
          onOpenDailyModal={() => {
            soundEngine.playUiClick();
            setSelectedLevelId('daily-challenge');
            engineRef.current?.previewDailyChallenge(dailyChallenge);
            setActiveModal('daily');
          }}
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
          <GameplayHud
            hud={hud}
            popups={popups}
            onPause={handlePause}
            onCycleRadio={handleCycleRadio}
            onSkipIntro={() => engineRef.current?.skipStageIntro()}
          />
          {!hud.isStageIntro && !hud.isGoalFinale && (
            <MobileControls
              onJoystickMove={handleJoystickMove}
              onStepLane={handleStepLane}
              onJumpPress={handleJumpPress}
              onSlidePress={handleSlidePress}
              onBumpPress={handleBumpPress}
              onFeverPress={handleFeverPress}
              dashCooldownRatio={hud.dashCooldownRatio}
              isJumping={hud.isJumping}
              isSliding={hud.isSliding}
              combo={hud.combo}
              comboCharge={hud.comboCharge}
              feverActive={hud.feverActive}
              characterId={hud.characterId}
              isKawaiiTheme={hud.isKawaiiTheme}
              noJump={hud.dailyNoJump}
              noAbilities={hud.dailyNoAbilities}
            />
          )}
          <div
            aria-hidden="true"
            style={{ opacity: hud.isGoalFinale ? (hud.finaleFadeRatio ?? 0) : 0 }}
            className="pointer-events-none fixed inset-0 z-[35] bg-slate-950 transition-opacity duration-150"
          />
        </>
      )}

      {screen === 'paused' && !activeModal && (
        <PauseModal
          trainLabel={
            selectedLevelId === 'daily-challenge'
              ? dailyChallenge.trainName
              : getLevelById(selectedLevelId).trainName
          }
          onResume={handleResume}
          onRestart={() => handleStartGame(selectedLevelId)}
          onSettings={() => {
            soundEngine.playUiClick();
            setActiveModal('settings');
          }}
          onMainMenu={handleReturnToMenu}
        />
      )}

      {screen === 'gameover' && gameOverSummary && (
        gameOverSummary.outcome === 'caught_train' ? (
          <SuperFinishGoalModal
            summary={gameOverSummary}
            onRetry={() => handleStartGame(gameOverSummary.levelId)}
            onNextLevel={
              gameOverSummary.levelId === 'tokyo-station'
                ? () => handleStartGame('shinjuku-express')
                : gameOverSummary.levelId === 'shinjuku-express'
                  ? () => handleStartGame('kyoto-samurai')
                  : gameOverSummary.levelId === 'kyoto-samurai'
                    ? () => handleStartGame('osaka-dotonbori')
                    : gameOverSummary.levelId === 'osaka-dotonbori'
                      ? () => handleStartGame('shibuya-crossing')
                      : undefined
            }
            onMainMenu={handleReturnToMenu}
          />
        ) : (
          <GameOverModal
            summary={gameOverSummary}
            onRetry={() => handleStartGame(gameOverSummary.levelId)}
            onNextLevel={
              gameOverSummary.levelId === 'tokyo-station'
                ? () => handleStartGame('shinjuku-express')
                : gameOverSummary.levelId === 'shinjuku-express'
                  ? () => handleStartGame('kyoto-samurai')
                  : gameOverSummary.levelId === 'kyoto-samurai'
                    ? () => handleStartGame('osaka-dotonbori')
                    : gameOverSummary.levelId === 'osaka-dotonbori'
                      ? () => handleStartGame('shibuya-crossing')
                      : undefined
            }
            onMainMenu={handleReturnToMenu}
          />
        )
      )}

      {activeModal === 'daily' && (
        <DailyChallengeModal
          daily={dailyChallenge}
          record={dailyRecord}
          resetCountdown={dailyCountdown}
          onPlayDaily={handleStartDaily}
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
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
          detectedQualityTier={detectedQualityTier}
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
          onPlayLevel={(id) => handleStartGame(id)}
          onClose={() => {
            soundEngine.playUiClick();
            setActiveModal(null);
          }}
        />
      )}
    </main>
  );
}
