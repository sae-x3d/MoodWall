import { ref } from 'vue';

const offline = ref(!navigator.onLine);

export function useConnectivity() {
  return {
    offline,
    setOffline(value: boolean) { offline.value = value; },
  };
}

export function reportConnectionFailure(error: unknown) {
  const code = (error as { code?: string })?.code;
  const unavailable = !navigator.onLine || ['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(code || '');
  if (unavailable) offline.value = true;
  return unavailable;
}
