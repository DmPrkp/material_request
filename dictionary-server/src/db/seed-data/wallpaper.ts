/**
 * Поклейка обоев — внутренняя отделка стен.
 *
 * Нормы расхода приняты для расчёта на 1 м² оклеиваемой поверхности:
 * обои 1,05 м²/м² с запасом на стыковку и подрезку; грунтовка 0,10 л/м²;
 * сухая обойная смесь 0,007 кг/м² для лёгких и флизелиновых обоев.
 *
 * Укрупнённый расчёт без геометрии помещения: проёмы нужно вычитать вручную,
 * а расход пасты зависит от веса рулона и типа основания.
 *
 * Нормы лежат в calc-server (src/module.db/seed/011-wallpaper_norms.seed.sql).
 */

type MaterialType = { id: number; code: string; nameRu: string; nameEn: string };
type Material = {
  id: number;
  nameEn: string;
  nameRu: string;
  descriptionEn: string | null;
  descriptionRu: string | null;
  unitId: number;
  typeId: number | null;
};
type MaterialVariant = { id: number; materialId: number; paramValueIds: number[] };
type System = {
  id: number;
  title: string;
  nameRu: string;
  nameEn: string | null;
  descriptionRu: string | null;
  descriptionEn: string | null;
  workTypeId: number;
  unitId: number;
};
type WorkStage = {
  id: number;
  title: string;
  nameRu: string;
  nameEn: string | null;
  systemId: number;
  position: number;
};

export const wallpaperMaterialTypes: MaterialType[] = [
  { id: 16, code: 'wallpaper', nameRu: 'Обои и оклеечные материалы', nameEn: 'Wallpapers and wall-covering materials' },
];

export const wallpaperMaterials: Material[] = [
  {
    id: 140,
    nameEn: 'Wallpaper',
    nameRu: 'Обои',
    descriptionEn: 'Wallpaper roll for interior walls',
    descriptionRu: 'Рулонные обои для оклейки внутренних стен',
    unitId: 7,
    typeId: 16,
  },
  {
    id: 141,
    nameEn: 'Wall primer',
    nameRu: 'Грунтовка для стен',
    descriptionEn: 'Primer for improving adhesion before wallpapering',
    descriptionRu: 'Грунтовка для улучшения сцепления основания перед оклейкой',
    unitId: 6,
    typeId: 3,
  },
  {
    id: 142,
    nameEn: 'Wallpaper adhesive',
    nameRu: 'Клей обойный',
    descriptionEn: 'Dry mix adhesive for light and non-woven wallpaper',
    descriptionRu: 'Сухая обойная смесь для лёгких и флизелиновых обоев',
    unitId: 5,
    typeId: 2,
  },
];

export const wallpaperMaterialVariants: MaterialVariant[] = [
  { id: 1000, materialId: 140, paramValueIds: [] },
  { id: 1010, materialId: 141, paramValueIds: [] },
  { id: 1020, materialId: 142, paramValueIds: [] },
];

export const wallpaperSystems: System[] = [
  {
    id: 7,
    title: 'wallpaper',
    nameRu: 'Поклейка обоев',
    nameEn: 'Wallpapering',
    descriptionRu: 'Грунтование стен и оклейка рулонными обоями',
    descriptionEn: 'Wall priming and wallpaper application',
    workTypeId: 3,
    unitId: 7,
  },
];

export const wallpaperWorkStages: WorkStage[] = [
  {
    id: 50,
    title: 'wallpaper preparation',
    nameRu: 'Подготовка стен',
    nameEn: 'Wall preparation',
    systemId: 7,
    position: 1,
  },
  {
    id: 51,
    title: 'wallpaper priming',
    nameRu: 'Грунтование',
    nameEn: 'Priming',
    systemId: 7,
    position: 2,
  },
  {
    id: 52,
    title: 'wallpaper application',
    nameRu: 'Поклейка обоев',
    nameEn: 'Wallpaper application',
    systemId: 7,
    position: 3,
  },
];
