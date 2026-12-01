import { useEffect, useRef } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function QRScanner({ onScan, onError }) {
  const containerRef = useRef(null)
  const onScanRef = useRef(onScan)
  const onErrorRef = useRef(onError)
  const lastRef = useRef({ text: '', time: 0 })

  useEffect(() => {
    onScanRef.current = onScan
    onErrorRef.current = onError
  })

  useEffect(() => {
    // Elemen khusus per-mount supaya aman dari double-mount StrictMode
    const holder = document.createElement('div')
    holder.id = `qr-${Date.now()}-${Math.random().toString(36).slice(2)}`
    containerRef.current.appendChild(holder)

    const scanner = new Html5Qrcode(holder.id)
    let started = false
    let cancelled = false

    const stopScanner = () => {
      scanner
        .stop()
        .catch(() => {})
        .finally(() => {
          try {
            scanner.clear()
          } catch {
            /* abaikan */
          }
          holder.remove()
        })
    }

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (text) => {
          // Cegah hasil sama terbaca berulang dalam 2 detik
          const now = Date.now()
          if (text === lastRef.current.text && now - lastRef.current.time < 2000) return
          lastRef.current = { text, time: now }
          onScanRef.current?.(text)
        },
        () => {},
      )
      .then(() => {
        started = true
        if (cancelled) stopScanner()
      })
      .catch(() => {
        holder.remove()
        onErrorRef.current?.(
          'Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau pakai input manual.',
        )
      })

    return () => {
      cancelled = true
      if (started) stopScanner()
    }
  }, [])

  return <div ref={containerRef} className="w-full max-w-sm mx-auto overflow-hidden rounded-lg" />
}