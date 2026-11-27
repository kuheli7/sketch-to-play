/**
 * Sketch-to-Play Space Blaster Mode (60fps)
 * Registered on window.SketchModes.blaster.
 * Features: multi-wave UFO battles with Commander mini-boss, telegraphed dodgeable
 * enemy plasma shots, hit flashes + shockwaves + screen shake, Triple-Laser power-up
 * + Rapid-Fire cells, subtle D-pad aim assist, thruster trails, Warp Gate beacon,
 * custom hero doodle support via api.drawHero, and SketchSFX audio.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const CARDINAL_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  function sfx(name) {
    try {
      global.SketchSFX?.play?.(name);
    } catch {}
  }

  function findSafeSpawnTile(S, preferred, minShipDist, occupied = []) {
    const ship = S.ship || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
    const isTaken = (x, y) => occupied.some(o => Math.hypot(o.x - x, o.y - y) < 0.9);

    if (
      preferred &&
      S.playGrid[preferred.y]?.[preferred.x] !== "#" &&
      Math.hypot(preferred.x + 0.5 - ship.x, preferred.y + 0.5 - ship.y) >= minShipDist &&
      !isTaken(preferred.x + 0.5, preferred.y + 0.5)
    ) {
      return { x: preferred.x + 0.5, y: preferred.y + 0.5 };
    }

    let best = null;
    let bestScore = -1;
    for (let y = 1; y < S.playGrid.length - 1; y++) {
      for (let x = 1; x < S.playGrid[0].length - 1; x++) {
        if (S.playGrid[y][x] === "#") continue;
        if (x === S.finishPos.x && y === S.finishPos.y) continue;
        const cx = x + 0.5;
        const cy = y + 0.5;
        const shipDist = Math.hypot(cx - ship.x, cy - ship.y);
        const occPenalty = isTaken(cx, cy) ? 4.5 : 0;
        const score = shipDist - occPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = { x: cx, y: cy };
        }
      }
    }
    return best || { x: (preferred?.x ?? S.finishPos.x) + 0.5, y: (preferred?.y ?? S.finishPos.y) + 0.5 };
  }

  function findOpenArenaTile(S) {
    const rows = S.playGrid.length;
    const cols = S.playGrid[0]?.length || 1;
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    let best = null;
    let bestScore = Infinity;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const ch = S.playGrid[y][x];
        if (ch === "#" || ch === "F") continue;
        const shipDist = S.ship ? Math.hypot(x + 0.5 - S.ship.x, y + 0.5 - S.ship.y) : 3;
        if (shipDist < 1.8) continue;
        const centerDist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (centerDist < bestScore) {
          bestScore = centerDist;
          best = { x: x + 0.5, y: y + 0.5 };
        }
      }
    }
    return best;
  }

  function pickOpenDirection(api, f) {
    const open = CARDINAL_DIRS.filter(
      ([dx, dy]) => !api.rectHitsWall(f.x + dx * 0.36, f.y + dy * 0.36, 0.28, 0.28)
    );
    if (open.length === 0) {
      return CARDINAL_DIRS[Math.floor(Math.random() * CARDINAL_DIRS.length)];
    }
    // Prefer turning rather than reversing back and forth in the same corridor
    const nonReverse = open.filter(([dx, dy]) => dx !== -f.dirX || dy !== -f.dirY);
    const pool = nonReverse.length > 0 ? nonReverse : open;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function hasClearLineOfSight(api, x0, y0, x1, y1) {
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (api.isWallAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function findAimAssistAngle(S, api, baseAngle) {
    let bestAngle = baseAngle;
    let bestScore = Infinity;
    for (const f of S.blasterFoes || []) {
      if (!f.alive || f.warpTimer > 0) continue;
      const dx = f.x - S.ship.x;
      const dy = f.y - S.ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.3 || dist > 9.5) continue;
      const targetAng = Math.atan2(dy, dx);
      const diff = Math.abs(angleDiff(baseAngle, targetAng));
      if (diff <= 0.24 && hasClearLineOfSight(api, S.ship.x, S.ship.y, f.x, f.y)) {
        const score = diff * 4 + dist * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestAngle = targetAng;
        }
      }
    }
    return bestAngle;
  }

  function makeFoe(pos, { isCommander = false, warp = 0 } = {}) {
    const pick = CARDINAL_DIRS[Math.floor(Math.random() * CARDINAL_DIRS.length)];
    const maxHp = isCommander ? 3 : 2;
    return {
      x: pos.x,
      y: pos.y,
      hp: maxHp,
      maxHp,
      isCommander,
      flash: 0,
      recoilX: 0,
      recoilY: 0,
      warpTimer: warp,
      chargeTimer: 0,
      fireTimer: (isCommander ? 1.45 : 1.35) + Math.random() * 1.0,
      turnTimer: 1.6 + Math.random() * 1.8,
      dirX: pick[0],
      dirY: pick[1],
      alive: true
    };
  }

  function buildWavePlan(S, spawnedFoes) {
    const total = spawnedFoes.length;
    if (total === 0) return [];

    if (total === 1) {
      const p0 = spawnedFoes[0];
      return [
        [{ tile: p0, isCommander: false }],
        [
          { tile: p0, isCommander: false },
          { tile: null, isCommander: true }
        ]
      ];
    }

    if (total <= 3) {
      const wave1 = spawnedFoes.map(tile => ({ tile, isCommander: false }));
      const wave2 = spawnedFoes.map((tile, idx) => ({
        tile,
        isCommander: idx === spawnedFoes.length - 1
      }));
      return [wave1, wave2];
    }

    const split = Math.ceil(total / 2);
    const wave1 = spawnedFoes.slice(0, split).map(tile => ({ tile, isCommander: false }));
    const wave2 = spawnedFoes.slice(split).map(tile => ({ tile, isCommander: false }));
    wave2.push({ tile: spawnedFoes[0], isCommander: true });
    return [wave1, wave2];
  }

  function countRemainingFoes(S) {
    const active = S.blasterFoes.filter(f => f.alive).length;
    const queued = (S.blasterWavePlan || [])
      .slice((S.blasterWaveIndex || 0) + 1)
      .reduce((sum, wave) => sum + wave.length, 0);
    return active + queued;
  }

  function spawnWave(S, waveIdx, withWarp) {
    const plan = S.blasterWavePlan?.[waveIdx] || [];
    S.blasterWaveIndex = waveIdx;
    const occupied = [];
    S.blasterFoes = plan.map(spec => {
      const pos = findSafeSpawnTile(S, spec.tile, withWarp ? 2.8 : 1.6, occupied);
      occupied.push(pos);
      return makeFoe(pos, { isCommander: spec.isCommander, warp: withWarp ? 0.85 : 0 });
    });
    S.foesRemaining = countRemainingFoes(S);
    if (withWarp && plan.length > 0) {
      S.blasterWaveBanner = {
        text: `WAVE ${waveIdx + 1}/${S.blasterWavePlan.length}!`,
        sub: "Commander inbound!",
        timer: 1.65
      };
    }
  }

  function spawnPowerupAt(S, x, y) {
    S.blasterPowerups = S.blasterPowerups || [];
    if (S.blasterPowerups.length >= 2) return;
    S.blasterPowerups.push({
      x,
      y,
      type: "spread",
      age: 0,
      life: 16
    });
  }

  function spawnPlayerLaser(S, api, dirX, dirY, useAssist) {
    const len = Math.hypot(dirX, dirY) || 1;
    let baseAngle = Math.atan2(dirY / len, dirX / len);
    if (useAssist) {
      baseAngle = findAimAssistAngle(S, api, baseAngle);
    }

    const hasSpread = S.ship.spreadTimer > 0;
    const angles = hasSpread ? [baseAngle - 0.2, baseAngle, baseAngle + 0.2] : [baseAngle];
    const speed = hasSpread ? 14.6 : 13.9;

    for (const ang of angles) {
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      // Spawn at 0.24 ahead of center so firing while peeking around cover never hits the corner wall
      S.bullets.push({
        x: S.ship.x + nx * 0.24,
        y: S.ship.y + ny * 0.24,
        vx: nx * speed,
        vy: ny * speed,
        life: 1.45,
        powered: hasSpread || S.ship.rapidTimer > 0
      });
    }

    S.ship.muzzleFlash = 0.08;
    const baseCd = S.ship.rapidTimer > 0 ? 0.13 : hasSpread ? 0.22 : 0.25;
    S.ship.fireCd = baseCd / Math.max(0.6, S.physics.fireRate);
    sfx("laser");
  }

  global.SketchModes.blaster = {
    init(S, api, spawnedFoes) {
      S.bullets = [];
      S.foeBullets = [];
      S.blasterPowerups = [];
      S.blasterHitRings = [];
      S.blasterTrails = [];
      S.blasterKillCount = 0;
      S.blasterStreak = 0;
      S.blasterStreakTimer = 0;
      S.blasterTrailCd = 0;
      S.blasterPowerupSpawned = false;
      S.blasterElapsed = 0;
      S.blasterPlayerActed = false;
      S.blasterWaveBanner = null;

      S.ship = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        faceX: 1,
        faceY: 0,
        fireCd: 0,
        rapidTimer: 0,
        spreadTimer: 0,
        muzzleFlash: 0,
        hitFlash: 0,
        invuln: 0
      };

      S.blasterWavePlan = buildWavePlan(S, spawnedFoes);
      S.blasterWaveIndex = 0;
      if (S.blasterWavePlan.length > 0) {
        spawnWave(S, 0, false);
        S.blasterWaveBanner = {
          text: S.blasterWavePlan.length > 1 ? `WAVE 1/${S.blasterWavePlan.length}` : "BLAST ALL FOES!",
          sub: null,
          timer: 1.25
        };
      } else {
        S.blasterFoes = [];
        S.foesRemaining = 0;
      }
    },

    isGoalLocked(S) {
      return S.foesRemaining > 0;
    },

    getHudExtras(S) {
      return {
        foesRemaining: S.foesRemaining,
        wave: (S.blasterWaveIndex || 0) + 1,
        wavesTotal: (S.blasterWavePlan || []).length,
        actionReady: S.ship ? S.ship.fireCd <= 0 : true
      };
    },

    getHeroPos(S) {
      return { x: S.ship.x, y: S.ship.y };
    },

    onDeath(S, api, respawn) {
      S.blasterStreak = 0;
      S.blasterStreakTimer = 0;
      if (respawn) {
        S.ship.x = S.startPos.x + 0.5;
        S.ship.y = S.startPos.y + 0.5;
        S.ship.invuln = 1.6;
        S.ship.hitFlash = 0.28;
        // Clear foe shots near spawn so player cannot get spawn-trapped
        S.foeBullets = S.foeBullets.filter(
          b => Math.hypot(b.x - S.ship.x, b.y - S.ship.y) > 2.5
        );
      }
    },

    onAction() {},

    onPointerDown(S, api, info) {
      if (S.finished) return;
      S.blasterPlayerActed = true;
      const { tile, offX, offY } = info.layout;
      const gx = (info.cx - offX) / tile;
      const gy = (info.cy - offY) / tile;
      const dx = gx - S.ship.x;
      const dy = gy - S.ship.y;
      const d = Math.hypot(dx, dy) || 1;
      S.ship.faceX = dx / d;
      S.ship.faceY = dy / d;
      if (S.ship.fireCd <= 0) {
        spawnPlayerLaser(S, api, dx, dy, false);
      } else if (S.ship.fireCd <= 0.14) {
        S.actionQueued = true;
      }
    },

    update(S, api, dt) {
      const ship = S.ship;
      const held = S.held;
      const physics = S.physics;
      S.blasterElapsed = (S.blasterElapsed || 0) + dt;

      if (ship.invuln > 0) ship.invuln -= dt;
      if (ship.rapidTimer > 0) ship.rapidTimer -= dt;
      if (ship.spreadTimer > 0) ship.spreadTimer -= dt;
      if (ship.fireCd > 0) ship.fireCd -= dt;
      if (ship.muzzleFlash > 0) ship.muzzleFlash -= dt;
      if (ship.hitFlash > 0) ship.hitFlash -= dt;
      if (S.blasterTrailCd > 0) S.blasterTrailCd -= dt;
      if (S.blasterStreakTimer > 0) {
        S.blasterStreakTimer -= dt;
        if (S.blasterStreakTimer <= 0) S.blasterStreak = 0;
      }
      if (S.blasterWaveBanner) {
        S.blasterWaveBanner.timer -= dt;
        if (S.blasterWaveBanner.timer <= 0) S.blasterWaveBanner = null;
      }

      // Guarantee the Triple-Laser power-up appears during short play sessions
      if (!S.blasterPowerupSpawned && S.foesRemaining > 0 && S.blasterElapsed >= 4.0) {
        const spot = findOpenArenaTile(S);
        if (spot) {
          spawnPowerupAt(S, spot.x, spot.y);
          S.blasterPowerupSpawned = true;
          api.addPopup(spot.x, spot.y - 0.35, "⚡ 3× LASER!", "#2D8CB8");
        }
      }

      // 8-way ship movement + thruster trail
      const mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const isMoving = mx !== 0 || my !== 0;
      if (isMoving || held.action || S.actionQueued) {
        S.blasterPlayerActed = true;
      }
      if (isMoving) {
        const l = Math.hypot(mx, my);
        ship.faceX = mx / l;
        ship.faceY = my / l;
      }

      const spd = 5.2 * physics.speed;
      const hw = 0.27;
      const prevX = ship.x;
      const prevY = ship.y;
      const nx = ship.x + (mx ? (mx / Math.hypot(mx, my)) * spd * dt : 0);
      if (!api.rectHitsWall(nx, ship.y, hw, hw)) ship.x = nx;
      const ny = ship.y + (my ? (my / Math.hypot(mx, my)) * spd * dt : 0);
      if (!api.rectHitsWall(ship.x, ny, hw, hw)) ship.y = ny;

      if (isMoving && Math.hypot(ship.x - prevX, ship.y - prevY) > 0.005 && S.blasterTrailCd <= 0) {
        S.blasterTrailCd = 0.055;
        S.blasterTrails = S.blasterTrails || [];
        S.blasterTrails.push({
          x: ship.x - ship.faceX * 0.24,
          y: ship.y - ship.faceY * 0.24,
          life: 0.22,
          maxLife: 0.22,
          color: ship.spreadTimer > 0 ? "#3BA3C7" : ship.rapidTimer > 0 ? "#F4B63D" : "#7C74BD"
        });
      }

      S.blasterTrails = (S.blasterTrails || []).filter(tr => {
        tr.life -= dt;
        return tr.life > 0;
      });

      if ((held.action || S.actionQueued) && ship.fireCd <= 0) {
        spawnPlayerLaser(S, api, ship.faceX, ship.faceY, true);
        S.actionQueued = false;
      }

      // Collect Power Cells (o) for Rapid Fire
      const tx = Math.floor(ship.x);
      const ty = Math.floor(ship.y);
      if (S.playGrid[ty]?.[tx] === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        ship.rapidTimer = 6.0;
        sfx("coin");
        api.burst(ship.x, ship.y, "#E5A93C");
        api.addPopup(ship.x, ship.y - 0.38, "RAPID FIRE!", "#E5A93C");
        api.emitHud();
      }

      // Update & collect Triple-Laser Power-Up orbs
      S.blasterPowerups = (S.blasterPowerups || []).filter(p => {
        p.age += dt;
        p.life -= dt;
        if (p.life <= 0) return false;
        if (Math.hypot(ship.x - p.x, ship.y - p.y) < 0.58) {
          ship.spreadTimer = 8.0;
          sfx("boost");
          api.burst(p.x, p.y, "#3BA3C7");
          api.burst(p.x, p.y, "#F4B63D");
          api.addPopup(p.x, p.y - 0.4, "⚡ TRIPLE LASER!", "#2D8CB8");
          S.blasterHitRings.push({ x: p.x, y: p.y, r: 0.2, maxR: 1.05, life: 0.3, maxLife: 0.3, color: "#F4B63D" });
          return false;
        }
        return true;
      });

      // Update hit rings
      S.blasterHitRings = (S.blasterHitRings || []).filter(r => {
        r.life -= dt;
        return r.life > 0;
      });

      // Player lasers
      S.bullets = S.bullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || api.isWallAt(b.x, b.y)) {
          api.burst(b.x, b.y, b.powered ? "#F4B63D" : "#3BA3C7");
          return false;
        }
        for (const f of S.blasterFoes) {
          if (!f.alive || f.warpTimer > 0) continue;
          const hitRad = f.isCommander ? 0.52 : 0.46;
          if (Math.hypot(b.x - f.x, b.y - f.y) < hitRad) {
            f.hp--;
            f.flash = 0.16;
            const bLen = Math.hypot(b.vx, b.vy) || 1;
            f.recoilX = (b.vx / bLen) * 0.14;
            f.recoilY = (b.vy / bLen) * 0.14;
            S.blasterHitRings.push({
              x: f.x,
              y: f.y,
              r: 0.18,
              maxR: f.hp <= 0 ? 0.98 : 0.58,
              life: 0.22,
              maxLife: 0.22,
              color: f.hp <= 0 ? "#F4B63D" : "#FFFFFF"
            });
            api.burst(b.x, b.y, f.hp <= 0 ? "#F4B63D" : "#DE6B7D");
            if (f.hp <= 0) {
              f.alive = false;
              S.blasterKillCount = (S.blasterKillCount || 0) + 1;
              S.blasterStreak = (S.blasterStreak || 0) + 1;
              S.blasterStreakTimer = 3.2;
              api.shake(f.isCommander ? 5.5 : 3.5);
              // Drop the Triple-Laser power-up on first defeated foe (or first Wave 2 foe)
              if (S.blasterKillCount === 1 || (S.blasterWaveIndex > 0 && S.blasterPowerups.length === 0 && !ship.spreadTimer)) {
                spawnPowerupAt(S, f.x, f.y);
                S.blasterPowerupSpawned = true;
              }
              S.foesRemaining = countRemainingFoes(S);
              const activeLeft = S.blasterFoes.filter(k => k.alive).length;
              if (S.foesRemaining === 0) {
                sfx("boost");
                api.addPopup(f.x, f.y - 0.35, "WARP GATE OPEN!", "#4B9F78");
              } else if (activeLeft === 0) {
                api.addPopup(f.x, f.y - 0.35, "WAVE CLEAR!", "#7C74BD");
              } else if (S.blasterStreak >= 3) {
                api.addPopup(f.x, f.y - 0.34, "MEGA BLAST!", "#F4B63D");
              } else if (S.blasterStreak === 2) {
                api.addPopup(f.x, f.y - 0.34, "DOUBLE BLAST!", "#3BA3C7");
              } else {
                api.addPopup(f.x, f.y - 0.32, "BLAST!", "#4B9F78");
              }
              api.emitHud();
            } else {
              api.shake(1.5);
            }
            return false;
          }
        }
        return true;
      });

      // Trigger next wave when current wave is cleared
      const activeAlive = S.blasterFoes.filter(f => f.alive).length;
      if (activeAlive === 0 && S.blasterWaveIndex + 1 < (S.blasterWavePlan || []).length) {
        spawnWave(S, S.blasterWaveIndex + 1, true);
        sfx("boost");
        api.shake(3);
        api.emitHud();
      }

      // Foe patrol + telegraphed dodgeable plasma fire
      for (const f of S.blasterFoes) {
        if (!f.alive) continue;
        if (f.flash > 0) f.flash -= dt;
        f.recoilX *= Math.pow(0.05, dt);
        f.recoilY *= Math.pow(0.05, dt);

        if (f.warpTimer > 0) {
          f.warpTimer -= dt;
          continue;
        }

        const foeSpd = f.isCommander ? 1.95 : 1.55;
        const fnx = f.x + f.dirX * foeSpd * dt;
        const fny = f.y + f.dirY * foeSpd * dt;
        f.turnTimer = (f.turnTimer || 1.8) - dt;
        if (api.rectHitsWall(fnx, fny, 0.3, 0.3) || f.turnTimer <= 0) {
          const [dx, dy] = pickOpenDirection(api, f);
          f.dirX = dx;
          f.dirY = dy;
          f.turnTimer = 1.4 + Math.random() * 1.8;
        } else {
          f.x = fnx;
          f.y = fny;
        }

        // Charge-up telegraph before firing so shots are readable & dodgeable.
        // Hold opening enemy fire until the player acts (or after 3.0s grace) so no one dies before touching controls.
        const maxFoeBullets = (S.blasterWaveIndex || 0) > 0 ? 5 : 4;
        const canAggro = S.blasterPlayerActed || S.blasterElapsed >= 3.0;
        if (f.chargeTimer > 0) {
          f.chargeTimer -= dt;
          if (f.chargeTimer <= 0) {
            if (S.foeBullets.length < maxFoeBullets && hasClearLineOfSight(api, f.x, f.y, ship.x, ship.y)) {
              const dx = ship.x - f.x;
              const dy = ship.y - f.y;
              const baseAng = Math.atan2(dy, dx);
              const shotAngles = f.isCommander ? [baseAng - 0.26, baseAng + 0.26] : [baseAng];
              const shotSpd = f.isCommander ? 3.55 : 3.8;
              for (const ang of shotAngles) {
                S.foeBullets.push({
                  x: f.x + Math.cos(ang) * 0.26,
                  y: f.y + Math.sin(ang) * 0.26,
                  vx: Math.cos(ang) * shotSpd,
                  vy: Math.sin(ang) * shotSpd,
                  life: 2.8,
                  isCommander: f.isCommander
                });
              }
            }
          }
        } else if (canAggro) {
          f.fireTimer -= dt;
          if (f.fireTimer <= 0) {
            f.fireTimer = (f.isCommander ? 1.85 : 2.15) + Math.random() * 1.1;
            const d = Math.hypot(ship.x - f.x, ship.y - f.y);
            if (
              d < 9.5 &&
              S.foeBullets.length < maxFoeBullets &&
              hasClearLineOfSight(api, f.x, f.y, ship.x, ship.y)
            ) {
              f.chargeTimer = 0.42;
            }
          }
        }

        // Body collision with ship
        const touchRad = f.isCommander ? 0.56 : 0.5;
        if (ship.invuln <= 0 && Math.hypot(ship.x - f.x, ship.y - f.y) < touchRad) {
          S.blasterHitRings.push({ x: ship.x, y: ship.y, r: 0.2, maxR: 1.0, life: 0.28, maxLife: 0.28, color: "#DE6B7D" });
          api.triggerDeath(true);
          return;
        }
      }

      // Enemy shots (dodgeable plasma orbs)
      S.foeBullets = S.foeBullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || api.isWallAt(b.x, b.y)) {
          api.burst(b.x, b.y, "#DE6B7D");
          return false;
        }
        if (ship.invuln <= 0 && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.33) {
          S.blasterHitRings.push({ x: ship.x, y: ship.y, r: 0.2, maxR: 1.0, life: 0.28, maxLife: 0.28, color: "#DE6B7D" });
          api.triggerDeath(true);
          return false;
        }
        return true;
      });

      // Reach unlocked warp gate to win
      if (Math.hypot(ship.x - (S.finishPos.x + 0.5), ship.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (S.foesRemaining > 0) {
          if (Math.random() < 0.08) {
            api.addPopup(S.finishPos.x + 0.5, S.finishPos.y + 0.2, `Blast ${S.foesRemaining} left!`, "#E06448");
          }
        } else {
          api.burst(ship.x, ship.y, "#4B9F78");
          api.burst(ship.x, ship.y, "#F4B63D");
          api.triggerWin();
        }
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const boardW = cols * tile;
      const boardH = rows * tile;
      ctx.save();

      // Soft nebula atmosphere accents that complement both pastel Screen 5 & space themes
      const g1 = ctx.createRadialGradient(
        offX + boardW * 0.18,
        offY + boardH * 0.22,
        tile * 0.4,
        offX + boardW * 0.18,
        offY + boardH * 0.22,
        boardW * 0.45
      );
      g1.addColorStop(0, "rgba(124, 92, 198, 0.09)");
      g1.addColorStop(1, "rgba(124, 92, 198, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(offX, offY, boardW, boardH);

      const g2 = ctx.createRadialGradient(
        offX + boardW * 0.84,
        offY + boardH * 0.78,
        tile * 0.4,
        offX + boardW * 0.84,
        offY + boardH * 0.78,
        boardW * 0.42
      );
      g2.addColorStop(0, "rgba(59, 163, 199, 0.08)");
      g2.addColorStop(1, "rgba(59, 163, 199, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(offX, offY, boardW, boardH);

      // Twinkling subtle arena starlight
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          if (S.playGrid[y][x] === "#") continue;
          if ((x * 7 + y * 13) % 5 === 0) {
            const tw = 0.25 + 0.3 * Math.sin(ts / 450 + x * 1.7 + y * 2.3);
            ctx.fillStyle = `rgba(116, 98, 192, ${tw.toFixed(3)})`;
            const px = offX + (x + 0.28 + ((x * 3 + y) % 5) * 0.1) * tile;
            const py = offY + (y + 0.25 + ((x + y * 3) % 5) * 0.1) * tile;
            ctx.beginPath();
            ctx.arc(px, py, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Glowing open-portal floor aura once all waves are defeated
      if (S.foesRemaining === 0 && S.finishPos) {
        const fx = offX + (S.finishPos.x + 0.5) * tile;
        const fy = offY + (S.finishPos.y + 0.5) * tile;
        const pulse = 0.58 + Math.sin(ts / 190) * 0.12;
        ctx.fillStyle = "rgba(75, 159, 120, 0.24)";
        ctx.beginPath();
        ctx.arc(fx, fy, tile * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts, colors) {
      const cx = px + tile / 2;
      const cy = py + tile / 2;

      // Power Cell (Rapid Fire battery orb)
      if (ch === "o") {
        const bob = Math.sin(ts / 220 + x * 0.9 + y * 0.5) * 2.2;
        const pulse = 1 + Math.sin(ts / 190 + x) * 0.1;
        ctx.save();
        ctx.translate(cx, cy + bob);

        ctx.fillStyle = "rgba(244, 182, 61, 0.22)";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.34 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFF8E1";
        ctx.strokeStyle = colors.goldCol || "#E5A93C";
        ctx.lineWidth = Math.max(2.4, tile * 0.08);
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp vector lightning bolt inside power cell
        const s = tile * 0.14;
        ctx.fillStyle = "#D98218";
        ctx.beginPath();
        ctx.moveTo(s * 0.15, -s * 1.15);
        ctx.lineTo(-s * 0.72, s * 0.1);
        ctx.lineTo(-s * 0.05, s * 0.1);
        ctx.lineTo(-s * 0.22, s * 1.15);
        ctx.lineTo(s * 0.72, -s * 0.15);
        ctx.lineTo(s * 0.05, -s * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        return true;
      }

      // Space Warp Gate (F): shielded red forcefield with count badge when locked, swirling portal when open
      if (ch === "F") {
        const locked = S.foesRemaining > 0;
        const pulse = 1 + Math.sin(ts / 240) * 0.07;
        ctx.save();
        if (locked) {
          ctx.fillStyle = "rgba(224, 100, 72, 0.14)";
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.38 * pulse, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(224, 100, 72, 0.72)";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.36 * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Lock icon
          ctx.strokeStyle = "#4A3966";
          ctx.lineWidth = Math.max(2.2, tile * 0.075);
          ctx.beginPath();
          ctx.arc(cx, cy - tile * 0.08, tile * 0.11, Math.PI, 0);
          ctx.stroke();

          ctx.fillStyle = "#E46252";
          ctx.beginPath();
          ctx.roundRect(cx - tile * 0.16, cy - tile * 0.06, tile * 0.32, tile * 0.26, 4);
          ctx.fill();

          // Remaining foes badge
          ctx.fillStyle = "#291B54";
          ctx.beginPath();
          ctx.roundRect(cx + tile * 0.1, cy - tile * 0.42, tile * 0.34, tile * 0.29, 6);
          ctx.fill();
          ctx.fillStyle = "#FFD56B";
          ctx.font = `700 ${Math.max(10, Math.round(tile * 0.21))}px 'DM Sans', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(S.foesRemaining), cx + tile * 0.27, cy - tile * 0.27);
        } else {
          // Open swirling Warp Portal
          ctx.translate(cx, cy);
          ctx.rotate(ts / 480);
          ctx.strokeStyle = "#3BA3C7";
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.38 * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = "rgba(75, 159, 120, 0.28)";
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.28, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#4B9F78";
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#E8FFF3";
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.07, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        return true;
      }

      return false;
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;

      // Ship thruster exhaust puffs
      (S.blasterTrails || []).forEach(tr => {
        const t = Math.max(0, tr.life / tr.maxLife);
        ctx.save();
        ctx.globalAlpha = t * 0.45;
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.arc(offX + tr.x * tile, offY + tr.y * tile, Math.max(2, tile * 0.13 * t), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Power-up crystal orbs (Triple Laser 3x)
      (S.blasterPowerups || []).forEach(p => {
        const px = offX + p.x * tile;
        const py = offY + p.y * tile + Math.sin(ts / 210 + p.x) * 3;
        const pulse = 1 + Math.sin(ts / 170) * 0.12;
        ctx.save();
        ctx.translate(px, py);
        // Outer luminous beacon ring
        ctx.fillStyle = "rgba(59, 163, 199, 0.22)";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.46 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(244, 182, 61, 0.72)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.39 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating crystal diamond
        ctx.save();
        ctx.rotate(ts / 680);
        ctx.fillStyle = "#2E8EC2";
        ctx.strokeStyle = "#F4B63D";
        ctx.lineWidth = 2.4;
        const sz = tile * 0.3;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // High-contrast "3x" badge inside crystal so it pops at every screen size
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 ${Math.max(10, Math.round(tile * 0.27))}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("3×", 0, 0.5);
        ctx.restore();
      });

      // Foes (with warp-in portal, charge telegraph, hit flash, Commander aura, and HP pips)
      S.blasterFoes.forEach(f => {
        if (!f.alive) return;
        const fx = offX + (f.x + (f.recoilX || 0)) * tile;
        const fy = offY + (f.y + (f.recoilY || 0)) * tile;

        if (f.warpTimer > 0) {
          const progress = 1 - f.warpTimer / 0.85;
          ctx.save();
          ctx.strokeStyle = f.isCommander ? "#F4B63D" : "#7C74BD";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.4 + progress * 0.6;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * (0.56 - progress * 0.18), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = f.isCommander ? "rgba(244, 182, 61, 0.24)" : "rgba(124, 116, 189, 0.22)";
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.3 * progress, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }

        const baseRad = tile * (f.isCommander ? 0.39 : 0.32);

        // Rotating gold shield ring for Wave 2 Commander mini-boss
        if (f.isCommander) {
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(ts / 650);
          ctx.strokeStyle = "rgba(244, 182, 61, 0.85)";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, baseRad + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Telegraph ring before UFO shoots
        if (f.chargeTimer > 0) {
          const pct = f.chargeTimer / 0.42;
          ctx.save();
          ctx.strokeStyle = "#FF6B4A";
          ctx.lineWidth = 2.8;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.arc(fx, fy, baseRad + tile * 0.28 * pct, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Foe body disc + hit flash
        ctx.save();
        ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : f.isCommander ? "#7A3EB1" : colors.foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, f.flash > 0 ? baseRad * 1.14 : baseRad, 0, Math.PI * 2);
        ctx.fill();
        if (f.isCommander && f.flash <= 0) {
          ctx.strokeStyle = "#F4B63D";
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();

        api.drawEmoji(S.sprites.foe || "🛸", fx, fy, tile * (f.isCommander ? 0.56 : 0.48));

        // Bright white overlay flash on hit
        if (f.flash > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
          ctx.beginPath();
          ctx.arc(fx, fy, baseRad * 1.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Mini HP pips when damaged or Commander
        if (f.hp < f.maxHp || f.isCommander) {
          const pipW = 6;
          const gap = 3;
          const totalW = f.maxHp * pipW + (f.maxHp - 1) * gap;
          const startX = fx - totalW / 2;
          const barY = fy - baseRad - 9;
          for (let i = 0; i < f.maxHp; i++) {
            ctx.fillStyle = i < f.hp ? (f.isCommander ? "#F4B63D" : "#4B9F78") : "rgba(35, 34, 43, 0.24)";
            ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 3.8);
          }
        }
      });

      // Player lasers (elongated glowing bolts with crisp contrast outline for light & dark arenas)
      S.bullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const ang = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        ctx.fillStyle = b.powered ? "rgba(217, 130, 24, 0.34)" : "rgba(46, 142, 194, 0.34)";
        ctx.beginPath();
        ctx.roundRect(-10, -5, 20, 10, 5);
        ctx.fill();
        ctx.fillStyle = b.powered ? "#E69619" : "#2487B8";
        ctx.strokeStyle = "rgba(41, 27, 84, 0.38)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-8, -3, 16, 6, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(-3.5, -1.2, 8, 2.4, 1.2);
        ctx.fill();
        ctx.restore();
      });

      // Dodgeable enemy plasma shots (high-visibility glowing orbs)
      S.foeBullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const pulse = 1 + Math.sin(ts / 90 + b.x) * 0.14;
        ctx.save();
        ctx.fillStyle = "rgba(232, 74, 95, 0.32)";
        ctx.beginPath();
        ctx.arc(bx, by, 8.6 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.isCommander ? "#D63384" : "#E84A5F";
        ctx.beginPath();
        ctx.arc(bx, by, 5.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFF4F6";
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Hit shockwave rings
      (S.blasterHitRings || []).forEach(r => {
        const t = 1 - r.life / r.maxLife;
        const rad = (r.r + (r.maxR - r.r) * t) * tile;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3 * (1 - t);
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.beginPath();
        ctx.arc(offX + r.x * tile, offY + r.y * tile, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Player ship (uses api.drawHero so kid's doodle cutout renders automatically!)
      const ship = S.ship;
      const sx = offX + ship.x * tile;
      const sy = offY + ship.y * tile;
      const aimAng = Math.atan2(ship.faceY, ship.faceX);

      // Emerald Warp-Gate guide chevron once all foes are defeated
      if (S.foesRemaining === 0 && S.finishPos) {
        const gdx = S.finishPos.x + 0.5 - ship.x;
        const gdy = S.finishPos.y + 0.5 - ship.y;
        if (Math.hypot(gdx, gdy) > 1.3) {
          const gAng = Math.atan2(gdy, gdx);
          const bob = Math.sin(ts / 150) * 3;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(gAng);
          ctx.fillStyle = "#4B9F78";
          ctx.beginPath();
          ctx.moveTo(tile * 0.68 + bob, 0);
          ctx.lineTo(tile * 0.52 + bob, -tile * 0.13);
          ctx.lineTo(tile * 0.52 + bob, tile * 0.13);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      if (ship.invuln <= 0 || Math.floor(ship.invuln * 12) % 2 === 0) {
        // Active power-up duration ring
        if (ship.spreadTimer > 0 || ship.rapidTimer > 0) {
          const pct = ship.spreadTimer > 0 ? ship.spreadTimer / 8.0 : ship.rapidTimer / 6.0;
          ctx.save();
          ctx.strokeStyle = ship.spreadTimer > 0 ? "#3BA3C7" : "#F4B63D";
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, pct)));
          ctx.stroke();
          ctx.restore();
        }

        // Ship backing badge (use a clean bright sticker halo when kid's doodle cutout is active)
        const accentCol =
          ship.spreadTimer > 0 ? "#3BA3C7" : ship.rapidTimer > 0 ? "#E5A93C" : colors.heroCol;
        ctx.save();
        if (S.heroImage) {
          ctx.fillStyle = ship.hitFlash > 0 ? "#FFFFFF" : "rgba(255, 255, 255, 0.90)";
          ctx.strokeStyle = accentCol;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.37, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = ship.hitFlash > 0 ? "#FFFFFF" : accentCol;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Aim direction chevron
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(aimAng);
        ctx.fillStyle = ship.spreadTimer > 0 ? "#F4B63D" : "#291B54";
        ctx.beginPath();
        ctx.moveTo(tile * 0.5, 0);
        ctx.lineTo(tile * 0.36, -tile * 0.11);
        ctx.lineTo(tile * 0.36, tile * 0.11);
        ctx.closePath();
        ctx.fill();
        if (ship.muzzleFlash > 0) {
          ctx.fillStyle = "#FFF2B2";
          ctx.beginPath();
          ctx.arc(tile * 0.5, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Subtle upright tilt so a kid's hand-drawn hero stays upright instead of flipping upside down
        const tilt = Math.max(-0.22, Math.min(0.22, ship.faceX * 0.18));
        api.drawHero(sx, sy, tile * 0.54, tilt);

        if (ship.hitFlash > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    },

    drawOverlay(S, api, ctx, layout) {
      if (S.canvas.id === "lensCanvas") return;
      const { offX, offY } = layout;
      const ship = S.ship;
      if (!ship) return;

      // Crisp top status pill (vector indicator dot + wave/foe count + active power-up)
      const totalWaves = (S.blasterWavePlan || []).length;
      if (totalWaves > 0) {
        const waveNum = Math.min(totalWaves, (S.blasterWaveIndex || 0) + 1);
        const label =
          S.foesRemaining > 0
            ? `WAVE ${waveNum}/${totalWaves}  •  ${S.foesRemaining} LEFT`
            : "ALL CLEAR  •  ENTER GATE";
        ctx.save();
        ctx.font = "700 11.5px 'DM Sans', sans-serif";
        const textW = ctx.measureText(label).width;
        const pillW = textW + 32;
        const pillH = 24;
        const px = Math.max(10, offX + 4);
        const py = offY >= 30 ? Math.max(6, Math.round((offY - pillH) / 2)) : Math.max(6, offY + 4);

        ctx.fillStyle = S.foesRemaining > 0 ? "rgba(41, 27, 84, 0.90)" : "rgba(46, 138, 98, 0.95)";
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 12);
        ctx.fill();

        // Crisp vector status dot inside pill (no clipped Windows emoji)
        ctx.fillStyle = S.foesRemaining > 0 ? "#F06E82" : "#B8F5D4";
        ctx.beginPath();
        ctx.arc(px + 13, py + pillH / 2, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px + 22, py + pillH / 2 + 0.5);

        if (ship.spreadTimer > 0 || ship.rapidTimer > 0) {
          const both = ship.spreadTimer > 0 && ship.rapidTimer > 0;
          const pText = both
            ? `3× RAPID ${Math.ceil(Math.max(ship.spreadTimer, ship.rapidTimer))}s`
            : ship.spreadTimer > 0
              ? `3× LASER ${Math.ceil(ship.spreadTimer)}s`
              : `RAPID ${Math.ceil(ship.rapidTimer)}s`;
          const pw = ctx.measureText(pText).width + 20;
          const ppx = px + pillW + 8;
          if (ppx + pw <= S.canvas.width - 10) {
            ctx.fillStyle = both
              ? "rgba(107, 63, 184, 0.95)"
              : ship.spreadTimer > 0
                ? "rgba(46, 142, 194, 0.95)"
                : "rgba(218, 152, 34, 0.96)";
            ctx.beginPath();
            ctx.roundRect(ppx, py, pw, pillH, 12);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.fillText(pText, ppx + 10, py + pillH / 2 + 0.5);
          }
        }
        ctx.restore();
      }

      // Animated wave-start banner
      if (S.blasterWaveBanner && S.blasterWaveBanner.timer > 0) {
        const alpha = Math.min(1, S.blasterWaveBanner.timer * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "700 20px 'Fraunces', 'DM Sans', sans-serif";
        const tw = ctx.measureText(S.blasterWaveBanner.text).width;
        const hasSub = Boolean(S.blasterWaveBanner.sub);
        const bw = Math.max(tw + 40, hasSub ? 190 : 0);
        const bh = hasSub ? 54 : 38;
        const bx = (S.canvas.width - bw) / 2;
        const by = (S.canvas.height - bh) / 2;
        ctx.fillStyle = "rgba(41, 27, 84, 0.92)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 19);
        ctx.fill();
        ctx.strokeStyle = "#F4B63D";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(S.blasterWaveBanner.text, S.canvas.width / 2, by + (hasSub ? 20 : bh / 2 + 1));
        if (hasSub) {
          ctx.font = "700 11.5px 'DM Sans', sans-serif";
          ctx.fillStyle = "#F4D47C";
          ctx.fillText(S.blasterWaveBanner.sub, S.canvas.width / 2, by + 39);
        }
        ctx.restore();
      }
    }
  };
})(window);
