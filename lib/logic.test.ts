import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertPasteable, redactContacts } from "./redact";
import { ancrerSurExtraction, familyOf, skillsAlign } from "./referentiel";

describe("référentiel", () => {
  it("ne confond pas Java et JavaScript", () => {
    assert.equal(familyOf("Java")?.id, "java");
    assert.equal(familyOf("JavaScript")?.id, "javascript");
    assert.equal(skillsAlign("Java", "JavaScript"), false);
  });

  it("rapproche React et React.js, et signale un écart réel", () => {
    const result = ancrerSurExtraction(
      {
        competencesCv: ["JavaScript", "React.js", "Docker"],
        competencesOffre: ["React", "Java"],
        rythmeCv: "3 jours entreprise / 2 jours école",
        rythmeOffre: "3 jours entreprise / 2 jours école",
      },
      ["JavaScript", "React.js"],
      ["React", "Java"],
      "3 jours entreprise et 2 jours école",
      "3 jours entreprise / 2 jours école",
    );

    assert.equal(result.correspondances.some((item) => item.famille === "React"), true);
    assert.ok(result.demandesSansEquivalent.includes("Java"));
    assert.ok(result.propositionsIgnorees.some((item) => /docker/i.test(item)));
    assert.match(result.rythme.detail, /mêmes volumes/i);
    assert.match(result.avertissement, /ne mesure pas une personne/i);
  });
});

describe("masquage", () => {
  it("retire les e-mails et les téléphones sans toucher à l'année", () => {
    const redacted = redactContacts(
      "Camille, camille.bernard@lyon.fr, 06 12 34 56 78, rentrée 2026, +33 6 98 76 54 32.",
    );
    assert.equal(redacted.emails, 1);
    assert.equal(redacted.phones, 2);
    assert.equal(redacted.text.includes("camille.bernard@lyon.fr"), false);
    assert.equal(redacted.text.includes("06 12 34 56 78"), false);
    assert.match(redacted.text, /2026/);
    assert.match(redacted.text, /\[e-mail masqué\]/);
    assert.match(redacted.text, /\[téléphone masqué\]/);
  });

  it("refuse un scan ou un texte trop court", () => {
    assert.throws(() => assertPasteable("cv.pdf", "Le CV"), /scan/);
    assert.throws(() => assertPasteable("court", "Le CV"), /trop court/);
  });
});
