import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { canReceiveSamples, sampleReadyForAward, validateSamplePhoto } from "./sample-rules";

describe("physical sample rules", () => {
  test("sending requires a photo", () => strictEqual(validateSamplePhoto(null), "Debes cargar una fotografía de la muestra"));
  test("valid photos are accepted", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) strictEqual(validateSamplePhoto({ type, size: 1024 }), null);
    strictEqual(validateSamplePhoto({ type: "application/pdf", size: 1024 }), "La fotografía debe ser JPG, PNG o WEBP");
  });
  test("photos must be nonempty and fit the storage limit", () => {
    strictEqual(validateSamplePhoto({ type: "image/jpeg", size: 10 * 1024 * 1024 }), null);
    for (const size of [0, 10 * 1024 * 1024 + 1]) strictEqual(validateSamplePhoto({ type: "image/jpeg", size }), "La fotografía debe pesar entre 1 byte y 10 MB");
  });
  test("only approved existing staff may confirm receipt", () => {
    strictEqual(canReceiveSamples("admin", "aprobado"), true);
    strictEqual(canReceiveSamples("compras", "aprobado"), true);
    strictEqual(canReceiveSamples("proveedor", "aprobado"), false);
    strictEqual(canReceiveSamples("proveedor", "licitante"), false);
    strictEqual(canReceiveSamples("compras", "pendiente"), false);
    strictEqual(canReceiveSamples(undefined, undefined), false);
  });
  test("sending is not receipt and only confirmed receipt enables award", () => {
    strictEqual(sampleReadyForAward(undefined), false);
    strictEqual(sampleReadyForAward("pendiente_envio"), false);
    strictEqual(sampleReadyForAward("enviada"), false);
    strictEqual(sampleReadyForAward("recibida"), true);
  });
});