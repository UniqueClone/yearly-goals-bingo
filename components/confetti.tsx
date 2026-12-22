"use client";

import { useEffect, useRef } from "react";

const COLOURS = ["--accent", "--primary", "--cell-win", "--danger", "--focus"];
const PIECES = 110;
const LIFE_MS = 3200;

/** One burst of confetti over the whole screen. Draws nothing with reduced motion. */
export function Confetti() {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const { innerWidth: width, innerHeight: height } = window;
        const scale = Math.min(window.devicePixelRatio, 2);
        canvas.width = width * scale;
        canvas.height = height * scale;
        ctx.scale(scale, scale);

        const styles = getComputedStyle(document.documentElement);
        const colours = COLOURS.map((name) => styles.getPropertyValue(name));
        const between = (min: number, max: number) => min + Math.random() * (max - min);
        // Two cannons, from the bottom corners towards the middle.
        const pieces = Array.from({ length: PIECES }, (_, i) => {
            const left = i % 2 === 0;
            return {
                x: left ? 0 : width,
                y: height * 0.85,
                vx: between(0.15, 0.95) * width * (left ? 1 : -1),
                vy: -between(0.8, 1.7) * height,
                size: between(6, 11),
                spin: between(-9, 9),
                colour: colours[i % colours.length],
            };
        });

        let frame = 0;
        const start = performance.now();
        const draw = (now: number) => {
            const t = (now - start) / 1000;
            ctx.clearRect(0, 0, width, height);
            if (now - start > LIFE_MS) return;
            ctx.globalAlpha = Math.min(1, (LIFE_MS - (now - start)) / 700);
            const drag = (1 - Math.exp(-1.6 * t)) / 1.6;
            for (const p of pieces) {
                ctx.save();
                ctx.translate(p.x + p.vx * drag, p.y + p.vy * drag + 0.32 * height * t * t);
                ctx.rotate(p.spin * t);
                ctx.scale(1, Math.cos(p.spin * t * 1.4)); // tumbling
                ctx.fillStyle = p.colour;
                ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                ctx.restore();
            }
            frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, []);

    return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 size-full" />;
}
