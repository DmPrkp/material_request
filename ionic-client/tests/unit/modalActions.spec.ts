import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import ModalActions from "@/components/ui/ModalActions.vue";

vi.mock("@ionic/vue", () => {
  const container = { template: "<div><slot /></div>" };
  return {
    IonFooter: container,
    IonToolbar: container,
    IonButton: { template: "<button type='button'><slot /></button>" },
    IonIcon: { template: "<span />" },
  };
});

const mountActions = (props = {}) =>
  mount(ModalActions, {
    props,
    global: { mocks: { $t: (key: string) => key } },
  });

describe("ModalActions", () => {
  it("по умолчанию показывает сохранение и отмену", () => {
    const wrapper = mountActions();
    expect(wrapper.findAll("button")).toHaveLength(2);
  });

  it("в режиме удаления показывает равный ряд без сохранения", async () => {
    const wrapper = mountActions({ showSave: false, showDelete: true });
    const buttons = wrapper.findAll("button");
    expect(buttons).toHaveLength(2);
    await buttons[0].trigger("click");
    expect(wrapper.emitted("remove")).toHaveLength(1);
  });

  it("при редактировании объединяет удаление, сохранение и возврат", async () => {
    const wrapper = mountActions({ showDelete: true });
    const buttons = wrapper.findAll("button");
    expect(buttons).toHaveLength(3);
    await buttons[1].trigger("click");
    await buttons[2].trigger("click");
    expect(wrapper.emitted("save")).toHaveLength(1);
    expect(wrapper.emitted("cancel")).toHaveLength(1);
  });
});
