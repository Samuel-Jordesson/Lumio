import { useState } from 'react'
import MediaAttachment, { MediaItem, mediaUrl } from './MediaAttachment'
import MediaViewer from './MediaViewer'

interface PostMediaProps {
  /** Formato novo: arquivos em disco, referenciados por URL. */
  media?: MediaItem[]
  /** Formato legado: data URLs Base64 salvas antes do storage em disco. */
  images?: string[]
}

// Junta os dois formatos numa lista só. Posts antigos continuam funcionando
// sem precisar de migração de dados.
const combine = (media: MediaItem[] = [], images: string[] = []): MediaItem[] => [
  ...media,
  ...images.map((url, index) => ({
    url,
    kind: 'image' as const,
    mimeType: 'image/*',
    size: 0,
    name: `Imagem ${index + 1}`
  }))
]

const PostMedia: React.FC<PostMediaProps> = ({ media, images }) => {
  const [viewing, setViewing] = useState<string | null>(null)
  const items = combine(media, images)

  if (items.length === 0) return null

  // Uma mídia ocupa a largura toda; várias vão em grade de duas colunas.
  const isSingle = items.length === 1

  return (
    <>
      <div className={`mt-3 grid gap-2 ${isSingle ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {items.map((item, index) => (
          <MediaAttachment
            key={`${item.url}-${index}`}
            item={item}
            onOpenImage={setViewing}
            // Sozinho, o anexo respeita a proporção original. Em grade, imagens
            // são recortadas em altura fixa para as colunas ficarem alinhadas.
            cropToFit={!isSingle}
            className={item.kind === 'file' && !isSingle ? 'col-span-2' : ''}
          />
        ))}
      </div>

      {viewing && <MediaViewer image={mediaUrl(viewing)} onClose={() => setViewing(null)} />}
    </>
  )
}

export default PostMedia
