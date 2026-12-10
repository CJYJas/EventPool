import React, { useEffect, useRef } from 'react';

interface BurstDot {
  angle: number;
  distance: number;
  radius: number;
}

interface Bubble {
  x: number;
  y: number;
  size: number;
  phase: number;
  createdAt: number;
  burstDots: BurstDot[];
}

const BUBBLE_INTERVAL = 1000 / 6;
const BUBBLE_LIFETIME = 1500;
const FLOAT_DURATION = 1200;

export const BubbleCursorEffect: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      console.error('Unable to initialize the home page bubble cursor canvas.');
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let frameId: number | null = null;
    let lastBubbleAt = Number.NEGATIVE_INFINITY;
    const bubbles: Bubble[] = [];

    const resizeCanvas = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const drawBubble = (bubble: Bubble, now: number) => {
      const age = now - bubble.createdAt;
      const floatProgress = Math.min(age / FLOAT_DURATION, 1);
      const sway = Math.sin(age / 220 + bubble.phase) * 5;
      const x = bubble.x + sway;
      const y = bubble.y - floatProgress * 54;
      const burstProgress = Math.max(
        0,
        Math.min((age - FLOAT_DURATION) / (BUBBLE_LIFETIME - FLOAT_DURATION), 1)
      );

      if (age < FLOAT_DURATION + 150) {
        const expansion = Math.max(
          0,
          Math.min((age - FLOAT_DURATION) / 150, 1)
        );
        const radius = (bubble.size / 2) * (1 + expansion * 0.6);
        const alpha = age < FLOAT_DURATION ? 1 : 1 - expansion;

        context.save();
        context.globalAlpha = alpha;
        const fill = context.createRadialGradient(
          x - radius * 0.35,
          y - radius * 0.4,
          radius * 0.05,
          x,
          y,
          radius
        );
        fill.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
        fill.addColorStop(0.35, 'rgba(72, 221, 239, 0.22)');
        fill.addColorStop(1, 'rgba(0, 190, 220, 0.09)');
        context.fillStyle = fill;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = 'rgba(0, 177, 205, 0.45)';
        context.lineWidth = 1;
        context.stroke();

        context.fillStyle = 'rgba(255, 255, 255, 0.52)';
        context.beginPath();
        context.ellipse(
          x - radius * 0.32,
          y - radius * 0.38,
          radius * 0.19,
          radius * 0.1,
          -Math.PI / 4,
          0,
          Math.PI * 2
        );
        context.fill();
        context.restore();
      }

      if (age >= FLOAT_DURATION) {
        for (const dot of bubble.burstDots) {
          const travel = (bubble.size * 0.35 + dot.distance) * burstProgress;
          const dotX = x + Math.cos(dot.angle) * travel;
          const dotY = y + Math.sin(dot.angle) * travel;
          context.beginPath();
          context.fillStyle = `rgba(0, 180, 210, ${1 - burstProgress})`;
          context.arc(dotX, dotY, dot.radius, 0, Math.PI * 2);
          context.fill();
        }
      }

      return age < BUBBLE_LIFETIME;
    };

    const animate = (now: number) => {
      frameId = null;
      context.clearRect(0, 0, width, height);

      for (let index = bubbles.length - 1; index >= 0; index--) {
        if (!drawBubble(bubbles[index], now)) {
          bubbles.splice(index, 1);
        }
      }

      if (bubbles.length > 0) {
        frameId = window.requestAnimationFrame(animate);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;

      const now = performance.now();
      if (now - lastBubbleAt < BUBBLE_INTERVAL) return;
      lastBubbleAt = now;

      bubbles.push({
        x: event.clientX,
        y: event.clientY,
        size: 8 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        createdAt: now,
        burstDots: Array.from({ length: 6 }, () => ({
          angle: Math.random() * Math.PI * 2,
          distance: 8 + Math.random() * 14,
          radius: 1 + Math.random() * 1.5,
        })),
      });

      if (frameId === null) {
        frameId = window.requestAnimationFrame(animate);
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', handlePointerMove);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-30"
      aria-hidden="true"
    />
  );
};
