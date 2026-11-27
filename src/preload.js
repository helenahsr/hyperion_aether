const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  if (!window.location.href.startsWith('http')) return;

  let lastInputTime = 0;
  const COOLDOWN = 180;

  function pollGamepad() {
    const gp = navigator.getGamepads()[0];

    if (gp) {
      const now = Date.now();
      if (now - lastInputTime > COOLDOWN) {
        const axisX = gp.axes[0];
        const axisY = gp.axes[1];

        const up = axisY < -0.5 || gp.buttons[12]?.pressed;
        const down = axisY > 0.5 || gp.buttons[13]?.pressed;
        const left = axisX < -0.5 || gp.buttons[14]?.pressed;
        const right = axisX > 0.5 || gp.buttons[15]?.pressed;
        const confirm = gp.buttons[0]?.pressed; // A / X
        const back = gp.buttons[1]?.pressed;    // B / Bolinha
        const homeCombo = gp.buttons[4]?.pressed && gp.buttons[5]?.pressed; // LB + RB

        if (homeCombo) {
          ipcRenderer.send('go-home');
          lastInputTime = now + 400;
        } else if (up) {
          ipcRenderer.send('gamepad-key', 'Up');
          lastInputTime = now;
        } else if (down) {
          ipcRenderer.send('gamepad-key', 'Down');
          lastInputTime = now;
        } else if (left) {
          ipcRenderer.send('gamepad-key', 'Left');
          lastInputTime = now;
        } else if (right) {
          ipcRenderer.send('gamepad-key', 'Right');
          lastInputTime = now;
        } else if (confirm) {
          ipcRenderer.send('gamepad-key', 'Return');
          lastInputTime = now + 150;
        } else if (back) {
          ipcRenderer.send('gamepad-key', 'Escape');
          lastInputTime = now + 150;
        }
      }
    }
    requestAnimationFrame(pollGamepad);
  }

  pollGamepad();
});