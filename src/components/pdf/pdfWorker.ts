import { pdfjs } from 'react-pdf'

// Served as a static file from public/pdfjs (copied from pdfjs-dist by
// scripts/copy-pdf-worker.mjs before dev/build). The version query keeps the
// browser cache in step with the installed pdf.js version.
pdfjs.GlobalWorkerOptions.workerSrc = `/pdfjs/pdf.worker.min.mjs?v=${pdfjs.version}`
