import { createContext, useContext, useLayoutEffect } from 'react';

type Guard = {
  register: (busy: boolean) => () => void;
  ask: (discard: () => void) => void;
  leave: (action: () => void) => void;
};
export const GuardContext = createContext<Guard | null>(null);
export function useLeaveGuard() {
  const guard = useContext(GuardContext);
  if (!guard) throw new Error('Thiếu UnsavedProvider');
  return guard;
}
export function useUnsaved(dirty: boolean, busy = false) {
  const { register, ask } = useLeaveGuard();
  useLayoutEffect(() => {
    if (dirty || busy) return register(busy);
  }, [dirty, busy, register]);
  return (action: () => void) => {
    if (busy) return;
    if (dirty) ask(action);
    else action();
  };
}
