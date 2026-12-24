import { describe, it, expect } from "vitest";
import { buildBoss, buildHero, poseFace, type FaceRig } from "./grammarDuelRigs";

/**
 * Grammar Duel 3D — expressive faces.
 *
 * The scene drives one shared expression vocabulary through `poseFace` for
 * every actor: the hero, the slime, the goblin brute and the elder dragon.
 * These tests pin the rig handles and make sure shock / pain / anger / dizzy
 * actually move eyes, pupils, brows and mouths in the right direction.
 */

const FACES: { name: string; face: FaceRig }[] = [
  { name: "hero", face: buildHero().face },
  { name: "slime", face: buildBoss("easy").face },
  { name: "brute", face: buildBoss("medium").face },
  { name: "dragon", face: buildBoss("hard").face },
];

const snapshot = (face: FaceRig) => ({
  eyeX: face.eyes.map((e) => e.scale.x),
  eyeY: face.eyes.map((e) => e.scale.y),
  eyeZ: face.eyes.map((e) => e.scale.z),
  pupilX: face.pupils.map((p) => p.scale.x),
  pupilPos: face.pupils.map((p) => p.position.clone()),
  browY: face.brows.map((b) => b.position.y),
  mouthY: face.mouthMesh.scale.y,
  jawZ: face.mouth.rotation.z,
  tongueVisible: face.tongue?.visible ?? false,
});

const neutralise = (face: FaceRig) => {
  poseFace(face, { time: 0 });
  return snapshot(face);
};

describe("Grammar Duel rigs — expressive faces", () => {
  for (const { name, face } of FACES) {
    it(`${name} exposes a full face: eyes, pupils, brows and a mouth`, () => {
      expect(face.eyes).toHaveLength(2);
      expect(face.pupils).toHaveLength(2);
      expect(face.brows).toHaveLength(2);
      expect(face.mouth).toBeTruthy();
      expect(face.mouthMesh).toBeTruthy();
      expect(face.rest.mouthOpenScale.y).toBeGreaterThan(1);
      expect(face.tongue).toBeTruthy();
    });

    it(`${name} goes wide-eyed in shock: eyes bulge, pupils shrink, brows fly up`, () => {
      const base = neutralise(face);
      poseFace(face, { shock: 1, mouth: 1, time: 0 });
      const shock = snapshot(face);
      for (let i = 0; i < 2; i++) {
        expect(shock.eyeY[i]).toBeGreaterThan(base.eyeY[i] * 1.3);
        expect(shock.pupilX[i]).toBeLessThan(base.pupilX[i] * 0.5);
        expect(shock.browY[i]).toBeGreaterThan(base.browY[i] + 0.08);
      }
      expect(shock.mouthY).toBeGreaterThan(base.mouthY * 1.15);
    });

    it(`${name} squeezes its eyes shut in pain and lets the tongue loll`, () => {
      const base = neutralise(face);
      poseFace(face, { pain: 1, mouth: 0.9, time: 0.2 });
      const pain = snapshot(face);
      for (let i = 0; i < 2; i++) {
        expect(pain.eyeY[i]).toBeLessThan(base.eyeY[i] * 0.3);
      }
      expect(pain.mouthY).toBeGreaterThan(base.mouthY * 1.15);
      expect(pain.tongueVisible).toBe(true);
      if (face.rest.jawDrop > 0.2) {
        expect(pain.jawZ).toBeLessThan(base.jawZ - 0.4);
      }
    });

    it(`${name} knits its brows in anger: eyes narrow, brows press down`, () => {
      const base = neutralise(face);
      poseFace(face, { anger: 1, time: 0 });
      const anger = snapshot(face);
      for (let i = 0; i < 2; i++) {
        expect(anger.eyeY[i]).toBeLessThan(base.eyeY[i]);
        expect(anger.browY[i]).toBeLessThan(base.browY[i] - 0.02);
      }
    });

    it(`${name} wears a cocky, self-satisfied smirk: one brow raised, half-lidded eyes, a tilted grin`, () => {
      const base = neutralise(face);
      poseFace(face, { smug: 1, mouth: 0.35, time: 0 });
      const smug = snapshot(face);
      const raised = smug.browY[1] - base.browY[1];
      const lowered = smug.browY[0] - base.browY[0];
      expect(raised).toBeGreaterThan(0.08);
      expect(raised - lowered).toBeGreaterThan(0.1);
      for (let i = 0; i < 2; i++) {
        expect(smug.eyeY[i]).toBeLessThan(base.eyeY[i] * 0.9);
      }
      expect(smug.mouthY).toBeGreaterThan(base.mouthY * 1.2);
      expect(face.mouth.rotation.x).toBeGreaterThan(0.1);
      expect(face.tongue?.visible).toBe(false);
    });

    it(`${name} gets visibly dizzy: pupils orbit over time`, () => {
      neutralise(face);
      poseFace(face, { dizzy: 1, time: 0 });
      const t0 = snapshot(face);
      poseFace(face, { dizzy: 1, time: 0.35 });
      const t1 = snapshot(face);
      const moved = t0.pupilPos.some((p, i) => p.distanceTo(t1.pupilPos[i]) > 0.01);
      expect(moved).toBe(true);
      expect(t1.tongueVisible).toBe(false);
      // Zeroing the expression puts the pupils back at rest.
      poseFace(face, { time: 0.35 });
      const rest = snapshot(face);
      expect(rest.pupilPos[0].distanceTo(face.rest.pupilPos[0])).toBeLessThan(1e-6);
    });
  }
});