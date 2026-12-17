/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `real` usa el servicio local de OCR; si no responde, cae al simulado. Sin valor: simulado. */
  readonly VITE_OCR?: string
  readonly VITE_OCR_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
