import React, { useRef, useState } from 'react';
import { Brush, Eraser, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { Avatar } from './Avatar';

interface AvatarSketchPadProps {
  name: string;
  avatar?: string;
  onChangeAvatar: (nextAvatar?: string) => void;
}

const PEN_COLORS = ['#7D95FF', '#34D399', '#F472B6', '#FBBF24', '#F8FAFC'];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (size - w) / 2;
        const dy = (size - h) / 2;
        ctx.drawImage(img, dx, dy, w, h);
        resolve(canvas.toDataURL('image/webp', 0.82));
      };
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const AvatarSketchPad: React.FC<AvatarSketchPadProps> = ({
  name,
  avatar,
  onChangeAvatar,
}) => {
  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [drawing, setDrawing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select an image file.');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onChangeAvatar(dataUrl);
      setDrawMode(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const getCoords = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = getCoords(ev);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setDrawing(true);
  };

  const handlePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(ev);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#0E1116';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const applyDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChangeAvatar(canvas.toDataURL('image/png'));
    setDrawMode(false);
  };

  const openDrawMode = () => {
    setDrawMode(true);
    window.requestAnimationFrame(() => {
      clearCanvas();
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <Avatar name={name || 'Peer'} src={avatar} size="xl" />

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#7D95FF]" />
            <span>Upload Picture</span>
          </button>

          <button
            type="button"
            onClick={() => (drawMode ? setDrawMode(false) : openDrawMode())}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              drawMode
                ? 'bg-[#4F6DF5] text-white'
                : 'bg-[#1E232E] hover:bg-white/[0.1] text-slate-200'
            }`}
          >
            <Brush className="w-3.5 h-3.5" />
            <span>{drawMode ? 'Close Sketchpad' : 'Draw Sketch'}</span>
          </button>

          {avatar && (
            <button
              type="button"
              onClick={() => onChangeAvatar(undefined)}
              className="px-3 py-1.5 rounded-lg bg-[#1E232E] hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Use Auto Doodle</span>
            </button>
          )}
        </div>
      </div>

      {!avatar && !drawMode && (
        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#7D95FF] shrink-0" />
          <span>Using a drawn doodle by default — uploading or drawing a picture is optional.</span>
        </div>
      )}

      {uploadError && <div className="text-xs text-rose-400">{uploadError}</div>}

      {drawMode && (
        <div className="p-3 rounded-xl bg-[#0E1116] border border-white/[0.08] flex flex-col sm:flex-row items-center gap-4">
          <canvas
            ref={canvasRef}
            width={160}
            height={160}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-32 h-32 rounded-full border border-white/[0.15] cursor-crosshair touch-none shrink-0 bg-[#0E1116]"
          />
          <div className="flex-1 space-y-3 w-full">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Ink:</span>
              {PEN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Select ink color ${c}`}
                  onClick={() => setPenColor(c)}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    penColor === c ? 'scale-110 border-white' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={clearCanvas}
                className="px-3 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] text-xs text-slate-300 flex items-center gap-1"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={applyDrawing}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Apply Sketch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
