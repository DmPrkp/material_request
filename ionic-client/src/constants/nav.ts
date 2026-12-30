import {
  libraryOutline,
  calculatorOutline,
  documentsOutline,
  archiveOutline,
  logInOutline,
  businessOutline,
  settingsOutline,
  chatbubbleEllipsesOutline,
  alertOutline,
} from "ionicons/icons";

export type NavItem = {
  link: string;
  name: string;
  icon: string;
};

/* Разделы приложения и их иконки для всех вариантов бокового меню. */
export const CATALOG = {
  link: "catalog",
  name: "catalog",
  icon: libraryOutline,
};
export const CALCULATOR = {
  link: "calculator",
  name: "calculator",
  icon: calculatorOutline,
};
export const ZAYAVKA = {
  link: "zayavka",
  name: "zayavka",
  icon: documentsOutline,
};
export const WAREHOUSES = {
  link: "warehouses",
  name: "warehouses",
  icon: archiveOutline,
};
export const COMPANIES = {
  link: "companies",
  name: "companies",
  icon: businessOutline,
};
export const NOTIFICATIONS = {
  link: "notifications",
  name: "notifications",
  icon: alertOutline,
};
export const SETTINGS = {
  link: "settings",
  name: "settings",
  icon: settingsOutline,
};
export const FEEDBACK = {
  link: "feedback",
  name: "feedback",
  icon: chatbubbleEllipsesOutline,
};
export const AUTH = {
  link: "auth",
  name: "auth",
  icon: logInOutline,
};

/** id бокового меню в шапке: открыть и закрыть его можно только по нему. */
export const MAIN_MENU_ID = "main-menu";
