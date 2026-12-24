// A link from the day they were introduced. People may have sent some like it, so it has to open
// forever. If a test with it fails, undo the change to pack(), unpack() or TYPICAL_CODE in the
// userscript. Don't change this file.
const { code } = require('./code');

exports.FIRST_LINK = 'XIZtbBL0wKO6VhH_nQkfFO_8gdC-xTuFZ9hxQj0cIIev2tVs4tXGg2pfHz7tMgVWDeVu3B3lWOXgsqTE31oJeP6N3JQe9s5r9RiRVqjv73WUGVU1GWcfzJmtcp6dideXcCbc4UQMj0gQChr0b-1yONv3FEyVJ6EorvsaR_DLVqi_1HUOrjNDs42Cbnv6ApdUiLkZdZkhCTZ0p8JwD_Az9N1_4DmVtW782VopZTrj2Tq_uptJtISOMuUMFVjkTxHDwS9fOKoTWdnWEt2J4ds3lpr48eLpk7x5QAvW3jPDAwDShme9m2BDzKrum2O4xP-cmpaquykeIHh7mk8pH-1PXBJWtKUiT-RBAohPvqoSq41gOegGOSg5g9WZBjxzVpAboZXb1';

exports.FIRST_PROGRAM = code`
\`\`\`html:index.html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Snow globe</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Frohe Weihnachten, 2026! 🎄</h1>
  <canvas id="globe" width="240" height="240"></canvas>
  <p>Shaken <span id="times">0</span> times</p>
  <button id="shake">Shake it</button>
  <script src="script.js"></script>
</body>
</html>
\`\`\`

\`\`\`css:style.css
body {
  text-align: center;
  background: #0b1d3a;
  color: white;
}

canvas {
  border: 4px solid #cfd8dc;
  border-radius: 50%;
}
\`\`\`

\`\`\`js:script.js
const canvas = document.getElementById('globe');
const ctx = canvas.getContext('2d');
const flakes = Array.from({ length: 80 }, () => ({ x: Math.random() * 240, y: Math.random() * 240, speed: 0.3 + Math.random() }));
let times = 0;

function draw() {
  ctx.clearRect(0, 0, 240, 240);
  ctx.fillStyle = 'white';
  for (const flake of flakes) {
    flake.y = (flake.y + flake.speed) % 240;
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  requestAnimationFrame(draw);
}

document.getElementById('shake').addEventListener('click', () => {
  times += 1;
  document.getElementById('times').textContent = times;
  flakes.forEach((flake) => { flake.x = Math.random() * 240; flake.y = Math.random() * 240; });
});

draw();
\`\`\``;
