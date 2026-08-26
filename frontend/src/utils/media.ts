export interface AcquiredMedia {
  stream: MediaStream
  hasAudio: boolean
  hasVideo: boolean
}

/**
 * Obtém microfone e câmera com degradação progressiva.
 *
 * Pedir `{ audio: true, video: true }` de uma vez é tudo-ou-nada: em um
 * computador com câmera mas sem microfone (ou o contrário), o pedido inteiro
 * falha e a pessoa fica sem nenhuma mídia — mesmo tendo um dos dois funcionando.
 *
 * Aqui tentamos o ideal primeiro e vamos abrindo mão do que não existe, para
 * aproveitar o que a máquina tem.
 */
export async function acquireMedia(wantVideo: boolean): Promise<AcquiredMedia | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null

  const videoConstraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 }
  }

  // Da combinação ideal até cada dispositivo isolado.
  const attempts: MediaStreamConstraints[] = wantVideo
    ? [
        { audio: true, video: videoConstraints },
        { audio: false, video: videoConstraints }, // só câmera (sem microfone)
        { audio: true, video: false } // só microfone (sem câmera)
      ]
    : [{ audio: true, video: false }]

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      return {
        stream,
        hasAudio: stream.getAudioTracks().length > 0,
        hasVideo: stream.getVideoTracks().length > 0
      }
    } catch (error: any) {
      // Permissão negada vale para todas as tentativas seguintes — insistir só
      // geraria mais pedidos recusados.
      if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
        throw error
      }
    }
  }

  return null
}

/** Descreve o que foi obtido, para avisar a pessoa do que ficou de fora. */
export function describeMedia(media: AcquiredMedia | null, wantedVideo: boolean): string | null {
  if (!media) return 'Sem microfone/câmera: você vai ouvir, mas não será ouvido.'
  if (!media.hasAudio) return 'Sem microfone: você será visto, mas não ouvido.'
  if (wantedVideo && !media.hasVideo) return 'Câmera indisponível. Seguindo só com voz.'
  return null
}
