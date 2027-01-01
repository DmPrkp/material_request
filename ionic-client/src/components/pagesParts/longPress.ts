export const LONG_PRESS_DELAY_MS = 1000;
// Палец на экране чуть сдвигается: до 10px жест ещё нажатие, больше — уже прокрутка списка.
const MOVE_TOLERANCE_PX = 10;

type PressPoint = {
  clientX: number;
  clientY: number;
  button?: number;
};

/**
 * Долгое нажатие на элемент списка. После срабатывания браузер при отпускании всё равно
 * пошлёт click — его надо проглотить через consumeClick(), иначе строка сразу переключится.
 */
export function createLongPress<T>(
  onLongPress: (value: T) => void,
  delayMs = LONG_PRESS_DELAY_MS,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fired = false;
  let value: T | undefined;
  let startX = 0;
  let startY = 0;

  function cancel() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  return {
    start(item: T, event: PressPoint) {
      // Правый клик мышью — не долгое нажатие (у него своё контекстное меню).
      if (event.button !== undefined && event.button !== 0) return;
      cancel();
      fired = false;
      value = item;
      startX = event.clientX;
      startY = event.clientY;
      timer = setTimeout(() => {
        timer = undefined;
        fired = true;
        if (value !== undefined) onLongPress(value);
      }, delayMs);
    },

    move(event: Pick<PointerEvent, "clientX" | "clientY">) {
      if (timer === undefined) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) > MOVE_TOLERANCE_PX) cancel();
    },

    cancel,

    /** true ровно один раз после сработавшего нажатия — подавить click от pointerup. */
    consumeClick(): boolean {
      if (!fired) return false;
      fired = false;
      return true;
    },
  };
}
