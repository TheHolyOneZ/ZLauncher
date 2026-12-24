const PATHS = [
  "M208 448L352 300C385 268 410 258 450 258L640 260C780 262 870 205 972 120L680 405L490 405C445 405 420 418 405 448Z",
  "M888 260L947 260L947 412L352 1003L274 1003L274 866Z",
  "M270 1138L565 855L755 853C790 853 805 838 820 818L1022 818L875 962C845 992 815 1003 770 1003L590 1003C470 1003 370 1060 270 1138Z",
];

export function Mark({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="150 100 930 1060" width={size} height={size} className={className} aria-hidden="true">
      <path d={PATHS[0]} fill="var(--ink-2)" />
      <path d={PATHS[1]} fill="var(--ink)" />
      <path d={PATHS[2]} fill="var(--ink-2)" />
    </svg>
  );
}
