import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { canCreateCatalogEntries } from "./use-permissions";

describe("creation of departments and materials", () => {
  test("Administrator can create catalog entries", () => {
    strictEqual(canCreateCatalogEntries("admin"), true);
  });

  test("Compras cannot create catalog entries", () => {
    strictEqual(canCreateCatalogEntries("compras"), false);
  });

  test("Proveedor cannot create catalog entries", () => {
    strictEqual(canCreateCatalogEntries("proveedor"), false);
  });

  test("an unidentified user cannot create catalog entries", () => {
    strictEqual(canCreateCatalogEntries(undefined), false);
  });
});