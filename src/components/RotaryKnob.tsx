import React, { useRef, useState } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  unit?: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  onChange: (next: number) => void;
  sublabel?: string;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min = 0,
  max = 100,
  defaultValue = 50,
  unit = '',
  accentColor = '#F97316',
  size = 'md',
  disabled = false,
  onChange,
  sublabel,
}) => {
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const startValRef = useRef(value);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = (clamped - min) / Math.max(1, max - min);
  // Sweep from -135deg to +135deg
  const angle = -135 + norm * 270;

  const pxSize = size === 'sm' ? 42 : size === 'lg' ? 62 : 52;
  const r = 21;
  const cx = 28;
  const cy = 28;
  const circumference = 2 * Math.PI * r;
  const arcSpan = circumference * 0.75; // 270 deg
  const dashOffset = arcSpan * (1 - norm);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startYRef.current = e.clientY;
    startValRef.current = clamped;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragging || disabled) return;
    const dy = startYRef.current - e.clientY;
    const range = max - min;
    const sensitivity = e.shiftKey ? 420 : 140;
    const next = Math.round(startValRef.current + (dy / sensitivity) * range);
    onChange(Math.max(min, Math.min(max, next)));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    const step = e.shiftKey ? 1 : Math.max(1, Math.round((max - min) / 36));
    const next = clamped + (e.deltaY < 0 ? step : -step);
    onChange(Math.max(min, Math.min(max, next)));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const step = e.shiftKey ? 1 : 2;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(max, clamped + step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(min, clamped - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  return (
    <div className={`flex flex-col items-center select-none ${disabled ? 'opacity-45' : ''}`}>
      <button
        type="button"
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(clamped)}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onDoubleClick={() => !disabled && onChange(defaultValue)}
        style={{ width: pxSize, height: pxSize }}
        className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] cursor-ns-resize touch-none group"
        title={`${label}: ${Math.round(clamped)}${unit} (sleep omhoog/omlaag, dubbelklik om te resetten)`}
      >
        <svg viewBox="0 0 56 56" className="w-full h-full overflow-visible">
          {/* Background arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#272D38"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${arcSpan} ${circumference}`}
            transform="rotate(135 28 28)"
          />
          {/* Value arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={accentColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${arcSpan} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform="rotate(135 28 28)"
          />
          {/* Tactile encoder cap */}
          <circle
            cx={cx}
            cy={cy}
            r="16"
            fill="#1E232B"
            stroke={dragging ? accentColor : '#343B48'}
            strokeWidth="1.5"
            className="transition-colors duration-100"
          />
          <circle cx={cx} cy={cy} r="12.5" fill="#14181E" />
          {/* Position needle */}
          <g transform={`rotate(${angle} 28 28)`}>
            <line
              x1="28"
              y1="28"
              x2="28"
              y2="14.5"
              stroke={dragging ? '#FFFFFF' : accentColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </button>
      <span className="mt-1.5 text-[11px] font-medium tracking-wide text-[#CBD2DF] whitespace-nowrap leading-none">
        {label}
      </span>
      <span className="mt-0.5 font-mono text-[11px] text-[#8B94A3] leading-none">
        {sublabel ?? `${Math.round(clamped)}${unit}`}
      </span>
    </div>
  );
};
