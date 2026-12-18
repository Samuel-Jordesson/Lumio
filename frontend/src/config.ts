// Endereço do backend.
// - VITE_API_URL vazio (build da Vercel): backend no mesmo endereço do site.
// - VITE_API_URL ausente (desenvolvimento): backend local na porta 5000.
export const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? 'http://localhost:5000'

// Tempo real (Socket.io). Na Vercel não existe, então fica desligado e as
// telas buscam novidades de tempos em tempos.
export const REALTIME_ENABLED = import.meta.env.VITE_REALTIME !== 'false'

// De quanto em quanto tempo buscar novidades quando não há tempo real.
export const POLL_MS = 4000
