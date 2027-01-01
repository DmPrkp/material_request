import {
  onBeforeUnmount,
  onMounted,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from "vue";
import { onBeforeRouteLeave } from "vue-router";
import Zayavka from "@/models/zayavka";
import { findKey } from "@/models/zayavka/anonymousKeys";
import { claimAnonymous } from "@/models/zayavka/claimAnonymous";
import { useAuthStore } from "@/store/auth";
import { useZayavkaStore } from "@/store/zayavka";
import { MaterialRequestDTO } from "@/types/dto";
import { ZayavkaType } from "@/types/entity/zayavka";

/** Правки копятся и уходят пачкой: на каждое нажатие +/− запрос не шлём. */
const LAZY_SAVE_INTERVAL = 10_000;

/**
 * Автосохранение правок уже существующей заявки на странице /zayavka/:id.
 *
 * Пишем только когда source изменился (по снимку JSON: списки пересылают данные
 * и без правок, флаг сохранял бы впустую) — раз в 10 секунд, при уходе со страницы,
 * при скрытии вкладки и через ensureSaved перед «Поделиться». keepalive — чтобы
 * запрос пережил закрытие страницы.
 *
 * Ничью заявку (созданную без входа) правим по ключу этого браузера; после входа
 * claimAnonymous забирает её автору, и дальше правка идёт по токену.
 */
export function useZayavkaAutosave(
  source: () => ZayavkaType | undefined,
  { id, enabled }: { id: number; enabled?: MaybeRefOrGetter<boolean> },
) {
  const authStore = useAuthStore();
  const store = useZayavkaStore();

  let savedSnapshot: string | undefined;
  let queue: Promise<void> = Promise.resolve();

  function isEmpty(data: ZayavkaType) {
    return (
      !data.materials.length &&
      !data.hand_tools.length &&
      !data.power_tools.length
    );
  }

  async function write(
    data: ZayavkaType,
    opts?: RequestInit,
  ): Promise<MaterialRequestDTO | undefined> {
    // Вошли, пока страница открыта: сначала забираем ничьи себе, дальше правим как автор.
    if (authStore.isAuthenticated) await claimAnonymous();

    const key = findKey(id);
    // Своя серверная без входа (токен протух на странице) — править нечем. Ждём входа:
    // снимок остаётся «несохранённым», следующий тик попробует снова.
    if (!authStore.isAuthenticated && !key) return;

    return new Zayavka(data).update(id, { ...opts, key });
  }

  /** Считаем текущий состав уже записанным — при открытии без правок PUT не уходит. */
  function markSaved() {
    const data = source();
    savedSnapshot = data ? JSON.stringify(data) : undefined;
  }

  async function saveNow(opts?: RequestInit) {
    if (enabled !== undefined && !toValue(enabled)) return;
    const data = source();
    if (!data || isEmpty(data)) return;

    const snapshot = JSON.stringify(data);
    if (snapshot === savedSnapshot) return;

    const res = await write(data, opts);
    if (!res) return;

    savedSnapshot = snapshot;
    store.setMaterialRequest(res);
  }

  /** Записи идут строго по очереди: иначе медленный PUT и быстрый тик пошлют старое поверх нового. */
  function flush(opts?: RequestInit): Promise<void> {
    queue = queue
      .then(() => saveNow(opts))
      .catch((error) => console.error("Не удалось сохранить заявку", error));
    return queue;
  }

  const flushOnLeave = () => void flush({ keepalive: true });

  let firstSaveTimer: ReturnType<typeof setTimeout> | undefined;
  watch(
    () => source(),
    () => {
      if (savedSnapshot === undefined) return;
      clearTimeout(firstSaveTimer);
      firstSaveTimer = setTimeout(() => void flush(), 300);
    },
    { deep: true },
  );

  function onVisibilityChange() {
    if (document.visibilityState === "hidden") flushOnLeave();
  }

  let interval: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    interval = setInterval(() => void flush(), LAZY_SAVE_INTERVAL);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushOnLeave);
  });

  onBeforeRouteLeave(() => {
    flushOnLeave();
  });

  onBeforeUnmount(() => {
    clearTimeout(firstSaveTimer);
    clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", flushOnLeave);
    flushOnLeave();
  });

  /** Для «Поделиться»: в ссылке должен быть уже записанный состав. */
  async function ensureSaved(): Promise<number | undefined> {
    await flush();
    return id;
  }

  return { flush, ensureSaved, markSaved };
}
