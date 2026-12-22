"use client";

import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";

export interface SignaturePadHandle {
  /** PNG data URL, or null if nothing was drawn */
  toDataURL: () => string | null;
  clear: () => void;
}

/** Finger / mouse signature box. Works with touch, pen and mouse. */
const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (hasInk: boolean) => void }>(function SignaturePad(
  { onChange },
  ref
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  // Match the canvas pixels to its on-screen size (sharp on retina phones)
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let lastWidth = -1;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const { width, height } = c.getBoundingClientRect();
      // Phones fire "resize" when the address bar hides on scroll or the keyboard opens.
      // Only a real width change (rotating the phone) needs a fresh canvas — otherwise keep the signature.
      if (Math.abs(width - lastWidth) < 1) return;
      lastWidth = width;
      c.width = Math.round(width * ratio);
      c.height = Math.round(height * ratio);
      const ctx = c.getContext("2d")!;
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
      setHasInk(false);
      onChange?.(false);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    canvas.current?.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = point(e);
    const ctx = canvas.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    if (!hasInk) {
      setHasInk(true);
      onChange?.(true);
    }
  };

  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    e.preventDefault();
    const p = point(e);
    const ctx = canvas.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const up = () => {
    drawing.current = false;
    last.current = null;
  };

  const clear = () => {
    const c = canvas.current;
    if (!c) return;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
    onChange?.(false);
  };

  useImperativeHandle(ref, () => ({
    toDataURL: () => (hasInk && canvas.current ? canvas.current.toDataURL("image/png") : null),
    clear,
  }));

  return (
    <div className="relative">
      <canvas
        ref={canvas}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
        className="w-full h-44 bg-white rounded-xl border-2 border-dashed border-slate-300 touch-none cursor-crosshair"
      />
      {!hasInk && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-300 text-sm font-medium">
          Customer signs here
        </span>
      )}
      <div className="absolute left-6 right-6 bottom-8 border-b border-slate-200 pointer-events-none" />
      {hasInk && (
        <button type="button" onClick={clear} className="absolute top-2 right-2 text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg">
          Clear
        </button>
      )}
    </div>
  );
});

export default SignaturePad;
