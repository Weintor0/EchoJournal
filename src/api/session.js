import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const SESSION_STORAGE_KEY = 'echojournal-session';
const SESSION_FILE_URI = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}session.json`
  : '';

function canUseWebStorage() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage;
}

async function readJsonFile(fileUri, fallbackValue) {
  if (!fileUri) return fallbackValue;
  const fileInfo = await FileSystem.getInfoAsync(fileUri);
  if (!fileInfo.exists) return fallbackValue;
  const fileContents = await FileSystem.readAsStringAsync(fileUri);
  return fileContents.trim() ? JSON.parse(fileContents) : fallbackValue;
}

async function readSession() {
  if (canUseWebStorage()) {
    const storedSession = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return storedSession ? JSON.parse(storedSession) : null;
  }
  return readJsonFile(SESSION_FILE_URI, null);
}

export async function writeSession(value) {
  if (canUseWebStorage()) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
    return;
  }
  if (SESSION_FILE_URI) await FileSystem.writeAsStringAsync(SESSION_FILE_URI, JSON.stringify(value));
}

export async function getSession() {
  return readSession();
}

export async function clearSession() {
  if (canUseWebStorage()) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }
  if (SESSION_FILE_URI) await FileSystem.deleteAsync(SESSION_FILE_URI, { idempotent: true });
}
