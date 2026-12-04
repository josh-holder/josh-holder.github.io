// Conway's Game of Life - ASCII style with color decay.
// Runs two boards: the footer strip, and a field in the header that flows
// around the ASCII name and into the gaps between its letters.
(function() {
  const CELL_ALIVE = '█';
  const CELL_DEAD = ' ';
  const INTERVAL = 200; // ms between generations
  const MAX_AGE = 10; // generations until fully gray
  const FRESH_AGE = 1; // age for mouse-spawned cells

  // Color interpolation from muted gold to gray (slightly dimmer than theme accent)
  const COLOR_ACCENT = { r: 204, g: 163, b: 0 };   // #cca300 - dimmed from #ffcc00
  const COLOR_MUTED = { r: 128, g: 128, b: 128 };  // #808080

  // Cell kinds returned by opts.blocked
  const OPEN = 0, WALL = 1, DIM = 2;

  // Get color for a given age (1 = freshest/most colored)
  function getColor(age) {
    if (age >= MAX_AGE) return null; // use default gray
    const t = (age - 1) / (MAX_AGE - 1); // 0 to 1
    const r = Math.round(COLOR_ACCENT.r + t * (COLOR_MUTED.r - COLOR_ACCENT.r));
    const g = Math.round(COLOR_ACCENT.g + t * (COLOR_MUTED.g - COLOR_ACCENT.g));
    const b = Math.round(COLOR_ACCENT.b + t * (COLOR_MUTED.b - COLOR_ACCENT.b));
    return `rgb(${r},${g},${b})`;
  }

  // Measure the rendered size of one cell in a <pre>
  function measureCell(pre) {
    const saved = pre.innerHTML;
    pre.innerHTML = '<span>' + CELL_ALIVE.repeat(20) + '</span>';
    const rect = pre.firstChild.getBoundingClientRect();
    pre.innerHTML = saved;
    const lh = parseFloat(window.getComputedStyle(pre).lineHeight);
    return { w: rect.width / 20, h: lh || rect.height };
  }

  // A single Game of Life board rendered into a <pre>.
  //   opts.cols / opts.rows  fixed size, or omitted to fill opts.sizeTo
  //   opts.blocked(x, y)     OPEN, WALL (never alive) or DIM (seeded more sparsely)
  //   opts.pointerTarget     element that receives mouse events
  //   opts.clickToReset      reset the board on click
  function createBoard(container, opts) {
    let cols = opts.cols || 0;
    let rows = opts.rows || 0;
    let grid = [];  // stores age: 0 = dead, 1+ = alive with age
    let wall = [];  // cell kind: OPEN, WALL or DIM
    let cell = { w: 1, h: 1 };
    let running = false;
    let timer = null;
    const density = opts.density || 0.3;

    function layout() {
      cell = measureCell(container);
      if (opts.sizeTo) {
        const rect = opts.sizeTo.getBoundingClientRect();
        cols = Math.max(1, Math.ceil(rect.width / cell.w));
        rows = Math.max(1, Math.ceil(rect.height / cell.h));
      }
      wall = [];
      for (let y = 0; y < rows; y++) {
        wall[y] = [];
        for (let x = 0; x < cols; x++) {
          wall[y][x] = opts.blocked ? opts.blocked(x, y, cell) : OPEN;
        }
      }
    }

    // Initialize with random state (all start at max age = gray)
    function init() {
      grid = [];
      for (let y = 0; y < rows; y++) {
        grid[y] = [];
        for (let x = 0; x < cols; x++) {
          const p = wall[y][x] === WALL ? 0 : wall[y][x] === DIM ? density * 0.8 : density;
          grid[y][x] = Math.random() < p ? MAX_AGE : 0;
        }
      }
    }

    // Count live neighbors and find minimum age among them (toroidal wrapping)
    function getNeighborInfo(x, y) {
      let count = 0;
      let minAge = MAX_AGE;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = (x + dx + cols) % cols;
          const ny = (y + dy + rows) % rows;
          const age = grid[ny][nx];
          if (age > 0) {
            count++;
            if (age < minAge) minAge = age;
          }
        }
      }
      return { count, minAge };
    }

    // Compute next generation with age tracking
    function step() {
      const newGrid = [];
      for (let y = 0; y < rows; y++) {
        newGrid[y] = [];
        for (let x = 0; x < cols; x++) {
          if (wall[y][x] === WALL) { newGrid[y][x] = 0; continue; }
          const { count: neighbors, minAge } = getNeighborInfo(x, y);
          const currentAge = grid[y][x];
          const alive = currentAge > 0;

          if (alive && (neighbors === 2 || neighbors === 3)) {
            // Survives: age increases by 1, capped at MAX_AGE
            newGrid[y][x] = Math.min(currentAge + 1, MAX_AGE);
          } else if (!alive && neighbors === 3) {
            // Born: inherit youngest parent's age + 1, capped at MAX_AGE
            newGrid[y][x] = Math.min(minAge + 1, MAX_AGE);
          } else {
            // Dies or stays dead
            newGrid[y][x] = 0;
          }
        }
      }
      grid = newGrid;
    }

    // Render grid to ASCII with colored cells
    function render() {
      let output = '';
      let currentColor = null;
      let currentRun = '';

      function flushRun() {
        if (currentRun.length === 0) return;
        if (currentColor) {
          output += `<span style="color:${currentColor}">${currentRun}</span>`;
        } else {
          output += currentRun;
        }
        currentRun = '';
      }

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const age = grid[y][x];
          const char = age > 0 ? CELL_ALIVE : CELL_DEAD;
          const color = age > 0 ? getColor(age) : null;

          if (color !== currentColor) {
            flushRun();
            currentColor = color;
          }
          currentRun += char;
        }
        if (y < rows - 1) {
          currentRun += '\n';
        }
      }
      flushRun();
      container.innerHTML = output;
    }

    // Check if grid is static or empty
    function isStagnant() {
      let alive = 0;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (grid[y][x] > 0) alive++;
        }
      }
      return alive < 5; // Reset if too few cells
    }

    function loop() {
      timer = null;
      if (!running) return;
      step();
      if (isStagnant()) init();
      render();
      timer = setTimeout(loop, INTERVAL);
    }

    function play() {
      running = true;
      if (!timer) timer = setTimeout(loop, INTERVAL);
    }

    function pause() {
      running = false;
      if (timer) { clearTimeout(timer); timer = null; }
    }

    function reset() {
      init();
      render();
    }

    layout();
    reset();
    if (!opts.still) play();

    // Pause when tab not visible (saves CPU)
    document.addEventListener('visibilitychange', function() {
      if (opts.still) return;
      if (document.hidden) pause(); else play();
    });

    const target = opts.pointerTarget || container;

    if (opts.clickToReset) {
      target.addEventListener('click', reset);
    }

    // Mouse move to spawn cells with fresh color
    target.addEventListener('mousemove', function(e) {
      const rect = container.getBoundingClientRect();
      const gridX = Math.floor((e.clientX - rect.left) / cell.w);
      const gridY = Math.floor((e.clientY - rect.top) / cell.h);

      // Spawn a small cluster of cells around the mouse position with fresh age
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = (gridX + dx + cols) % cols;
          const y = (gridY + dy + rows) % rows;
          if (x >= 0 && x < cols && y >= 0 && y < rows && wall[y][x] !== WALL) {
            if (Math.random() < 0.75) { // 75% chance to spawn each cell
              grid[y][x] = FRESH_AGE; // Start with fresh color
            }
          }
        }
      }
      if (opts.still) render();
    });

    return {
      relayout: function() { layout(); reset(); }
    };
  }

  // Header: each letter of the ASCII name is a solid wall (taken from the
  // hand-drawn silhouette next to it in the header), so life can wander into
  // the gaps between letters but never into them. Open cells inside or near
  // the name are DIM: same rules, just seeded more sparsely so the name
  // isn't crowded on load.
  function nameMask(box, namePre, silhouette) {
    const PAD = 2; // cells of margin around the name treated as DIM
    const rows = silhouette.textContent.replace(/^\n/, '').split('\n');
    const spans = namePre.textContent.replace(/^\n/, '').split('\n').map(function(line) {
      const first = line.search(/\S/);
      return first < 0 ? null : [first, line.trimEnd().length - 1];
    });
    let offX = 0, offY = 0, charW = 1, lineH = 1;

    function measure() {
      const style = window.getComputedStyle(namePre);
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      charW = ctx.measureText('M').width;
      lineH = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
      const boxRect = box.getBoundingClientRect();
      const nameRect = namePre.getBoundingClientRect();
      offX = nameRect.left - boxRect.left - namePre.scrollLeft;
      offY = nameRect.top - boxRect.top;
    }

    // Name character (row, col) under a point in the box, or null
    function charAt(px, py) {
      if (px < offX || py < offY) return null;
      return { row: Math.floor((py - offY) / lineH), col: Math.floor((px - offX) / charW) };
    }

    return function(x, y, cell) {
      if (x === 0 && y === 0) measure(); // fresh layout each relayout
      const cx = (x + 0.5) * cell.w, cy = (y + 0.5) * cell.h;
      const here = charAt(cx, cy);
      if (here && rows[here.row] && rows[here.row][here.col] === '#') return WALL;
      for (let dy = -PAD; dy <= PAD; dy++) {
        for (let dx = -PAD; dx <= PAD; dx++) {
          const p = charAt(cx + dx * cell.w, cy + dy * cell.h);
          const span = p && spans[p.row];
          if (span && p.col >= span[0] && p.col <= span[1]) return DIM;
        }
      }
      return OPEN;
    };
  }

  function start() {
    const footer = document.getElementById('life-canvas');
    if (footer) {
      createBoard(footer, { cols: 145, rows: 22, clickToReset: true });
    }

    const header = document.querySelector('.header-life');
    const headerCanvas = header && header.querySelector('.header-life-canvas');
    const namePre = header && header.querySelector('.ascii-art pre');
    const silhouette = header && header.querySelector('.name-silhouette');
    if (header && headerCanvas && namePre && silhouette) {
      const reduceMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const board = createBoard(headerCanvas, {
        sizeTo: header,
        blocked: nameMask(header, namePre, silhouette),
        pointerTarget: header,
        density: 0.25,
        still: reduceMotion
      });

      // Web fonts change glyph metrics; rebuild walls once they've loaded
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function() { board.relayout(); });
      }

      let resizeTimer = null;
      let lastWidth = header.getBoundingClientRect().width;
      window.addEventListener('resize', function() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function() {
          const w = header.getBoundingClientRect().width;
          if (w !== lastWidth) { lastWidth = w; board.relayout(); }
        }, 250);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
