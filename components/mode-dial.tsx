"use client";

import type { ModeCorpus, ModeFamily, ModeVariant } from "@/lib/soundchess/modes";

type ModeDialProps = {
  corpus: ModeCorpus;
  family: ModeFamily;
  variant: ModeVariant;
  corpusOptions: ModeCorpus[];
  familyOptions: ModeFamily[];
  variantOptions: ModeVariant[];
  corpusIndex: number;
  familyIndex: number;
  variantIndex: number;
  onCorpusChange: (index: number) => void;
  onFamilyChange: (index: number) => void;
  onVariantChange: (index: number) => void;
};

type RingProps = {
  radius: number;
  strokeWidth: number;
  options: Array<{ id: string; name: string }>;
  activeIndex: number;
  onChange: (index: number) => void;
};

function polarToCartesian(
  centerX: number,
  centerY: number,
  radius: number,
  angleInDegrees: number,
) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;

  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

function arcPath(
  centerX: number,
  centerY: number,
  radius: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(centerX, centerY, radius, endAngle);
  const end = polarToCartesian(centerX, centerY, radius, startAngle);
  const arcSweep = endAngle - startAngle <= 180 ? "0" : "1";

  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${arcSweep} 0 ${end.x} ${end.y}`;
}

function Ring({
  radius,
  strokeWidth,
  options,
  activeIndex,
  onChange,
}: RingProps) {
  const center = 140;
  const sweep = 360 / options.length;
  const gap = Math.min(6, sweep * 0.18);

  return (
    <>
      {options.map((option, index) => {
        const start = index * sweep + gap / 2;
        const end = (index + 1) * sweep - gap / 2;

        return (
          <path
            key={option.id}
            d={arcPath(center, center, radius, start, end)}
            className={`dial-segment ${activeIndex === index ? "active" : ""}`}
            style={{ strokeWidth }}
            onClick={() => onChange(index)}
          >
            <title>{option.name}</title>
          </path>
        );
      })}
    </>
  );
}

export default function ModeDial({
  corpus,
  family,
  variant,
  corpusOptions,
  familyOptions,
  variantOptions,
  corpusIndex,
  familyIndex,
  variantIndex,
  onCorpusChange,
  onFamilyChange,
  onVariantChange,
}: ModeDialProps) {
  return (
    <div className="mode-dial-wrap">
      <svg className="mode-dial-svg" viewBox="0 0 280 280" role="img" aria-label="Mode selector">
        <Ring
          radius={112}
          strokeWidth={18}
          options={corpusOptions}
          activeIndex={corpusIndex}
          onChange={onCorpusChange}
        />
        <Ring
          radius={84}
          strokeWidth={16}
          options={familyOptions}
          activeIndex={familyIndex}
          onChange={onFamilyChange}
        />
        <Ring
          radius={58}
          strokeWidth={14}
          options={variantOptions}
          activeIndex={variantIndex}
          onChange={onVariantChange}
        />
        <circle cx="140" cy="140" r="36" className="dial-core" />
        <text x="140" y="129" className="dial-core-label">
          Mode
        </text>
        <text x="140" y="148" className="dial-core-value">
          {variantOptions.length}
        </text>
      </svg>

      <div className="mode-dial-readout">
        <p className="mode-dial-line">
          <span>Corpus</span>
          <strong>{corpus.name}</strong>
        </p>
        <p className="mode-dial-line">
          <span>Type</span>
          <strong>{family.name}</strong>
        </p>
        <p className="mode-dial-line">
          <span>Subtype</span>
          <strong>{variant.name}</strong>
        </p>
        <p className="mode-dial-copy">{variant.blurb}</p>
      </div>
    </div>
  );
}
