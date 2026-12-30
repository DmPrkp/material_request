import { readonly, ref } from "vue";

const query = window.matchMedia?.("(min-width: 1024px)");
const isDesktop = ref(query?.matches ?? false);

query?.addEventListener("change", (event) => {
  isDesktop.value = event.matches;
});

export function useDesktopViewport() {
  return readonly(isDesktop);
}
