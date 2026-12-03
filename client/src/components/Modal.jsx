import { useLayoutEffect, useRef } from "react";
import { useNotifications } from "../context/NotificationContext";

export default function Modal({ labelledBy, describedBy, className = "", onClose, children }) {
  const element = useRef(null);
  const { setToastHost } = useNotifications();

  useLayoutEffect(() => {
    const dialog = element.current;
    const trigger = document.activeElement;
    dialog.showModal();
    setToastHost(dialog);
    return () => {
      setToastHost((current) => current === dialog ? null : current);
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [setToastHost]);

  return (
    <dialog
      ref={element}
      className={`confirm-modal ${className}`}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      {children}
    </dialog>
  );
}
