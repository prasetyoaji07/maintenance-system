import { useEffect, useRef, useState } from 'react'

export interface OpsiDropdown {
  nilai: string
  label: string
}

interface Props {
  opsi: OpsiDropdown[]
  nilai: string
  onPilih: (nilai: string) => void
  placeholder?: string
  ariaLabel?: string
  className?: string
}

function DropdownPilih({
  opsi,
  nilai,
  onPilih,
  placeholder = 'Pilih',
  ariaLabel,
  className = '',
}: Props) {
  const [buka, setBuka] = useState(false)
  const wadah = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!buka) return
    function klikLuar(e: PointerEvent) {
      if (wadah.current && !wadah.current.contains(e.target as Node)) {
        setBuka(false)
      }
    }
    function tekanEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setBuka(false)
    }
    document.addEventListener('pointerdown', klikLuar)
    document.addEventListener('keydown', tekanEsc)
    return () => {
      document.removeEventListener('pointerdown', klikLuar)
      document.removeEventListener('keydown', tekanEsc)
    }
  }, [buka])

  const terpilih = opsi.find((o) => o.nilai === nilai)

  return (
    <div ref={wadah} className={'relative ' + className}>
      <button
        type="button"
        onClick={() => setBuka(!buka)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={buka}
        className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-800"
      >
        <span className="truncate">{terpilih ? terpilih.label : placeholder}</span>
        <span aria-hidden="true" className="ml-2 shrink-0 text-xs text-slate-500">
          {buka ? '▲' : '▼'}
        </span>
      </button>

      {buka && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1"
        >
          {opsi.map((o) => (
            <li key={o.nilai} role="option" aria-selected={o.nilai === nilai}>
              <button
                type="button"
                onClick={() => {
                  onPilih(o.nilai)
                  setBuka(false)
                }}
                className={
                  'block w-full px-3 py-2 text-left text-sm ' +
                  (o.nilai === nilai
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-700 hover:bg-slate-100')
                }
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default DropdownPilih