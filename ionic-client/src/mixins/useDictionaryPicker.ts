import { reactive } from "vue";
import { useI18n } from "vue-i18n";
import DictionaryModel from "@/models/DictionaryModel";
import { useParamLabel } from "@/components/pagesParts/catalog/paramLabel";
import { useUnitLabel } from "@/components/pagesParts/catalog/unitLabel";
import type {
  DictionaryHandTool,
  DictionaryMaterial,
  DictionaryPowerTool,
  DictionaryVariant,
} from "@/types/dto";

type SourceKind = "material" | "hand_tool" | "power_tool";
export type DictionaryPickerItem =
  DictionaryMaterial | DictionaryHandTool | DictionaryPowerTool;
export type DictionaryVariantOwner = DictionaryMaterial | DictionaryHandTool;

interface DictionaryPickerOptions<Kind extends string> {
  sourceOf: (kind: Kind) => SourceKind;
  has: (kind: Kind, ref: string | number) => boolean;
  addPowerTool: (
    kind: Kind,
    tool: DictionaryPowerTool,
    details: string,
  ) => void;
  addVariant: (
    kind: Kind,
    variant: DictionaryVariant,
    owner: DictionaryVariantOwner,
    details: string,
  ) => void;
  separator?: string;
}

const LIMIT = 20;

export function useDictionaryPicker<Kind extends string>(
  options: DictionaryPickerOptions<Kind>,
) {
  const { t } = useI18n({ useScope: "global" });
  const { paramLabel } = useParamLabel();
  const unitLabel = useUnitLabel();

  const picker = reactive<{
    kind: Kind | null;
    q: string;
    loading: boolean;
    results: DictionaryPickerItem[];
    owner: DictionaryVariantOwner | null;
    variants: DictionaryVariant[];
  }>({
    kind: null,
    q: "",
    loading: false,
    results: [],
    owner: null,
    variants: [],
  });

  let searchVersion = 0;
  let ownerVersion = 0;

  function openPicker(kind: Kind) {
    closePicker();
    picker.kind = kind as typeof picker.kind;
    void search();
  }

  function closePicker() {
    searchVersion += 1;
    ownerVersion += 1;
    picker.kind = null;
    picker.q = "";
    picker.loading = false;
    picker.results = [];
    picker.owner = null;
    picker.variants = [];
  }

  async function search() {
    const kind = picker.kind as Kind | null;
    if (!kind) return;
    const version = ++searchVersion;
    const query = { q: picker.q, limit: LIMIT };
    const source = options.sourceOf(kind);

    picker.loading = true;
    try {
      const page =
        source === "material"
          ? await DictionaryModel.materials(query)
          : source === "hand_tool"
            ? await DictionaryModel.handTools(query)
            : await DictionaryModel.powerTools(query);
      if (
        version === searchVersion &&
        picker.kind === kind &&
        picker.q === query.q
      ) {
        picker.results = page?.items ?? [];
      }
    } finally {
      if (version === searchVersion) picker.loading = false;
    }
  }

  async function pickOwner(item: DictionaryPickerItem) {
    const kind = picker.kind as Kind | null;
    if (!kind) return;
    const source = options.sourceOf(kind);

    if (source === "power_tool") {
      const tool = item as DictionaryPowerTool;
      options.addPowerTool(kind, tool, poweredBy(tool));
      closePicker();
      return;
    }

    const owner = item as DictionaryVariantOwner;
    const version = ++ownerVersion;
    picker.owner = owner;
    picker.variants = [];
    picker.loading = true;
    try {
      const variants = await DictionaryModel.variants(
        source === "material" ? "materials" : "hand-tools",
        owner.id,
      );
      if (version !== ownerVersion || picker.owner?.id !== owner.id) return;
      picker.variants = (variants ?? []).filter((variant) => variant.isActive);
    } finally {
      if (version === ownerVersion) picker.loading = false;
    }

    if (picker.variants.length === 1) pickVariant(picker.variants[0]);
  }

  function pickVariant(variant: DictionaryVariant) {
    const kind = picker.kind as Kind | null;
    const owner = picker.owner;
    if (!kind || !owner) return;
    if (!options.has(kind, variant.code)) {
      options.addVariant(kind, variant, owner, variantDetails(variant));
    }
    closePicker();
  }

  function variantDetails(variant: DictionaryVariant): string {
    return variant.params.map(paramLabel).join(options.separator ?? " ");
  }

  function poweredBy(tool: DictionaryPowerTool): string {
    return t(
      `pages.catalog.power_tabs.${tool.isCorded ? "corded" : "cordless"}`,
    );
  }

  function ownerDetails(item: DictionaryPickerItem): string {
    if ("isCorded" in item) return poweredBy(item);
    if ("unit" in item) return unitLabel(item.unit);
    return "";
  }

  return {
    picker,
    openPicker,
    closePicker,
    search,
    pickOwner,
    pickVariant,
    variantDetails,
    poweredBy,
    ownerDetails,
  };
}
