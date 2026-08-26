import { useState } from 'react';
import { useNotifications } from '../hooks/useNotifications';
import { Bell, BellOff, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';

// Painel de notificações. Antes era uma modal própria aberta por um segundo
// sino no header; agora é só o conteúdo, renderizado como uma seção dentro
// da página de Configurações.
const NotificationSettings = () => {
  const {
    isSupported,
    permission,
    requestPermission,
    testNotification,
    subscribeToPush
  } = useNotifications();

  const [isLoading, setIsLoading] = useState(false);

  const handleRequestPermission = async () => {
    setIsLoading(true);
    try {
      const granted = await requestPermission();
      if (granted) {
        toast.success('Notificações ativadas com sucesso!');
        await subscribeToPush();
      } else {
        toast.error('Permissão para notificações negada');
      }
    } catch (error) {
      toast.error('Erro ao ativar notificações');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestNotification = () => {
    testNotification();
    toast.success('Notificação de teste enviada!');
  };

  if (!isSupported) {
    return (
      <div className="text-center py-8">
        <BellOff className="w-12 h-12 text-gray-400 dark:text-gray-500 mx-auto mb-2" />
        <p className="text-gray-600 dark:text-gray-400">Seu navegador não suporta notificações</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Status da permissão */}
      <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <span className="font-medium">Status</span>
        <div className="flex items-center gap-2">
          {permission.granted ? (
            <>
              <Check className="w-4 h-4 text-green-500" />
              <span className="text-green-600">Ativado</span>
            </>
          ) : permission.denied ? (
            <>
              <X className="w-4 h-4 text-red-500" />
              <span className="text-red-600">Negado</span>
            </>
          ) : (
            <span className="text-yellow-600">Não solicitado</span>
          )}
        </div>
      </div>

      {!permission.granted && (
        <button
          onClick={handleRequestPermission}
          disabled={isLoading}
          className="w-full bg-primary-600 text-white py-2 px-4 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {isLoading ? 'Ativando...' : 'Ativar notificações'}
        </button>
      )}

      {permission.granted && (
        <button
          onClick={handleTestNotification}
          className="w-full bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 py-2 px-4 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center gap-2"
        >
          <Bell className="w-4 h-4" />
          Enviar notificação de teste
        </button>
      )}

      {permission.denied && (
        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-sm text-yellow-800">
            <strong>Permissão negada:</strong> para ativar, acesse as configurações
            do seu navegador e permita notificações para este site.
          </p>
        </div>
      )}

      <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2 pt-2">
        <p>
          <strong>Mensagens:</strong> receba um alerta quando alguém te enviar uma mensagem.
        </p>
        <p>
          <strong>Celular:</strong> funciona mesmo sem instalar o app.
        </p>
        <p>
          <strong>Computador:</strong> notificações na barra de tarefas.
        </p>
      </div>
    </div>
  );
};

export default NotificationSettings;
