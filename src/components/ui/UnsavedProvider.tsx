import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';
import { GuardContext } from '../../lib/useUnsaved';
import { ConfirmDialog } from './ConfirmDialog';

function beforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

export function UnsavedProvider({ children }: { children: ReactNode }) {
  // Một blocker cho toàn bộ ứng dụng, kể cả khi mở hộp thoại trên một form khác.
  const forms = useRef(new Map<symbol, boolean>());
  const [action, setAction] = useState<null | (() => void)>(null);
  const [waiting, setWaiting] = useState(false);
  const saving = () => [...forms.current.values()].some(Boolean);
  const blocker = useBlocker(
    useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
      if (!forms.current.size || nextLocation.pathname === '/login') return false;
      return (
        currentLocation.pathname !== nextLocation.pathname ||
        (currentLocation.pathname === '/shop' && currentLocation.search !== nextLocation.search)
      );
    }, [])
  );
  const guard = useMemo(() => {
    function register(busy: boolean) {
      const key = Symbol();
      forms.current.set(key, busy);
      window.addEventListener('beforeunload', beforeUnload);
      return () => {
        forms.current.delete(key);
        if (!forms.current.size) window.removeEventListener('beforeunload', beforeUnload);
      };
    }
    function ask(discard: () => void) {
      setAction(() => discard);
    }
    function leave(next: () => void) {
      if (saving()) setWaiting(true);
      else if (forms.current.size) ask(next);
      else next();
    }
    return { register, ask, leave };
  }, []);
  const blocked = blocker.state === 'blocked';
  const busy = waiting || (blocked && saving());
  function cancel() {
    if (blocked) blocker.reset();
    setAction(null);
    setWaiting(false);
  }
  function discard() {
    if (busy) {
      cancel();
      return;
    }
    const next = action;
    setAction(null);
    if (blocked) blocker.proceed();
    else next?.();
  }
  return (
    <GuardContext.Provider value={guard}>
      {children}
      {(blocked || action || waiting) && (
        <ConfirmDialog
          open
          title={busy ? 'Đang lưu dữ liệu' : 'Bạn có thay đổi chưa lưu'}
          description={
            busy
              ? 'Hãy chờ yêu cầu hoàn tất trước khi rời trang.'
              : 'Nếu tiếp tục, các thay đổi chưa lưu sẽ bị mất.'
          }
          cancelLabel={busy ? 'Ở lại' : 'Tiếp tục chỉnh sửa'}
          confirmLabel="Bỏ thay đổi"
          confirmDisabled={busy}
          onCancel={cancel}
          onConfirm={discard}
        />
      )}
    </GuardContext.Provider>
  );
}
