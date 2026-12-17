export class InputManager {
  constructor(canvas, logicalWidth = 1280, logicalHeight = 720) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;

    this.keysDown = new Set();
    this.keysJustPressed = new Set();

    this.mouse = {
      x: logicalWidth / 2,
      y: logicalHeight / 2,
      down: false,
      justPressed: false,
      justReleased: false,
      inside: false,
    };

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (
        code === 'Space' ||
        code.startsWith('Arrow')
      ) {
        e.preventDefault();
      }
      if (!this.keysDown.has(code)) {
        this.keysJustPressed.add(code);
      }
      this.keysDown.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.keysJustPressed.clear();
      this.mouse.down = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      this._updateMousePos(e);
      this.mouse.inside = true;
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this._updateMousePos(e);
      this.mouse.down = true;
      this.mouse.justPressed = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      this._updateMousePos(e);
      if (this.mouse.down) {
        this.mouse.justReleased = true;
      }
      this.mouse.down = false;
    });
  }

  _updateMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const scaleX = this.logicalWidth / rect.width;
    const scaleY = this.logicalHeight / rect.height;
    this.mouse.x = Math.max(0, Math.min(this.logicalWidth, (e.clientX - rect.left) * scaleX));
    this.mouse.y = Math.max(0, Math.min(this.logicalHeight, (e.clientY - rect.top) * scaleY));
  }

  isKeyDown(code) {
    return this.keysDown.has(code);
  }

  wasKeyPressed(code) {
    return this.keysJustPressed.has(code);
  }

  getMoveVector() {
    let dx = 0;
    let dy = 0;
    if (this.isKeyDown('KeyW') || this.isKeyDown('ArrowUp')) dy -= 1;
    if (this.isKeyDown('KeyS') || this.isKeyDown('ArrowDown')) dy += 1;
    if (this.isKeyDown('KeyA') || this.isKeyDown('ArrowLeft')) dx -= 1;
    if (this.isKeyDown('KeyD') || this.isKeyDown('ArrowRight')) dx += 1;

    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }
    return { dx, dy };
  }

  getPressedNodeIndex() {
    for (let i = 1; i <= 6; i++) {
      if (this.wasKeyPressed(`Digit${i}`) || this.wasKeyPressed(`Numpad${i}`)) {
        return i - 1;
      }
    }
    return -1;
  }

  endFrame() {
    this.keysJustPressed.clear();
    this.mouse.justPressed = false;
    this.mouse.justReleased = false;
  }
}
