import { getToken, onMessage } from 'firebase/messaging';
import { getFirebaseMessaging } from './firebase';

export const requestPushPermissionAndToken = async () => {
  if (!('Notification' in window)) {
    throw new Error('Notifications are not supported in this browser.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission not granted.');
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) {
    throw new Error('Firebase Messaging is not supported in this environment.');
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    throw new Error('VITE_FIREBASE_VAPID_KEY missing.');
  }

  const fcmToken = await getToken(messaging, { vapidKey });
  if (!fcmToken) {
    throw new Error('Unable to obtain FCM token.');
  }

  return fcmToken;
};

export const subscribeForegroundPush = async (onPayload: (payload: unknown) => void) => {
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, onPayload);
};
