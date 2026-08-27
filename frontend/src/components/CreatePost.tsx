import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { X, Paperclip, FileText, Link as LinkIcon } from 'lucide-react'
import { api } from '../services/api'
import toast from 'react-hot-toast'
import { useQueryClient } from 'react-query'
import useIsMobile from '../hooks/useIsMobile'
import { splitLinks } from '../lib/links'

interface CreatePostProps {
  onClose: () => void
  onSuccess: () => void
}

interface PostForm {
  content: string
}

const MAX_IMAGES = 10

const CreatePost: React.FC<CreatePostProps> = ({ onClose, onSuccess }) => {
  const [images, setImages] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<PostForm>()

  // Links reconhecidos no que está sendo escrito, para avisar antes de publicar
  // que aquilo vai virar um link clicável.
  const detectedLinks = splitLinks(watch('content') || '').filter((part) => part.type === 'link')
  const queryClient = useQueryClient()
  const isMobile = useIsMobile()

  // As prévias são object URLs e precisam ser liberadas. Antes o src era gerado
  // direto no JSX, o que criava uma URL nova a cada render e nunca soltava
  // nenhuma delas — vazamento de memória enquanto a modal ficasse aberta.
  useEffect(() => {
    // Só imagem tem miniatura; os outros tipos aparecem pelo nome.
    const urls = images.map((file) =>
      file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
    )
    setPreviews(urls)

    return () => urls.forEach((url) => url && URL.revokeObjectURL(url))
  }, [images])

  // Fecha com Esc e trava a rolagem do fundo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])

    if (images.length + files.length > MAX_IMAGES) {
      toast.error(`Máximo de ${MAX_IMAGES} arquivos por post`)
      return
    }

    setImages((prev) => [...prev, ...files])
    event.target.value = ''
  }

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index))
  }

  const onSubmit = async (data: PostForm) => {
    if (!data.content.trim() && images.length === 0) {
      toast.error('Escreva algo ou anexe um arquivo')
      return
    }

    setIsSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('content', data.content)
      images.forEach((file) => formData.append('media', file))

      await api.post('/posts', formData)

      toast.success('Post publicado!')
      reset()
      setImages([])
      queryClient.invalidateQueries('posts')
      onSuccess()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao criar post')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white dark:bg-gray-900 rounded-xl w-full overflow-y-auto ${
          isMobile ? 'max-h-[95vh]' : 'max-w-xl max-h-[90vh]'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
          <h2 className="text-heading-xs text-gray-900 dark:text-gray-100">Novo post</h2>
          <button
            onClick={onClose}
            title="Fechar"
            aria-label="Fechar"
            className="p-1 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="px-4 py-4">
          <textarea
            {...register('content', { maxLength: { value: 500, message: 'Máximo 500 caracteres' } })}
            placeholder="O que você está pensando?"
            rows={4}
            autoFocus
            className="w-full px-3 py-2 text-body-md bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl resize-none placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500"
          />
          {errors.content && (
            <p className="mt-1 text-body-sm text-red-600">{errors.content.message}</p>
          )}

          {detectedLinks.length > 0 && (
            <div className="mt-2 flex items-start gap-2 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800">
              <LinkIcon className="w-4 h-4 shrink-0 mt-0.5 text-gray-500 dark:text-gray-400" />
              <div className="min-w-0">
                <p className="text-caption">
                  {detectedLinks.length === 1
                    ? 'Link detectado, vai virar clicável:'
                    : `${detectedLinks.length} links detectados, vão virar clicáveis:`}
                </p>
                {detectedLinks.slice(0, 3).map((link, index) => (
                  <p
                    key={index}
                    className="text-body-sm text-primary-600 dark:text-primary-400 truncate"
                  >
                    {link.value}
                  </p>
                ))}
              </div>
            </div>
          )}

          {previews.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {previews.map((preview, index) => (
                <div key={`${images[index]?.name}-${index}`} className="relative">
                  {preview ? (
                    <img
                      src={preview}
                      alt={`Prévia ${index + 1}`}
                      className="w-full h-24 object-cover rounded-xl border border-gray-200 dark:border-gray-800"
                    />
                  ) : (
                    <div className="w-full h-24 flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 px-2">
                      <FileText className="w-5 h-5 text-gray-400 dark:text-gray-500" />
                      <span className="text-caption truncate w-full text-center">
                        {images[index]?.name}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    title="Remover imagem"
                    aria-label="Remover imagem"
                    className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400 hover:text-red-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-200 dark:border-gray-800">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl text-body-sm text-gray-600 dark:text-gray-400 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800">
              <input
                type="file"
                multiple
                accept="image/*,video/*,audio/*,.pdf,.zip,.txt,.csv,.doc,.docx,.xls,.xlsx"
                onChange={handleUpload}
                className="hidden"
              />
              <Paperclip className="w-5 h-5" />
              <span>Anexar</span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Publicando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreatePost
