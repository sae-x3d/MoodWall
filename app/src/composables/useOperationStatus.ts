import { ref } from 'vue';

export type OperationStatus = 'idle' | 'loading' | 'success';
const status = ref<OperationStatus>('idle'), message = ref('');
let timer: ReturnType<typeof setTimeout> | undefined;

export function startOperation(label: string) {
  clearTimeout(timer);
  message.value = label;
  status.value = 'loading';
}

export async function completeOperation(label: string) {
  message.value = label;
  status.value = 'success';
  await new Promise<void>(resolve => {
    timer = setTimeout(() => {
      status.value = 'idle';
      message.value = '';
      timer = undefined;
      resolve();
    }, 900);
  });
}

export function cancelOperation() {
  clearTimeout(timer);
  timer = undefined;
  status.value = 'idle';
  message.value = '';
}

export function useOperationStatus() {
  return { status, message };
}
