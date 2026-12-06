import { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

const STEPS = [100, 150, 200, 300];

/** Pages shown as images: normal scrolling and pinch zoom work on phones, unlike an embedded PDF viewer. */
export function PdfPages({ pages }: { pages: string[] }) {
  const [step, setStep] = useState(0);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-end gap-2">
        <button className="btn-secondary px-3" aria-label="Zoom out" disabled={step === 0} onClick={() => setStep(step - 1)}><ZoomOut size={16} /></button>
        <span className="w-12 text-center text-sm tabular-nums">{STEPS[step]}%</span>
        <button className="btn-secondary px-3" aria-label="Zoom in" disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)}><ZoomIn size={16} /></button>
      </div>
      <div className="max-h-[75vh] overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-100 p-2" style={{ touchAction: "pan-x pan-y pinch-zoom" }}>
        <div className="mx-auto space-y-3" style={{ width: `${STEPS[step]}%`, maxWidth: `${STEPS[step] * 8}px` }}>
          {pages.map((src, i) => <img key={i} src={src} alt={`Resume page ${i + 1}`} className="block w-full bg-white shadow" />)}
        </div>
      </div>
    </div>
  );
}
