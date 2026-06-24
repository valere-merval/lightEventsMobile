import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Account } from './types';

const SESSION_KEY = 'lightevents.organizer.session.v1';

export async function saveSession(account: Account): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(account));
}

export async function loadSession(): Promise<Account | null> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Account;
  } catch {
    await AsyncStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}
