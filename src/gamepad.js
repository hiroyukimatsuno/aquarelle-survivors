// Gamepad API ラッパー（アナログ移動・ダッシュ・ポーズ・UIナビゲーション対応）
export class GamepadController {
  constructor() {
    this.connected = false;
    this.gamepadName = '';
    this.prevButtons = [];
    this.prevNavX = 0;
    this.prevNavY = 0;
    this.navCooldown = 0;

    window.addEventListener('gamepadconnected', (e) => {
      this.connected = true;
      this.gamepadName = e.gamepad.id || 'Controller';
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.connected = this.getActivePad() !== null;
    });
  }

  getActivePad() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }

  poll(dt) {
    const pad = this.getActivePad();
    if (!pad) {
      this.connected = false;
      return {
        connected: false,
        moveX: 0,
        moveY: 0,
        dashPressed: false,
        pausePressed: false,
        confirmPressed: false,
        cancelPressed: false,
        navX: 0,
        navY: 0,
      };
    }

    this.connected = true;
    const deadzone = 0.18;
    let ax = pad.axes[0] || 0;
    let ay = pad.axes[1] || 0;
    if (Math.hypot(ax, ay) < deadzone) {
      ax = 0;
      ay = 0;
    }

    // D-Pad (標準マッピング: 12=Up, 13=Down, 14=Left, 15=Right)
    const dUp = pad.buttons[12]?.pressed ? -1 : 0;
    const dDown = pad.buttons[13]?.pressed ? 1 : 0;
    const dLeft = pad.buttons[14]?.pressed ? -1 : 0;
    const dRight = pad.buttons[15]?.pressed ? 1 : 0;

    const moveX = dLeft + dRight !== 0 ? dLeft + dRight : ax;
    const moveY = dUp + dDown !== 0 ? dUp + dDown : ay;

    const isJustPressed = (idx) => {
      const curr = !!pad.buttons[idx]?.pressed;
      const prev = !!this.prevButtons[idx];
      return curr && !prev;
    };

    // ダッシュ: A(0), B(1), X(2), LB(4), RB(5), LT(6), RT(7)
    const dashPressed =
      isJustPressed(0) ||
      isJustPressed(1) ||
      isJustPressed(2) ||
      isJustPressed(4) ||
      isJustPressed(5) ||
      isJustPressed(6) ||
      isJustPressed(7);

    // 決定: A(0)、キャンセル/戻る: B(1)
    const confirmPressed = isJustPressed(0);
    const cancelPressed = isJustPressed(1);

    // ポーズ: Start(9) or Select(8)
    const pausePressed = isJustPressed(9);

    // UIナビゲーション（エッジ検出＋リピート抑制）
    if (this.navCooldown > 0) this.navCooldown -= dt;
    const rawNavX = moveX > 0.55 ? 1 : moveX < -0.55 ? -1 : 0;
    const rawNavY = moveY > 0.55 ? 1 : moveY < -0.55 ? -1 : 0;

    let navX = 0;
    let navY = 0;
    if (this.navCooldown <= 0) {
      if (rawNavX !== 0 && rawNavX !== this.prevNavX) {
        navX = rawNavX;
        this.navCooldown = 0.2;
      } else if (rawNavY !== 0 && rawNavY !== this.prevNavY) {
        navY = rawNavY;
        this.navCooldown = 0.2;
      }
    }
    this.prevNavX = rawNavX;
    this.prevNavY = rawNavY;
    this.prevButtons = pad.buttons.map((b) => !!b?.pressed);

    return {
      connected: true,
      moveX,
      moveY,
      dashPressed,
      pausePressed,
      confirmPressed,
      cancelPressed,
      navX,
      navY,
    };
  }
}
