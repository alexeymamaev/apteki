// This key belongs to this installation directory. Cache releases never change it.
export const storageKey =
  'apteki:kazan:state:' + new URL('./', import.meta.url).pathname;
let locked = false;

function warn(message) {
  document.getElementById('storage-alert').textContent = message;
}

export function readLocal() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return null;
    const record = JSON.parse(raw);
    if (
      record.schema !== 1 ||
      !record.data ||
      !Array.isArray(record.data.cart)
    ) {
      throw new Error('Unknown saved data');
    }
    return record.data;
  } catch {
    locked = true;
    warn(
      'Сохранённые данные недоступны. Изменения временные. Закройте приложение и проверьте хранилище браузера.',
    );
    return null;
  }
}

export function writeLocal(data) {
  if (locked) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({ schema: 1, data }));
    warn('');
  } catch {
    warn(
      'Не удалось сохранить изменения. Проверьте свободное место и доступ браузера к хранилищу.',
    );
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(storageKey);
    locked = false;
    warn('');
    return true;
  } catch {
    warn('Не удалось очистить данные. Проверьте доступ браузера к хранилищу.');
    return false;
  }
}
