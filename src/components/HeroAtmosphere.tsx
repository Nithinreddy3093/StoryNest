import React, { useEffect, useRef } from 'react';

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  ratio: number;
  rotation: number;
  vRot: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  opacity: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pulsePhase: number;
  pulseSpeed: number;
  maxAlpha: number;
}

interface ShootingStar {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  duration: number;
  nextSpawn: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export const HeroAtmosphere: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let rafId: number | null = null;
    let width = 0;
    let height = 0;
    let isMobile = window.innerWidth < 768;
    let lastTime = 0;
    let elapsed = 0;

    let petals: Petal[] = [];
    let fireflies: Firefly[] = [];
    const star: ShootingStar = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      length: 0,
      life: 0,
      duration: 0.9,
      nextSpawn: rand(5, 9),
    };

    const spawnPetal = (randomY: boolean): Petal => {
      const startMinX = isMobile ? width * 0.15 : width * 0.36;
      const startX = rand(startMinX, width + 40);
      const startY = randomY ? rand(-20, height + 20) : rand(-40, -10);
      return {
        x: startX,
        y: startY,
        vx: rand(-22, -9),
        vy: rand(11, 24),
        size: rand(isMobile ? 2.6 : 3.2, isMobile ? 5.2 : 6.5),
        ratio: rand(0.45, 0.68),
        rotation: rand(0, Math.PI * 2),
        vRot: rand(-0.7, 0.7),
        swayAmp: rand(10, 24),
        swaySpeed: rand(0.6, 1.3),
        swayPhase: rand(0, Math.PI * 2),
        opacity: rand(0.24, 0.56),
      };
    };

    const spawnFirefly = (randomY: boolean): Firefly => {
      const minX = isMobile ? width * 0.18 : width * 0.44;
      return {
        x: rand(minX, width - 8),
        y: randomY ? rand(height * 0.56, height * 0.96) : rand(height * 0.84, height * 0.99),
        vx: rand(-4.5, 4.5),
        vy: rand(-9.5, -3.5),
        radius: rand(1.4, 2.8),
        pulsePhase: rand(0, Math.PI * 2),
        pulseSpeed: rand(1.1, 2.3),
        maxAlpha: rand(0.32, 0.72),
      };
    };

    const initParticles = () => {
      const petalCount = isMobile ? 7 : 12;
      const fireflyCount = isMobile ? 8 : 14;
      petals = Array.from({ length: petalCount }, () => spawnPetal(true));
      fireflies = Array.from({ length: fireflyCount }, () => spawnFirefly(true));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      isMobile = window.innerWidth < 768;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      initParticles();
      if (reducedMotion) {
        ctx.clearRect(0, 0, width, height);
      }
    };

    const spawnShootingStar = () => {
      star.active = true;
      star.x = rand(width * 0.58, width * 0.92);
      star.y = rand(height * 0.05, height * 0.24);
      const speed = rand(280, 400);
      const angle = rand(Math.PI * 0.68, Math.PI * 0.79); // gentle down-left diagonal
      star.vx = Math.cos(angle) * speed;
      star.vy = Math.sin(angle) * speed;
      star.length = rand(75, 130);
      star.life = 0;
      star.duration = rand(0.65, 1.05);
      star.nextSpawn = rand(8, 14);
    };

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, width, height);
      elapsed += dt;

      // 1. Soft drifting blush-cream blossom petals
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;

        const swayOffset = Math.sin(elapsed * p.swaySpeed + p.swayPhase) * p.swayAmp;
        const drawX = p.x + swayOffset;
        const drawY = p.y;

        if (drawY > height + 24 || drawX < (isMobile ? -20 : width * 0.24)) {
          petals[i] = spawnPetal(false);
          continue;
        }

        // Fade softly near the left text zone and bottom seam
        const leftFade = isMobile ? 1 : Math.min(1, Math.max(0, (drawX - width * 0.3) / (width * 0.14)));
        const bottomFade = Math.min(1, Math.max(0, (height - drawY) / (height * 0.18)));
        const alpha = p.opacity * leftFade * bottomFade;
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#f6dfd7';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * p.ratio, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Warm golden fireflies rising & pulsing along bottom-right grass/valley
      for (let i = 0; i < fireflies.length; i++) {
        const f = fireflies[i];
        f.x += (f.vx + Math.sin(elapsed * 0.7 + f.pulsePhase) * 3) * dt;
        f.y += f.vy * dt;

        if (f.y < height * 0.44 || f.x < width * 0.25 || f.x > width + 16) {
          fireflies[i] = spawnFirefly(false);
          continue;
        }

        const pulse = 0.5 + 0.5 * Math.sin(elapsed * f.pulseSpeed + f.pulsePhase);
        const verticalFade = Math.min(1, Math.max(0, (f.y - height * 0.44) / (height * 0.16)));
        const bottomFade = Math.min(1, Math.max(0, (height - f.y) / (height * 0.1)));
        const alpha = f.maxAlpha * (0.28 + 0.72 * pulse) * verticalFade * bottomFade;
        if (alpha <= 0.01) continue;

        const glowRadius = f.radius * (3.6 + pulse * 1.4);
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, glowRadius);
        grad.addColorStop(0, `rgba(255, 240, 196, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.35, `rgba(223, 176, 122, ${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(223, 176, 122, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Rare delicate shooting star in the upper-right sky
      if (!star.active) {
        star.nextSpawn -= dt;
        if (star.nextSpawn <= 0 && !isMobile) {
          spawnShootingStar();
        }
      } else {
        star.life += dt;
        const progress = star.life / star.duration;
        if (progress >= 1) {
          star.active = false;
        } else {
          const headX = star.x + star.vx * star.life;
          const headY = star.y + star.vy * star.life;
          const norm = Math.hypot(star.vx, star.vy) || 1;
          const tailX = headX - (star.vx / norm) * star.length;
          const tailY = headY - (star.vy / norm) * star.length;
          const starAlpha = Math.sin(progress * Math.PI) * 0.65;

          const grad = ctx.createLinearGradient(headX, headY, tailX, tailY);
          grad.addColorStop(0, `rgba(255, 248, 231, ${starAlpha.toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(223, 198, 168, ${(starAlpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(223, 198, 168, 0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(headX, headY);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 250, 240, ${starAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(headX, headY, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = (now: number) => {
      if (reducedMotion || document.hidden) {
        rafId = null;
        return;
      }
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || reducedMotion || document.hidden) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stop();
        ctx.clearRect(0, 0, width, height);
      } else {
        start();
      }
    };

    resize();
    start();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stop();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-[2]"
    />
  );
};
