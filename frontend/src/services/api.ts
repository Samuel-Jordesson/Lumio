import axios from 'axios'

// Configuração da API para desenvolvimento e produção
import { API_ORIGIN } from '../config'

const baseURL = API_ORIGIN

export const api = axios.create({
  baseURL: `${baseURL}/api`,
  timeout: 10000,
})

// Interceptor para adicionar token em todas as requisições
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Interceptor para tratar erros de resposta
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
