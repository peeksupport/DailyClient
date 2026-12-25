/** La estrella de DailyClient en vector (nítida a cualquier tamaño). */
export function Star({ className }: { className?: string }) {
  const q = 'M391 215H394V330C394 370 372 387 330 387H197V384C300 374 368 320 391 215Z'
  return (
    <svg className={className} viewBox="190 208 420 376" fill="currentColor" aria-hidden="true">
      <path d={q} /><path d={q} transform="translate(800 0) scale(-1 1)" /><path d={q} transform="translate(0 784) scale(1 -1)" /><path d={q} transform="translate(800 784) scale(-1 -1)" />
    </svg>
  )
}
