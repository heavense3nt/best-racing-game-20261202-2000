// Masukan keyboard + mouse: tombol panah/WASD untuk mengemudi, spasi rem tangan,
// P jeda, M bisu, Enter mulai/ulang. Klik mouse menekan tombol di layar.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
    Enter: 'enter',
    KeyP: 'pause',
    KeyM: 'mute',
    KeyR: 'restart',
    Escape: 'escape',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'brake'].includes(action)) e.preventDefault();
    if (!keys.has(action)) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  }
  function onClick(e) {
    onMouseMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    get up() { return keys.has('up'); },
    get down() { return keys.has('down'); },
    get left() { return keys.has('left'); },
    get right() { return keys.has('right'); },
    get brake() { return keys.has('brake'); },
    // Sekali tekan: benar hanya di frame pertama tombol ditekan.
    wasPressed(action) { return pressed.has(action); },
    mouse() { return mouse; },
    // Dipanggil tiap frame sesudah aksi dibaca.
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
    // Untuk play-test: meniru tombol ditekan/dilepas dari luar.
    debugDown(action) { keys.add(action); if (!pressed.has(action)) pressed.add(action); },
    debugUp(action) { keys.delete(action); },
  };
}
