const webpush = require('web-push');
const prisma = require('./prisma');

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const subject = process.env.VAPID_SUBJECT || 'mailto:contato@lumio.app';

// Push é opcional: sem chaves VAPID o app continua funcionando, apenas sem
// notificações fora da aba. Gere um par com `npx web-push generate-vapid-keys`.
const isConfigured = Boolean(publicKey && privateKey);

if (isConfigured) {
  webpush.setVapidDetails(subject, publicKey, privateKey);
} else {
  console.warn('[push] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes — push desativado.');
}

// Códigos que significam "essa subscription morreu" (usuário revogou a permissão
// ou desinstalou a PWA). Nesses casos limpamos o registro em vez de tentar de novo.
const GONE_STATUS = [404, 410];

async function sendPushNotification(userId, payload) {
  if (!isConfigured) return false;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { pushSubscription: true }
    });

    if (!user || !user.pushSubscription) return false;

    let subscription;
    try {
      subscription = JSON.parse(user.pushSubscription);
    } catch {
      await clearSubscription(userId);
      return false;
    }

    await webpush.sendNotification(subscription, JSON.stringify(payload));
    return true;
  } catch (error) {
    if (GONE_STATUS.includes(error.statusCode)) {
      await clearSubscription(userId);
      return false;
    }

    console.error(`[push] Falha ao notificar ${userId}:`, error.message);
    return false;
  }
}

async function clearSubscription(userId) {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { pushSubscription: null }
    });
  } catch (error) {
    console.error(`[push] Falha ao limpar subscription de ${userId}:`, error.message);
  }
}

module.exports = { sendPushNotification, isConfigured, publicKey };
