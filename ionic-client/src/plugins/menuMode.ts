import { readonly, ref } from "vue";

export type ClosedMenuMode = "hidden" | "icons";

const STORAGE_KEY = "mr-closed-menu-mode";

function read(): ClosedMenuMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "icons" ? "icons" : "hidden";
  } catch {
    return "hidden";
  }
}

const state = ref<ClosedMenuMode>(read());
export const closedMenuMode = readonly(state);

export function setClosedMenuMode(mode: ClosedMenuMode): void {
  state.value = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch (error) {
    console.error("Не удалось запомнить режим бокового меню", error);
  }
}
