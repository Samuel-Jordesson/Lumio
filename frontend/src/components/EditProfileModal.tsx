import { useState } from 'react'
import { X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useQueryClient } from 'react-query'
import { getImageUrl } from '../utils/imageUtils'

interface EditProfileModalProps {
  currentName: string
  currentBio?: string
  currentWebsite?: string | null
  currentCover?: string | null
  onClose: () => void
  onSuccess: () => void
}

interface ProfileForm {
  name: string
  bio?: string
  website?: string
  avatar?: FileList
  coverImage?: FileList
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({ currentName, currentBio, currentWebsite, currentCover, onClose, onSuccess }) => {
  const { updateProfile, user } = useAuth()
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ProfileForm>({
    defaultValues: {
      name: currentName,
      bio: currentBio || '',
      website: currentWebsite || ''
    }
  })
  const [preview, setPreview] = useState<string | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(currentCover ? getImageUrl(currentCover) : null)
  const [removeCover, setRemoveCover] = useState(false)

  const onSubmit = async (data: ProfileForm) => {
    try {
      const formData = new FormData()
      formData.append('name', data.name)
      formData.append('bio', data.bio || '')
      formData.append('website', data.website || '')
      const avatarFile = data.avatar?.[0]
      if (avatarFile) formData.append('avatar', avatarFile)

      const coverFile = data.coverImage?.[0]
      if (coverFile) formData.append('coverImage', coverFile)
      else if (removeCover) formData.append('removeCover', 'true')

      await updateProfile(formData as any)
      
      // Invalidar caches específicos do React Query
      if (user?.username) {
        queryClient.invalidateQueries(['profile', user.username])
        queryClient.invalidateQueries(['posts', user.username])
        queryClient.invalidateQueries('posts') // Feed global
      }
      
      toast.success('Perfil atualizado com sucesso!')
      onSuccess()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao atualizar perfil')
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-900 rounded-lg w-full max-w-lg mx-4">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Editar Perfil</h2>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full">
              <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nome</label>
                <input
                  type="text"
                  {...register('name', { required: 'Nome é obrigatório' })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
                {errors.name && <p className="text-sm text-red-600 mt-1">{errors.name.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bio</label>
                <textarea
                  rows={3}
                  {...register('bio', { maxLength: { value: 500, message: 'Máximo 500 caracteres' } })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
                {errors.bio && <p className="text-sm text-red-600 mt-1">{errors.bio.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Link</label>
                <input
                  type="text"
                  {...register('website')}
                  placeholder="seusite.com"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
                <p className="text-caption mt-1">Aparece no seu perfil. Deixe vazio para remover.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Capa</label>
                <div className="h-28 w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-100 dark:bg-gray-800 overflow-hidden mb-2">
                  {coverPreview && (
                    <img src={coverPreview} alt="Prévia da capa" className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg text-sm cursor-pointer">
                    Selecionar capa
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      {...register('coverImage', {
                        onChange: (e) => {
                          const file = e.target.files?.[0]
                          if (file) {
                            setCoverPreview(URL.createObjectURL(file))
                            setRemoveCover(false)
                          }
                        }
                      })}
                    />
                  </label>
                  {coverPreview && (
                    <button
                      type="button"
                      onClick={() => { setCoverPreview(null); setRemoveCover(true) }}
                      className="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50"
                    >
                      Remover capa
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Foto de perfil</label>
                <div className="flex items-center space-x-4">
                  <div className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    {preview ? (
                      <img src={preview} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full" />
                    )}
                  </div>
                  <label className="px-3 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg text-sm cursor-pointer">
                    Selecionar imagem
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      {...register('avatar', {
                        onChange: (e) => {
                          const file = e.target.files?.[0]
                          if (file) setPreview(URL.createObjectURL(file))
                        }
                      })}
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">Cancelar</button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 rounded-lg text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50">
                  {isSubmitting ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

export default EditProfileModal


