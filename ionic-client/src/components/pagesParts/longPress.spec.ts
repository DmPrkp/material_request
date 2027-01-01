import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLongPress } from "./longPress";

describe("createLongPress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("срабатывает ровно через секунду и отдаёт значение", () => {
    const onLongPress = vi.fn();
    const press = createLongPress(onLongPress);

    press.start(7, { clientX: 10, clientY: 20 });
    vi.advanceTimersByTime(999);
    expect(onLongPress).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledWith(7);
  });

  it("короткое нажатие не срабатывает, consumeClick — false, заявка откроется", () => {
    const onLongPress = vi.fn();
    const press = createLongPress(onLongPress);

    press.start(7, { clientX: 0, clientY: 0 });
    vi.advanceTimersByTime(300);
    press.cancel();

    expect(onLongPress).not.toHaveBeenCalled();
    expect(press.consumeClick()).toBe(false);
  });

  it("после срабатывания подавляет ровно один следующий клик", () => {
    const press = createLongPress(() => {});
    press.start(7, { clientX: 0, clientY: 0 });
    vi.advanceTimersByTime(1000);

    expect(press.consumeClick()).toBe(true);
    expect(press.consumeClick()).toBe(false);
  });

  it("сдвиг пальца больше 10px отменяет нажатие (прокрутка списка)", () => {
    const onLongPress = vi.fn();
    const press = createLongPress(onLongPress);

    press.start(7, { clientX: 0, clientY: 0 });
    press.move({ clientX: 3, clientY: 4 });
    vi.advanceTimersByTime(600);
    expect(onLongPress).not.toHaveBeenCalled();

    press.move({ clientX: 15, clientY: 0 });
    vi.advanceTimersByTime(2000);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(press.consumeClick()).toBe(false);
  });

  it("игнорирует правую кнопку мыши", () => {
    const onLongPress = vi.fn();
    const press = createLongPress(onLongPress);

    press.start(7, { clientX: 0, clientY: 0, button: 2 });
    vi.advanceTimersByTime(2000);
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
