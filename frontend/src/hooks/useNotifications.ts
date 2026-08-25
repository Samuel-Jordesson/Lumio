import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';

// A chave VAPID chega em base64url; o PushManager exige um Uint8Array.
const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);

  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);

  return bytes;
};

interface NotificationPermission {
  granted: boolean;
  denied: boolean;
  default: boolean;
}

interface NotificationData {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  data?: any;
}

export const useNotifications = () => {
  const [permission, setPermission] = useState<NotificationPermission>({
    granted: false,
    denied: false,
    default: false
  });
  const [isSupported, setIsSupported] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const { user } = useAuth();

  // Verificar suporte a notificações
  useEffect(() => {
    const checkSupport = () => {
      const supported = 'Notification' in window && 'serviceWorker' in navigator;
      setIsSupported(supported);
      
      if (supported) {
        setPermission({
          granted: Notification.permission === 'granted',
          denied: Notification.permission === 'denied',
          default: Notification.permission === 'default'
        });
      }
    };

    checkSupport();
  }, []);

  // Registrar service worker
  useEffect(() => {
    if (isSupported && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => {
          console.log('Service Worker registrado:', reg);
          setRegistration(reg);
        })
        .catch((error) => {
          console.error('Erro ao registrar Service Worker:', error);
        });
    }
  }, [isSupported]);

  // Solicitar permissão para notificações
  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      console.warn('Notificações não são suportadas neste navegador');
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      
      setPermission({
        granted,
        denied: permission === 'denied',
        default: permission === 'default'
      });

      if (granted) {
        console.log('Permissão para notificações concedida');
        // Registrar para push notifications se disponível
        await subscribeToPush();
      } else {
        console.log('Permissão para notificações negada');
      }

      return granted;
    } catch (error) {
      console.error('Erro ao solicitar permissão:', error);
      return false;
    }
  }, [isSupported]);

  // Inscrever para push notifications
  const subscribeToPush = useCallback(async () => {
    if (!registration || !user) return;

    try {
      // A chave vem do backend para não precisar duplicá-la num env do frontend
      // (e para o servidor ser a fonte única da verdade sobre o par VAPID).
      const { data } = await api.get<{ publicKey: string }>('/notifications/vapid-public-key');

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.publicKey)
      });

      await api.post('/notifications/subscribe', { subscription });
    } catch (error) {
      console.error('Erro ao inscrever para push:', error);
    }
  }, [registration, user]);

  // Enviar notificação local
  const sendNotification = useCallback((data: NotificationData) => {
    if (!permission.granted) {
      console.warn('Permissão para notificações não concedida');
      return;
    }

    const options: NotificationOptions = {
      body: data.body,
      icon: data.icon || '/Group 140.png',
      badge: '/Group 140.png',
      tag: data.tag || 'lumio-notification',
      requireInteraction: false,
      silent: false,
      // `vibrate` só vale para notificações de service worker e não está no lib.dom.
      ...{ vibrate: [200, 100, 200] },
      data: data.data || {}
    };

    new Notification(data.title, options);
  }, [permission.granted]);

  // Enviar notificação via service worker
  const sendPushNotification = useCallback((data: NotificationData) => {
    if (!registration) {
      console.warn('Service Worker não registrado');
      return;
    }

    registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || '/Group 140.png',
      badge: '/Group 140.png',
      tag: data.tag || 'lumio-notification',
      requireInteraction: false,
      silent: false,
      // `vibrate` só vale para notificações de service worker e não está no lib.dom.
      ...{ vibrate: [200, 100, 200] },
      data: data.data || {}
    });
  }, [registration]);

  // Testar notificação
  const testNotification = useCallback(() => {
    if (permission.granted) {
      sendNotification({
        title: 'Lumio - Teste',
        body: 'Esta é uma notificação de teste!',
        tag: 'test-notification'
      });
    } else {
      requestPermission();
    }
  }, [permission.granted, sendNotification, requestPermission]);

  return {
    isSupported,
    permission,
    registration,
    requestPermission,
    sendNotification,
    sendPushNotification,
    testNotification,
    subscribeToPush
  };
};
