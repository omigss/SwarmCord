import React, { useRef, useState } from 'react';
import { ImagePlus, Palette, RotateCcw } from 'lucide-react';
import { BANNER_PRESETS, validateBannerValue } from '../domain/avatar';
import { BannerBackdrop } from './BannerBackdrop';

interface BannerPickerProps {
  banner?: string;
  disabled?: boolean;
  label?: string;
  onChangeBanner: (nextBanner?: string) => void;
}

function compressBannerImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const targetW = 480;
        const targetH = 160;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (targetW - w) / 2;
        const dy = (targetH - h) / 2;
        ctx.drawImage(img, dx, dy, w, h);
        const dataUrl = canvas.toDataURL('image/webp', 0.8);
        if (dataUrl.length > 195000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Could not decode selected banner image.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const BannerPicker: React.FC<BannerPickerProps> = ({
  banner,
  disabled = false,
  label = 'Custom Banner',
  onChangeBanner,
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const validBanner = validateBannerValue(banner);
  const customHex = validBanner && /^#[0-9a-fA-F]{6}$/.test(validBanner) ? validBanner : '#4F6DF5';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose an image file for your banner.');
      return;
    }
    try {
      const dataUrl = await compressBannerImage(file);
      onChangeBanner(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Banner upload failed.');
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        {validBanner && !disabled && (
          <button
            type="button"
            onClick={() => onChangeBanner(undefined)}
            className="text-[11px] font-medium text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Preview Strip */}
      <div className="relative h-20 w-full rounded-xl overflow-hidden border border-white/[0.09] bg-[#0E1116]">
        <BannerBackdrop banner={validBanner} alt={`${label} preview`} className="w-full h-full" />
        <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-gradient-to-t from-black/70 to-transparent flex items-center justify-between text-[11px] text-slate-200">
          <span>{validBanner ? 'Custom banner active' : 'Default dark backdrop'}</span>
        </div>
      </div>

      {/* Controls: Presets + Color + Image Upload */}
      <div className="flex flex-wrap items-center gap-2">
        {BANNER_PRESETS.map((preset) => {
          const active = validBanner === preset.value;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onChangeBanner(preset.value)}
              aria-label={`Select ${preset.label} banner preset`}
              title={preset.label}
              className={`w-7 h-7 rounded-lg border-2 transition-transform disabled:opacity-40 ${
                active ? 'border-white scale-105' : 'border-white/[0.12] hover:border-white/40'
              }`}
              style={{ background: preset.value }}
            />
          );
        })}

        <label
          className={`px-2.5 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer ${
            disabled ? 'opacity-40 pointer-events-none' : ''
          }`}
        >
          <Palette className="w-3.5 h-3.5 text-[#7D95FF]" />
          <span>Color</span>
          <input
            type="color"
            disabled={disabled}
            value={customHex}
            onChange={(e) => onChangeBanner(e.target.value)}
            aria-label="Pick custom banner color"
            className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
          />
        </label>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          disabled={disabled}
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          className="px-2.5 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
          <span>Upload Banner</span>
        </button>
      </div>

      {uploadError && <div className="text-xs text-rose-400">{uploadError}</div>}
    </div>
  );
};
