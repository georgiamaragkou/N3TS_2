import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SOLIDS,
  analyzeNetDiagnostics,
  evaluatePolyhedronNet,
} from './foldingMath';
import {
  evaluateConeCapFrame,
  evaluateConeSectorPoint,
  evaluateCylinderCapFrame,
  evaluateCylinderWallPoint,
} from './curvedData';
import {
  clampStageScale,
  countTestedNetsForSolid,
  evaluatePredictionMatch,
  getNextNetIndex,
  stepStageScale,
} from '../utils/stageState';

test('catalog contains all 6 solids with exactly 4 nets (2 valid, 2 invalid) each', () => {
  assert.equal(ALL_SOLIDS.length, 6);
  for (const solid of ALL_SOLIDS) {
    assert.equal(solid.nets.length, 4, `${solid.id} must have 4 nets`);
    const validCount = solid.nets.filter((n) => n.isValid).length;
    const invalidCount = solid.nets.filter((n) => !n.isValid).length;
    assert.equal(validCount, 2, `${solid.id} must have 2 valid nets`);
    assert.equal(invalidCount, 2, `${solid.id} must have 2 invalid nets`);
  }
});

test('all polyhedron nets lie completely flat on y = 0 at t = 0 with zero overlapping faces', () => {
  for (const solid of ALL_SOLIDS) {
    for (const net of solid.nets) {
      if (net.geometry.type !== 'polyhedron') continue;
      const faces = evaluatePolyhedronNet(net.geometry.root, 0);
      assert.ok(faces.length >= 4, `${net.id} has expected faces`);
      for (const face of faces) {
        for (const v of face.worldVertices) {
          assert.ok(
            Math.abs(v[1]) < 1e-5,
            `${net.id} face ${face.id} vertex y=${v[1]} should be 0 when flat`
          );
        }
      }
      // Also ensure flat net faces do not overlap each other at t = 0
      for (let i = 0; i < faces.length; i++) {
        for (let j = i + 1; j < faces.length; j++) {
          const d = Math.hypot(
            faces[i].centroid[0] - faces[j].centroid[0],
            faces[i].centroid[2] - faces[j].centroid[2]
          );
          assert.ok(
            d > 0.25,
            `${net.id} flat faces ${faces[i].id} and ${faces[j].id} overlap at t=0 (dist=${d.toFixed(3)})`
          );
        }
      }
    }
  }
});

test('all 24 nets fold mathematically matching their isValid classification at t = 1', () => {
  for (const solid of ALL_SOLIDS) {
    for (const net of solid.nets) {
      const diag = analyzeNetDiagnostics(net, 1);
      if (net.isValid) {
        assert.equal(
          diag.isClosedValid,
          true,
          `Valid net ${net.id} (${net.patternCode}) failed closure: overlaps=${JSON.stringify(diag.overlappingFaceIds)}, openEdges=${diag.openEdges.length}`
        );
        assert.equal(diag.overlappingFaceIds.length, 0, `${net.id} should have 0 overlaps`);
        assert.equal(diag.openEdges.length, 0, `${net.id} should have 0 open edges`);
      } else {
        assert.equal(
          diag.isClosedValid,
          false,
          `Invalid net ${net.id} (${net.patternCode}) unexpectedly closed cleanly`
        );
        assert.ok(
          diag.hasOverlap || diag.hasOpenGap,
          `Invalid net ${net.id} must report overlap or open gap`
        );
      }
    }
  }
});

test('cylinder valid nets wrap seamlessly and caps land on exact cylinder axis', () => {
  const cylinder = ALL_SOLIDS.find((s) => s.id === 'cylinder')!;
  for (const net of cylinder.nets) {
    if (!net.isValid || net.geometry.type !== 'curved' || net.geometry.config.kind !== 'cylinder') {
      continue;
    }
    const cfg = net.geometry.config;
    const C = 2 * Math.PI * cfg.radius;
    const left = evaluateCylinderWallPoint(cfg, -C / 2, 0, 1);
    const right = evaluateCylinderWallPoint(cfg, C / 2, 0, 1);
    const seamGap = Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2]);
    assert.ok(seamGap < 1e-5, `${net.id} seam gap ${seamGap} must be ~0`);

    const cap0 = evaluateCylinderCapFrame(cfg, 0, 1);
    const cap1 = evaluateCylinderCapFrame(cfg, 1, 1);
    assert.ok(Math.abs(cap0.center[0]) < 1e-5 && Math.abs(cap0.center[1] - cfg.radius) < 1e-5);
    assert.ok(Math.abs(cap1.center[0]) < 1e-5 && Math.abs(cap1.center[1] - cfg.radius) < 1e-5);
  }
});

test('cone valid nets roll isometrically and base circle closes bottom cleanly', () => {
  const cone = ALL_SOLIDS.find((s) => s.id === 'cone')!;
  for (const net of cone.nets) {
    if (!net.isValid || net.geometry.type !== 'curved' || net.geometry.config.kind !== 'cone') {
      continue;
    }
    const cfg = net.geometry.config;
    const theta = (2 * Math.PI * cfg.baseRadius) / cfg.slantHeight;
    const leftRim = evaluateConeSectorPoint(cfg, cfg.slantHeight, -theta / 2, 1);
    const rightRim = evaluateConeSectorPoint(cfg, cfg.slantHeight, theta / 2, 1);
    const seamGap = Math.hypot(
      leftRim[0] - rightRim[0],
      leftRim[1] - rightRim[1],
      leftRim[2] - rightRim[2]
    );
    assert.ok(seamGap < 1e-5, `${net.id} cone seam gap ${seamGap} must be ~0`);

    const capFlat = evaluateConeCapFrame(cfg, 0);
    assert.ok(Math.abs(capFlat.center[1]) < 1e-5, `${net.id} flat cap must lie on y = 0`);

    const capFolded = evaluateConeCapFrame(cfg, 1);
    const H = Math.sqrt(cfg.slantHeight ** 2 - cfg.baseRadius ** 2);
    const expectedY = H * (cfg.baseRadius / cfg.slantHeight);
    assert.ok(Math.abs(capFolded.center[0]) < 1e-5);
    assert.ok(Math.abs(capFolded.center[1] - expectedY) < 1e-5);
  }
});

test('stage state helpers enforce zoom bounds, prediction matching, and progress counting', () => {
  assert.equal(clampStageScale(0.1), 0.5);
  assert.equal(clampStageScale(3.5), 2.0);
  assert.equal(stepStageScale(1.0, 'in'), 1.25);
  assert.equal(stepStageScale(0.5, 'out'), 0.5);
  assert.equal(evaluatePredictionMatch('valid', true), true);
  assert.equal(evaluatePredictionMatch('valid', false), false);
  assert.equal(evaluatePredictionMatch('invalid', false), true);
  assert.equal(getNextNetIndex(3, 4), 0);
  assert.equal(
    countTestedNetsForSolid(
      {
        'cube-v1': { prediction: 'valid', completed: true, matchedPrediction: true },
        'cube-i1': { prediction: 'invalid', completed: false, matchedPrediction: false },
      },
      ['cube-v1', 'cube-i1', 'cube-v2', 'cube-i2']
    ),
    1
  );
});
