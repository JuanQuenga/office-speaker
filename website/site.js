const sound = document.querySelector('#sound');
const wave = document.createElementNS(sound.namespaceURI, 'path');
sound.querySelector('g').append(wave);
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const strands = Array.from({ length: 88 }, (_, i) => {
  const t = i / 87;
  return { t, bend: Math.sin(t * Math.PI) };
});

function draw(time, pointer) {
  const left = Math.sin(time);
  const right = Math.sin(time * 0.87);
  const twist = Math.sin(time * 1.37);
  // Move the crests and the crossings independently, keeping the ends offscreen.
  const curves = strands.map(({ t, bend }) => {
    const shift = (pointer + 46 * twist) * bend;
    return `M-30 ${270 + 126*t + 52*left}
      C${90 - 30*twist} ${260 - 490*t + shift + 92*right} ${225 + 68*left} ${-65 + 735*t - 84*left} 450 255
      S800 310 1040 225
      C${1210 - 58*right} ${-190 + 700*t + 76*twist} ${1310 + 137*bend + 36*left} ${720 - 510*t - shift - 108*right} 1530 ${76 + 185*t + 55*left}`;
  });
  wave.setAttribute('d', curves.join(' '));
}

let visible = false;
let lastTime = 0;
let phase = 0;
let pointer = 0;
let target = 0;
let frame;

function animate(now) {
  const elapsed = lastTime ? Math.min(now - lastTime, 80) : 0;
  lastTime = now;
  phase += elapsed * 0.00125;
  pointer += (target - pointer) * (1 - Math.exp(-elapsed / 170));
  draw(phase, pointer);
  frame = requestAnimationFrame(animate);
}

function syncMotion() {
  cancelAnimationFrame(frame);
  lastTime = 0;
  if (!motion.matches) {
    pointer = target = 0;
    draw(0, 0);
  } else if (visible && !document.hidden) {
    frame = requestAnimationFrame(animate);
  }
}

draw(0, 0);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncMotion();
}).observe(sound);
motion.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
const stage = document.querySelector('.stage');
stage.addEventListener('pointermove', e => {
  if (motion.matches && e.pointerType !== 'touch') target = (e.clientX / innerWidth - 0.5) * 170;
});
stage.addEventListener('pointerleave', () => { target = 0; });

const screenImage = document.querySelector('#preview');
const captions = {
  player: screenImage.alt,
  radio: 'The radio browser with station previews, favorites and a local station tab',
  room: 'The Studio waiting for a listener, showing the waveform and recently played stations'
};
const controls = document.querySelectorAll('.switch button');
for (const button of controls) {
  button.addEventListener('click', () => {
    const name = button.dataset.image;
    screenImage.src = name + '.png';
    screenImage.alt = captions[name];
    for (const other of controls) other.setAttribute('aria-pressed', String(button === other));
  });
}
