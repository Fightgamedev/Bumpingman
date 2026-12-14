import { useEffect, useRef } from 'react';

export interface DesktopGamepadCallbacks {
  getScreen: () => 'menu' | 'playing' | 'paused' | 'gameover';
  hasModal: () => boolean;
  onJoystickMove: (nx: number, ny: number) => void;
  onStepLane: (dir: -1 | 1) => void;
  onJump: () => void;
  onSlide: () => void;
  onBump: () => void;
  onFever: () => void;
  onPauseToggle: () => void;
  onStartOrRestart: () => void;
  onCycleRadio: () => void;
  onCloseModal: () => void;
}

const AXIS_DEADZONE = 0.25;
const LANE_THRESHOLD = 0.55;

/**
 * Lightweight standard Gamepad API listener for Linux desktop controllers
 * (Xbox, PlayStation, 8BitDo, Logitech, and standard USB pads).
 * Zero CPU overhead when no controller is connected.
 */
export function useDesktopGamepad(callbacks: DesktopGamepadCallbacks): void {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }

    let rafId = 0;
    let disposed = false;
    const prevButtons: boolean[] = [];
    let prevLeft = false;
    let prevRight = false;
    let prevUp = false;
    let prevDown = false;
    let hadActiveStick = false;

    const pressed = (pad: Gamepad, idx: number): boolean => {
      const btn = pad.buttons[idx];
      return Boolean(btn && (btn.pressed || btn.value > 0.5));
    };

    const tick = () => {
      if (disposed) return;

      const pads = navigator.getGamepads();
      let pad: Gamepad | null = null;
      for (let i = 0; i < pads.length; i += 1) {
        const candidate = pads[i];
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }

      if (pad) {
        const cb = cbRef.current;
        const screen = cb.getScreen();
        const modalOpen = cb.hasModal();

        const rawX = pad.axes[0] ?? 0;
        const rawY = pad.axes[1] ?? 0;
        const stickX = Math.abs(rawX) > AXIS_DEADZONE ? rawX : 0;
        const stickY = Math.abs(rawY) > AXIS_DEADZONE ? rawY : 0;

        const dpadLeft = pressed(pad, 14);
        const dpadRight = pressed(pad, 15);
        const dpadUp = pressed(pad, 12);
        const dpadDown = pressed(pad, 13);

        const moveLeft = dpadLeft || stickX < -LANE_THRESHOLD;
        const moveRight = dpadRight || stickX > LANE_THRESHOLD;
        const moveUp = dpadUp || stickY < -LANE_THRESHOLD;
        const moveDown = dpadDown || stickY > LANE_THRESHOLD;

        const risingBtn = (idx: number): boolean => pressed(pad!, idx) && !prevButtons[idx];

        const btnA = risingBtn(0);      // Jump / Confirm
        const btnB = risingBtn(1);      // Slide / Back
        const btnX = risingBtn(2);      // Bump / Slash
        const btnY = risingBtn(3);      // Fever Blast
        const btnLB = risingBtn(4);     // Fever Blast
        const btnRB = risingBtn(5);     // Bump / Slash
        const btnLT = risingBtn(6);     // Fever Blast
        const btnRT = risingBtn(7);     // Bump / Slash
        const btnSelect = risingBtn(8); // Radio cycle
        const btnStart = risingBtn(9);  // Start / Pause / Resume

        if (modalOpen) {
          if (btnB || btnStart) {
            cb.onCloseModal();
          }
        } else if (screen === 'playing') {
          const jx = dpadLeft ? -1 : dpadRight ? 1 : stickX;
          const jy = dpadUp ? -1 : dpadDown ? 1 : stickY;
          if (jx !== 0 || jy !== 0 || hadActiveStick) {
            cb.onJoystickMove(jx, jy);
            hadActiveStick = jx !== 0 || jy !== 0;
          }

          if (moveLeft && !prevLeft) cb.onStepLane(-1);
          if (moveRight && !prevRight) cb.onStepLane(1);
          if (btnA || (moveUp && !prevUp)) cb.onJump();
          if (btnB || (moveDown && !prevDown)) cb.onSlide();
          if (btnX || btnRB || btnRT) cb.onBump();
          if (btnY || btnLB || btnLT) cb.onFever();
          if (btnSelect) cb.onCycleRadio();
          if (btnStart) cb.onPauseToggle();
        } else if (screen === 'paused') {
          if (hadActiveStick) {
            cb.onJoystickMove(0, 0);
            hadActiveStick = false;
          }
          if (btnStart || btnA || btnB) {
            cb.onPauseToggle();
          }
        } else if (screen === 'menu' || screen === 'gameover') {
          if (hadActiveStick) {
            cb.onJoystickMove(0, 0);
            hadActiveStick = false;
          }
          if (btnStart || btnA) {
            cb.onStartOrRestart();
          }
        }

        prevLeft = moveLeft;
        prevRight = moveRight;
        prevUp = moveUp;
        prevDown = moveDown;
        for (let i = 0; i < pad.buttons.length; i += 1) {
          prevButtons[i] = pressed(pad, i);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
    };
  }, []);
}
