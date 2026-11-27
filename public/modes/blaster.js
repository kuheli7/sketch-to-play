/**
 * Sketch-to-Play Space Blaster Mode (60fps)
 * Registered on window.SketchModes.blaster.
 * Features: multi-wave UFO battles, telegraphed dodgeable enemy shots,
 * hit flashes + screen shake, Triple-Laser power-up pickup, and SketchSFX audio.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  function sfx(name) {
    try {
      global.SketchSFX?.play?.(name);
    } catch {}
  }

  function findSafeSpawnTile(S, preferred, minShipDist) {
    const ship = S.ship || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
    if (
      preferred &&
      S.playGrid[preferred.y]?.[preferred.x] !== "#" &&
      Math.hypot(preferred.x + 0.5 - ship.x, preferred.y + 0.5 - ship.y) >= minShipDist
    ) {
      return { x: preferred.x + 0.5, y: preferred.y + 0.5 };
    }

    let best = null;
    let bestDist = -1;
    for (let y = 1; y < S.playGrid.length - 1; y++) {
      for (let x = 1; x < S.playGrid[0].length - 1; x++) {
        if (S.playGrid[y][x] === "#") continue;
        if (x === S.finishPos.x && y === S.finishPos.y) continue;
        const d = Math.hypot(x + 0.5 - ship.x, y + 0.5 - ship.y);
        if (d > bestDist) {
          bestDist = d;
          best = { x: x + 0.5, y: y + 0.5 };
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

  function makeFoe(pos, { isCommander = false, warp = 0 } = {}) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    const pick = dirs[Math.floor(Math.random() * dirs.length)];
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
      fireTimer: (isCommander ? 1.5 : 1.4) + Math.random() * 1.1,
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
    S.blasterFoes = plan.map((spec, idx) => {
      const pos = findSafeSpawnTile(S, spec.tile, withWarp ? 2.8 : 1.6);
      // Slightly stagger duplicate positions if a fallback picked the same tile
      const jitterX = idx > 0 && !spec.tile ? ((idx % 2) * 2 - 1) * 0.15 : 0;
      return makeFoe(
        { x: pos.x + jitterX, y: pos.y },
        { isCommander: spec.isCommander, warp: withWarp ? 0.85 : 0 }
      );
    });
    S.foesRemaining = countRemainingFoes(S);
    if (withWarp && plan.length > 0) {
      S.blasterWaveBanner = {
        text: `WAVE ${waveIdx + 1}/${S.blasterWavePlan.length}!`,
        timer: 1.55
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

  function spawnPlayerLaser(S, dirX, dirY) {
    const len = Math.hypot(dirX, dirY) || 1;
    const baseAngle = Math.atan2(dirY / len, dirX / len);
    const hasSpread = S.ship.spreadTimer > 0;
    const angles = hasSpread ? [baseAngle - 0.2, baseAngle, baseAngle + 0.2] : [baseAngle];
    const speed = hasSpread ? 14.5 : 13.8;

    for (const ang of angles) {
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      S.bullets.push({
        x: S.ship.x + nx * 0.36,
        y: S.ship.y + ny * 0.36,
        vx: nx * speed,
        vy: ny * speed,
        life: 1.45,
        powered: hasSpread || S.ship.rapidTimer > 0
      });
    }

    S.ship.muzzleFlash = 0.08;
    const baseCd = S.ship.rapidTimer > 0 ? 0.13 : hasSpread ? 0.22 : 0.26;
    S.ship.fireCd = baseCd / Math.max(0.6, S.physics.fireRate);
    sfx("laser");
  }

  global.SketchModes.blaster = {
    init(S, api, spawnedFoes) {
      S.bullets = [];
      S.foeBullets = [];
      S.blasterPowerups = [];
      S.blasterHitRings = [];
      S.blasterKillCount = 0;
      S.blasterPowerupSpawned = false;
      S.blasterElapsed = 0;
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
        wavesTotal: (S.blasterWavePlan || []).length
      };
    },

    getHeroPos(S) {
      return { x: S.ship.x, y: S.ship.y };
    },

    onDeath(S, api, respawn) {
      if (respawn) {
        S.ship.x = S.startPos.x + 0.5;
        S.ship.y = S.startPos.y + 0.5;
        S.ship.invuln = 1.5;
        S.ship.hitFlash = 0.28;
        // Clear foe shots near spawn so player cannot get spawn-trapped
        S.foeBullets = S.foeBullets.filter(
          b => Math.hypot(b.x - S.ship.x, b.y - S.ship.y) > 2.4
        );
      }
    },

    onAction() {},

    onPointerDown(S, api, info) {
      if (S.finished) return;
      const { tile, offX, offY } = info.layout;
      const gx = (info.cx - offX) / tile;
      const gy = (info.cy - offY) / tile;
      const dx = gx - S.ship.x;
      const dy = gy - S.ship.y;
      const d = Math.hypot(dx, dy) || 1;
      S.ship.faceX = dx / d;
      S.ship.faceY = dy / d;
      if (S.ship.fireCd <= 0) {
        spawnPlayerLaser(S, dx, dy);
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
          api.addPopup(spot.x, spot.y - 0.35, "⚡ POWER-UP!", "#3BA3C7");
        }
      }

      // Movement
      const mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const l = Math.hypot(mx, my);
        ship.faceX = mx / l;
        ship.faceY = my / l;
      }

      const spd = 5.1 * physics.speed;
      const hw = 0.27;
      const nx = ship.x + (mx ? (mx / Math.hypot(mx, my)) * spd * dt : 0);
      if (!api.rectHitsWall(nx, ship.y, hw, hw)) ship.x = nx;
      const ny = ship.y + (my ? (my / Math.hypot(mx, my)) * spd * dt : 0);
      if (!api.rectHitsWall(ship.x, ny, hw, hw)) ship.y = ny;

      if ((held.action || S.actionQueued) && ship.fireCd <= 0) {
        spawnPlayerLaser(S, ship.faceX, ship.faceY);
      }
      S.actionQueued = false;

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
        if (Math.hypot(ship.x - p.x, ship.y - p.y) < 0.56) {
          ship.spreadTimer = 8.0;
          sfx("boost");
          api.burst(p.x, p.y, "#3BA3C7");
          api.burst(p.x, p.y, "#F4B63D");
          api.addPopup(p.x, p.y - 0.4, "⚡ TRIPLE LASER!", "#2D8CB8");
          S.blasterHitRings.push({ x: p.x, y: p.y, r: 0.2, maxR: 1.0, life: 0.3, maxLife: 0.3, color: "#F4B63D" });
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
              maxR: f.hp <= 0 ? 0.95 : 0.58,
              life: 0.22,
              maxLife: 0.22,
              color: f.hp <= 0 ? "#F4B63D" : "#FFFFFF"
            });
            api.burst(b.x, b.y, f.hp <= 0 ? "#F4B63D" : "#DE6B7D");
            if (f.hp <= 0) {
              f.alive = false;
              S.blasterKillCount = (S.blasterKillCount || 0) + 1;
              api.shake(3.5);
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
        if (api.rectHitsWall(fnx, fny, 0.3, 0.3)) {
          const dirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ];
          const pick = dirs[Math.floor(Math.random() * dirs.length)];
          f.dirX = pick[0];
          f.dirY = pick[1];
        } else {
          f.x = fnx;
          f.y = fny;
        }

        // Charge-up telegraph before firing so shots are readable & dodgeable
        if (f.chargeTimer > 0) {
          f.chargeTimer -= dt;
          if (f.chargeTimer <= 0) {
            const dx = ship.x - f.x;
            const dy = ship.y - f.y;
            const baseAng = Math.atan2(dy, dx);
            const shotAngles = f.isCommander ? [baseAng - 0.26, baseAng + 0.26] : [baseAng];
            const shotSpd = f.isCommander ? 3.6 : 3.85;
            for (const ang of shotAngles) {
              S.foeBullets.push({
                x: f.x + Math.cos(ang) * 0.28,
                y: f.y + Math.sin(ang) * 0.28,
                vx: Math.cos(ang) * shotSpd,
                vy: Math.sin(ang) * shotSpd,
                life: 2.8,
                isCommander: f.isCommander
              });
            }
          }
        } else {
          f.fireTimer -= dt;
          if (f.fireTimer <= 0) {
            f.fireTimer = (f.isCommander ? 1.85 : 2.2) + Math.random() * 1.1;
            const d = Math.hypot(ship.x - f.x, ship.y - f.y);
            if (d < 9.5) {
              f.chargeTimer = 0.4;
            }
          }
        }

        // Body collision with ship
        const touchRad = f.isCommander ? 0.58 : 0.52;
        if (ship.invuln <= 0 && Math.hypot(ship.x - f.x, ship.y - f.y) < touchRad) {
          sfx("hurt");
          api.shake(7);
          api.flash("rgba(222, 107, 125, 0.34)");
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
        if (ship.invuln <= 0 && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.34) {
          sfx("hurt");
          api.shake(7);
          api.flash("rgba(222, 107, 125, 0.34)");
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
          sfx("win");
          api.burst(ship.x, ship.y, "#4B9F78");
          api.burst(ship.x, ship.y, "#F4B63D");
          api.triggerWin();
        }
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts) {
      // Subtle twinkling starlight & tactical arena crosshairs over the floor
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      ctx.save();
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          if (S.playGrid[y][x] === "#") continue;
          if ((x * 7 + y * 13) % 5 === 0) {
            const tw = 0.22 + 0.28 * Math.sin(ts / 450 + x * 1.7 + y * 2.3);
            ctx.fillStyle = `rgba(124, 116, 189, ${tw.toFixed(3)})`;
            const px = offX + (x + 0.28 + ((x * 3 + y) % 5) * 0.1) * tile;
            const py = offY + (y + 0.25 + ((x + y * 3) % 5) * 0.1) * tile;
            ctx.beginPath();
            ctx.arc(px, py, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;

      // Power-up crystal orbs (Triple Laser)
      (S.blasterPowerups || []).forEach(p => {
        const px = offX + p.x * tile;
        const py = offY + p.y * tile + Math.sin(ts / 220 + p.x) * 3;
        const pulse = 1 + Math.sin(ts / 180) * 0.12;
        ctx.save();
        ctx.translate(px, py);
        // Outer aura
        ctx.fillStyle = "rgba(59, 163, 199, 0.22)";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.42 * pulse, 0, Math.PI * 2);
        ctx.fill();
        // Rotating diamond crystal
        ctx.rotate(ts / 700);
        ctx.fillStyle = "#3BA3C7";
        ctx.strokeStyle = "#F4B63D";
        ctx.lineWidth = 2.4;
        const sz = tile * 0.24;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        api.drawEmoji("⚡", px, py, tile * 0.34);
      });

      // Foes (with warp-in portal, charge telegraph, hit flash, and HP pips)
      S.blasterFoes.forEach(f => {
        if (!f.alive) return;
        const fx = offX + (f.x + (f.recoilX || 0)) * tile;
        const fy = offY + (f.y + (f.recoilY || 0)) * tile;

        if (f.warpTimer > 0) {
          const progress = 1 - f.warpTimer / 0.85;
          ctx.save();
          ctx.strokeStyle = "#7C74BD";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.4 + progress * 0.6;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * (0.55 - progress * 0.18), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "rgba(124, 116, 189, 0.22)";
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.3 * progress, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }

        const baseRad = tile * (f.isCommander ? 0.38 : 0.32);

        // Telegraph ring before UFO shoots
        if (f.chargeTimer > 0) {
          const pct = f.chargeTimer / 0.4;
          ctx.save();
          ctx.strokeStyle = "#FF6B4A";
          ctx.lineWidth = 2.8;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(fx, fy, baseRad + tile * 0.28 * pct, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Foe body disc + hit flash
        ctx.save();
        ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : f.isCommander ? "#8E44AD" : colors.foeCol;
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
          ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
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
          const barY = fy - baseRad - 7;
          for (let i = 0; i < f.maxHp; i++) {
            ctx.fillStyle = i < f.hp ? "#4B9F78" : "rgba(35, 34, 43, 0.22)";
            ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 3.5);
          }
        }
      });

      // Player lasers (elongated glowing bolts)
      S.bullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const ang = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        ctx.fillStyle = b.powered ? "rgba(244, 182, 61, 0.35)" : "rgba(59, 163, 199, 0.35)";
        ctx.beginPath();
        ctx.roundRect(-9, -4.5, 18, 9, 4.5);
        ctx.fill();
        ctx.fillStyle = b.powered ? "#F4B63D" : "#3BA3C7";
        ctx.beginPath();
        ctx.roundRect(-7, -2.6, 14, 5.2, 2.6);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(-3, -1.2, 7, 2.4, 1.2);
        ctx.fill();
        ctx.restore();
      });

      // Dodgeable enemy plasma shots (high-visibility glowing orbs)
      S.foeBullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const pulse = 1 + Math.sin(ts / 90 + b.x) * 0.14;
        ctx.save();
        ctx.fillStyle = "rgba(232, 74, 95, 0.3)";
        ctx.beginPath();
        ctx.arc(bx, by, 8.5 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.isCommander ? "#D63384" : "#E84A5F";
        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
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

        // Ship backing badge
        ctx.save();
        ctx.fillStyle =
          ship.hitFlash > 0
            ? "#FFFFFF"
            : ship.spreadTimer > 0
              ? "#3BA3C7"
              : ship.rapidTimer > 0
                ? "#E5A93C"
                : colors.heroCol;
        ctx.beginPath();
        ctx.arc(sx, sy, tile * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Aim direction chevron
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(aimAng);
        ctx.fillStyle = ship.spreadTimer > 0 ? "#F4B63D" : "#291B54";
        ctx.beginPath();
        ctx.moveTo(tile * 0.48, 0);
        ctx.lineTo(tile * 0.34, -tile * 0.11);
        ctx.lineTo(tile * 0.34, tile * 0.11);
        ctx.closePath();
        ctx.fill();
        if (ship.muzzleFlash > 0) {
          ctx.fillStyle = "#FFF2B2";
          ctx.beginPath();
          ctx.arc(tile * 0.48, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Subtle upright tilt so a kid's hand-drawn hero never flips upside down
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

      // Clean top status pill (Wave + remaining foes + active power-up)
      const totalWaves = (S.blasterWavePlan || []).length;
      if (totalWaves > 0) {
        const waveNum = Math.min(totalWaves, (S.blasterWaveIndex || 0) + 1);
        const label =
          S.foesRemaining > 0
            ? `WAVE ${waveNum}/${totalWaves} · ${S.sprites.foe || "🛸"} ${S.foesRemaining} left`
            : `ALL CLEAR · ENTER ${S.sprites.goal || "🌀"}`;
        ctx.save();
        ctx.font = "700 12px 'DM Sans', sans-serif";
        const textW = ctx.measureText(label).width;
        const pillW = textW + 22;
        const pillH = 24;
        const px = 14;
        const py = 10;
        ctx.fillStyle = S.foesRemaining > 0 ? "rgba(41, 27, 84, 0.86)" : "rgba(75, 159, 120, 0.92)";
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 12);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px + 11, py + pillH / 2 + 0.5);

        if (ship.spreadTimer > 0 || ship.rapidTimer > 0) {
          const pText = ship.spreadTimer > 0 ? `⚡ TRIPLE ${Math.ceil(ship.spreadTimer)}s` : `🔥 RAPID ${Math.ceil(ship.rapidTimer)}s`;
          const pw = ctx.measureText(pText).width + 20;
          const ppx = px + pillW + 8;
          ctx.fillStyle = ship.spreadTimer > 0 ? "rgba(59, 163, 199, 0.92)" : "rgba(229, 169, 60, 0.94)";
          ctx.beginPath();
          ctx.roundRect(ppx, py, pw, pillH, 12);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(pText, ppx + 10, py + pillH / 2 + 0.5);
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
        const bw = tw + 36;
        const bh = 38;
        const bx = (S.canvas.width - bw) / 2;
        const by = (S.canvas.height - bh) / 2;
        ctx.fillStyle = "rgba(41, 27, 84, 0.88)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 19);
        ctx.fill();
        ctx.strokeStyle = "#F4B63D";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(S.blasterWaveBanner.text, S.canvas.width / 2, S.canvas.height / 2 + 1);
        ctx.restore();
      }
    }
  };
})(window);
