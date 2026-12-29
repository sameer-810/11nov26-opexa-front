import { useRef } from 'react';
import { newKey } from '../../shared/offline/outbox';

// One Idempotency-Key per form submission: the same body sent again (a retry) keeps its key; a changed or finished one gets a new key.
export function useSubmitKey() {
  const sent = useRef({ body: '', key: '' });
  return {
    keyFor: (body: unknown) => {
      const text = JSON.stringify(body);
      if (sent.current.body !== text) sent.current = { body: text, key: newKey() };
      return sent.current.key;
    },
    done: () => { sent.current = { body: '', key: '' }; },
  };
}
