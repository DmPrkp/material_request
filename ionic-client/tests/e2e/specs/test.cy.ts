/// <reference types="cypress" />

describe("Material Request App", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("открывает главную страницу с локалью", () => {
    cy.location("pathname").should("match", /^\/(ru|en)\/main$/);
    cy.get("#main-content").should("exist");
  });

  it("показывает основное содержимое главной", () => {
    cy.get("ion-content").should("exist");
    cy.get(".landing h1").should("be.visible");
  });
});
