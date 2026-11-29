import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Document, Page } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { cn } from '../../lib/cn'
import { ErrorState } from '../ErrorState'
import { Button, Skeleton } from '../ui'
import './pdfWorker'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 3
const ZOOM_STEP = 0.25

interface PdfViewerProps {
  /** PDF bytes. A copy is passed to pdf.js (it transfers the buffer to its worker). */
  data: Uint8Array
  title: string
  /** Called when the document fails to load (e.g. to fetch a fresh copy). */
  onRetry?: () => void
}

/** Single-page PDF viewer: page navigation, zoom, fit-to-width and fullscreen. */
export function PdfViewer({ data, title, onRetry }: PdfViewerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const [numPages, setNumPages] = useState(0)
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [zoom, setZoom] = useState(1)
  const [areaWidth, setAreaWidth] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const fullscreenSupported = typeof document !== 'undefined' && !!document.fullscreenEnabled

  const file = useMemo(() => ({ data: data.slice() }), [data])

  // Track available width for fit-to-width rendering.
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setAreaWidth(Math.floor(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === rootRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const goTo = useCallback(
    (p: number) => {
      if (!numPages) return
      const next = Math.min(Math.max(1, p), numPages)
      setPage(next)
      setPageInput(String(next))
      areaRef.current?.scrollTo({ top: 0 })
    },
    [numPages],
  )

  const zoomBy = (delta: number) =>
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + delta) * 100) / 100)))

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await rootRef.current?.requestFullscreen()
    } catch {
      /* the browser refused (e.g. not triggered by a user gesture) */
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault()
      goTo(page + 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault()
      goTo(page - 1)
    } else if (e.key === '+' || e.key === '=') {
      zoomBy(ZOOM_STEP)
    } else if (e.key === '-') {
      zoomBy(-ZOOM_STEP)
    }
  }

  const pageWidth = areaWidth > 0 ? Math.max(200, Math.floor((areaWidth - 16) * zoom)) : undefined

  return (
    <div
      ref={rootRef}
      onKeyDown={onKeyDown}
      className={cn(
        'flex flex-col overflow-hidden rounded-card border border-border bg-surface',
        isFullscreen ? 'h-dvh rounded-none' : 'h-[75dvh] min-h-[420px]',
      )}
      role="region"
      aria-label={`PDF viewer: ${title}`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-2 py-1.5">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            onClick={() => goTo(page - 1)}
            disabled={page <= 1 || !numPages}
            aria-label="Previous page"
            leftIcon={<ChevronLeft className="size-5" aria-hidden="true" />}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number(pageInput)
              if (Number.isFinite(n)) goTo(Math.round(n))
              else setPageInput(String(page))
            }}
            className="flex items-center gap-1 text-sm text-fg-muted"
          >
            <label htmlFor="pdf-page-input" className="sr-only">
              Page number
            </label>
            <input
              id="pdf-page-input"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
              onBlur={() => setPageInput(String(page))}
              disabled={!numPages}
              className="h-10 w-12 rounded-control border border-border-strong bg-surface text-center text-base text-fg focus:border-primary-500 focus:outline-2 focus:outline-primary-200"
            />
            <span aria-live="polite">of {numPages || '–'}</span>
          </form>
          <Button
            variant="ghost"
            onClick={() => goTo(page + 1)}
            disabled={page >= numPages || !numPages}
            aria-label="Next page"
            leftIcon={<ChevronRight className="size-5" aria-hidden="true" />}
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            onClick={() => zoomBy(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            leftIcon={<ZoomOut className="size-5" aria-hidden="true" />}
          />
          <span className="w-12 text-center text-sm text-fg-muted tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            onClick={() => zoomBy(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            leftIcon={<ZoomIn className="size-5" aria-hidden="true" />}
          />
          <Button
            variant="ghost"
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
            aria-label="Fit to width"
            title="Fit to width"
            leftIcon={<MoveHorizontal className="size-5" aria-hidden="true" />}
          />
          {fullscreenSupported && (
            <Button
              variant="ghost"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-pressed={isFullscreen}
              leftIcon={
                isFullscreen ? (
                  <Minimize className="size-5" aria-hidden="true" />
                ) : (
                  <Maximize className="size-5" aria-hidden="true" />
                )
              }
            />
          )}
        </div>
      </div>

      {/* Page area */}
      <div ref={areaRef} tabIndex={0} className="focus-ring flex-1 overflow-auto bg-surface-sunken p-2" aria-label="Document page">
        {loadError ? (
          <div className="mx-auto max-w-lg p-4">
            <ErrorState message={loadError} onRetry={onRetry} />
          </div>
        ) : (
          <Document
            // react-pdf 11 suspends by default and caches by `file` identity. A
            // suspended first mount discards this component's state, recreating
            // `file` and looping forever. Use effect-based loading instead.
            suspense={false}
            file={file}
            onLoadSuccess={({ numPages: n }) => {
              setNumPages(n)
              setLoadError(null)
            }}
            onLoadError={() => setLoadError('This PDF could not be opened. It may be damaged or unsupported.')}
            loading={<ViewerSkeleton label="Opening PDF…" />}
            error={<span />}
            className="flex justify-center"
          >
            {numPages > 0 && pageWidth && (
              <Page
                key={page}
                suspense={false}
                pageNumber={page}
                width={pageWidth}
                loading={<ViewerSkeleton label={`Rendering page ${page}…`} />}
                className="shadow-raised"
              />
            )}
          </Document>
        )}
      </div>
    </div>
  )
}

function ViewerSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 p-2">
      <span className="sr-only" role="status">
        {label}
      </span>
      <Skeleton className="aspect-[1/1.3] w-full bg-surface" />
    </div>
  )
}
