import React, { useRef, useEffect, useMemo, useState } from 'react';
import { formatSpeed } from '../utils/formatters';

interface NetworkChartProps {
  downloadHistory: number[]; // MB
  uploadHistory: number[]; // MB
  currentDownload: number; // KB/s
  currentUpload: number; // KB/s
  height?: number;
  live?: boolean;
}

const pointsCount = 60;

// Keep in sync with --color-down / --color-up / --color-line in index.css
const DOWN = { stroke: '#3cc7e6', fill: '60, 199, 230' };
const UP = { stroke: '#a78bfa', fill: '167, 139, 250' };
const GRID = '#2e3450';

export const NetworkChart: React.FC<NetworkChartProps> = React.memo(
  ({ downloadHistory, uploadHistory, currentDownload, currentUpload, height = 130, live = false }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [width, setWidth] = useState(0);

    // Redraw on container resize (the canvas has a fixed pixel buffer).
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const ro = new ResizeObserver(entries => {
        const w = Math.floor(entries[0]?.contentRect.width || 0);
        setWidth(prev => (prev === w ? prev : w));
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const { uploadPoints, downloadPoints, maxY } = useMemo(() => {
      const ups = [...(uploadHistory || [])];
      const downs = [...(downloadHistory || [])];

      while (ups.length < pointsCount) ups.unshift(0);
      while (downs.length < pointsCount) downs.unshift(0);

      const upKBs = ups.slice(-pointsCount).map(v => v * 1024);
      const downKBs = downs.slice(-pointsCount).map(v => v * 1024);

      const maxVal = Math.max(...upKBs, ...downKBs, currentUpload, currentDownload, 10);

      return { uploadPoints: upKBs, downloadPoints: downKBs, maxY: maxVal * 1.15 };
    }, [uploadHistory, downloadHistory, currentUpload, currentDownload]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || width <= 0) return;
      if (document.hidden) return;

      const w = Math.max(width, 120);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${height}px`;
      }

      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const chartHeight = height - 2;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, height);

      // Grid
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      [0.25, 0.5, 0.75].forEach(f => {
        const y = Math.round(chartHeight * f) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      const drawCurve = (data: number[]) => {
        const step = w / (data.length - 1);
        const coords = data.map((val, idx) => [
          idx * step,
          Math.max(2, Math.min(chartHeight, chartHeight - (val / maxY) * chartHeight)),
        ]);
        ctx.moveTo(coords[0][0], coords[0][1]);
        for (let i = 0; i < coords.length - 1; i++) {
          const xm = (coords[i][0] + coords[i + 1][0]) / 2;
          const ym = (coords[i][1] + coords[i + 1][1]) / 2;
          ctx.quadraticCurveTo(coords[i][0], coords[i][1], xm, ym);
        }
        ctx.lineTo(coords[coords.length - 1][0], coords[coords.length - 1][1]);
      };

      const series = (data: number[], color: { stroke: string; fill: string }) => {
        const grad = ctx.createLinearGradient(0, 0, 0, chartHeight);
        grad.addColorStop(0, `rgba(${color.fill}, 0.28)`);
        grad.addColorStop(1, `rgba(${color.fill}, 0)`);
        ctx.beginPath();
        drawCurve(data);
        ctx.lineTo(w, chartHeight);
        ctx.lineTo(0, chartHeight);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        drawCurve(data);
        ctx.strokeStyle = color.stroke;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      };

      series(downloadPoints, DOWN);
      series(uploadPoints, UP);

      ctx.restore();
    }, [uploadPoints, downloadPoints, maxY, height, width]);

    return (
      <div className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mb-3">
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-down" />
              <span className="text-fg-muted">Down</span>
              <span className="font-mono tabular text-fg">{formatSpeed(currentDownload)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-up" />
              <span className="text-fg-muted">Up</span>
              <span className="font-mono tabular text-fg">{formatSpeed(currentUpload)}</span>
            </div>
          </div>
          <div className="text-[11px] font-mono tabular text-fg-subtle">scale {formatSpeed(maxY)}</div>
        </div>

        <div ref={containerRef} className="relative w-full overflow-hidden" style={{ height }}>
          <canvas ref={canvasRef} className="block" />
          {!live && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[11px] text-fg-subtle bg-raised/80 px-2 py-1 rounded-md border border-line">
                Live graph appears while this profile is connected
              </span>
            </div>
          )}
        </div>
      </div>
    );
  },
);
