const PATHS = {
  back: 'M19 12H5M12 19l-7-7 7-7',
  reset: 'M3 3v5h5M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',
  copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  check: 'M20 6 9 17l-5-5',
  cross: 'M18 6 6 18M6 6l12 12',
}

/** Stands in for a word (`.bar-word`) in the top bar on a phone. Hidden anywhere wider. */
export function Icon({name}: {name: keyof typeof PATHS}) {
  return (
    <svg aria-hidden className="bar-icon" data-icon={name} viewBox="0 0 24 24">
      <path d={PATHS[name]} />
    </svg>
  )
}
