#!/usr/bin/env node
// 展示模块纯函数 / 数据契约 / PNG 解码 / 取景不变量的离线自测（零第三方依赖，Node.js 22+）。
// 用法（仓库根目录）：node web/tools/display/material-selftest.mjs
// 说明：只读 web/src/display/** 与 Assets/StreamingAssets/**，不写文件、不启动浏览器。

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  clamp01,
  hsvAdjust,
  hsvToRgb,
  packMaskMapPixels,
  processBaseColorPixels,
  remapChannel,
  rgbToHsv,
  summarizePackedMask,
  summarizeRgba,
  tuneBaseColorColor,
} from '../../src/display/material-functions.js';
import {
  MASK_MAP_CHANNELS,
  PACKED_MASK_CHANNELS,
  TEXTURE_KINDS,
  describeMaterialChannels,
} from '../../src/display/material-contract.js';
import { validateDisplayPayload } from '../../src/display/item-schema.js';
import { decodePng } from '../../src/display/png.js';
import { computeCameraPosition, computeFraming } from '../../src/display/scene-view.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`FAIL ${name}: ${error && error.message ? error.message : error}`);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`FAIL ${name}: ${error && error.message ? error.message : error}`);
  }
}

function approx(actual, expected, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps, `期望 ${expected}，实际 ${actual}`);
}

function approxArray(actual, expected, eps = 1e-6) {
  assert.equal(actual.length, expected.length);
  for (let i = 0; i < actual.length; i += 1) {
    approx(actual[i], expected[i], eps);
  }
}

function loadPayload() {
  return JSON.parse(readFileSync(resolve(ROOT, 'Assets/StreamingAssets/Data/display-items.json'), 'utf8'));
}

// ---------------------------------------------------------------------------
// 1. remapChannel 边界
// ---------------------------------------------------------------------------
check('remapChannel：min 映射 0、max 映射 1、中点 0.5、越界截断', () => {
  assert.equal(remapChannel(0.0, 0.2, 0.8), 0);
  assert.equal(remapChannel(0.2, 0.2, 0.8), 0);
  assert.equal(remapChannel(0.8, 0.2, 0.8), 1);
  assert.equal(remapChannel(1.0, 0.2, 0.8), 1);
  approx(remapChannel(0.5, 0.2, 0.8), 0.5);
  approx(remapChannel(0.35, 0.2, 0.8), 0.25);
  assert.equal(remapChannel(0.5, 0.4, 0.4), 0);
  assert.equal(remapChannel(NaN, 0, 1), 0);
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
});

// ---------------------------------------------------------------------------
// 2. RGB <-> HSV 与 hsvAdjust 语义
// ---------------------------------------------------------------------------
check('rgbToHsv/hsvToRgb 往返：原色、灰、黑、白', () => {
  const samples = [
    [0.2, 0.4, 0.6], [1, 0, 0], [0, 1, 0], [0, 0, 1],
    [0.5, 0.5, 0.5], [0, 0, 0], [1, 1, 1], [0.12, 0.34, 0.56], [0.9, 0.1, 0.4],
  ];
  for (const rgb of samples) {
    approxArray(hsvToRgb(rgbToHsv(rgb)), rgb, 1e-6);
  }
  const red = rgbToHsv([1, 0, 0]);
  approx(red.h, 0, 1e-9);
  approx(red.s, 1, 1e-9);
  approx(red.v, 1, 1e-9);
  const gray = rgbToHsv([0.4, 0.4, 0.4]);
  assert.equal(gray.s, 0);
  approx(gray.v, 0.4);
});

check('hsvAdjust：saturation=0 得灰度；brightness=0 得黑；恒等参数还原原色', () => {
  const gray = hsvAdjust([0.2, 0.4, 0.6], 0, 1);
  approxArray(gray, [0.6, 0.6, 0.6], 1e-6);
  approxArray(hsvAdjust([0.2, 0.4, 0.6], 1, 0), [0, 0, 0], 1e-9);
  approxArray(hsvAdjust([0.2, 0.4, 0.6], 1, 1), [0.2, 0.4, 0.6], 1e-6);
  // saturation=2 把 S 截断到 1（V 保持 0.6）：最小值分量降到 0，中间分量按 H 变为 0.3
  approxArray(hsvAdjust([0.2, 0.4, 0.6], 2, 1), [0, 0.3, 0.6], 1e-6);
  // brightness=2：V 由 0.6 → 1（截断），S 不变 → 等比放大
  approxArray(hsvAdjust([0.2, 0.4, 0.6], 1, 2), [1 / 3, 2 / 3, 1], 1e-6);
  // 灰色没有饱和度，提高 saturation 不产生颜色
  approxArray(hsvAdjust([0.5, 0.5, 0.5], 3, 1), [0.5, 0.5, 0.5], 1e-6);
});

check('tuneBaseColorColor：先 tint blend（sRGB 编码值域）再 HSV 调整', () => {
  const params = { tint: { color: [1, 0, 0], blend: 0.5 }, saturation: 1, brightness: 1 };
  approxArray(tuneBaseColorColor([0.2, 0.4, 0.6], params), [0.6, 0.2, 0.3], 1e-6);
  const blend0 = { tint: { color: [1, 0, 0], blend: 0 }, saturation: 1, brightness: 1 };
  approxArray(tuneBaseColorColor([0.2, 0.4, 0.6], blend0), [0.2, 0.4, 0.6], 1e-6);
  const blend1 = { tint: { color: [0.25, 0.5, 0.75], blend: 1 }, saturation: 1, brightness: 1 };
  approxArray(tuneBaseColorColor([0.2, 0.4, 0.6], blend1), [0.25, 0.5, 0.75], 1e-6);
});

// ---------------------------------------------------------------------------
// 3. 实际像素处理（BaseMap / MaskMap）
// ---------------------------------------------------------------------------
check('processBaseColorPixels：输出 RGB 随 tint/饱和度/明度真实变化，Alpha 字节原样保留', () => {
  const pixel = [102, 128, 153, 128, 255, 64, 32, 0, 50, 50, 50, 255];
  const identity = {
    tint: { color: [0.5, 0.5, 0.5], blend: 0 }, saturation: 1, brightness: 1,
  };
  const same = processBaseColorPixels(pixel, identity);
  assert.deepEqual(Array.from(same), pixel);
  const warm = {
    tint: { color: [1, 0.6, 0.3], blend: 0.4 }, saturation: 1.25, brightness: 1.15,
  };
  const out = processBaseColorPixels(pixel, warm);
  assert.notDeepEqual(Array.from(out.subarray(0, 3)), pixel.slice(0, 3));
  // Alpha 通道逐像素保留（含 0 与半透明 128）
  assert.equal(out[3], 128);
  assert.equal(out[7], 0);
  assert.equal(out[11], 255);
  // 与逐像素纯函数一致
  const expected = tuneBaseColorColor([102 / 255, 128 / 255, 153 / 255], warm).map((v) => Math.round(v * 255));
  assert.deepEqual(Array.from(out.subarray(0, 3)), expected);
  // 灰度 + brightness：饱和度为 0 时 RGB 三通道相等
  const mono = processBaseColorPixels(pixel, { tint: { color: [0, 0, 0], blend: 0 }, saturation: 0, brightness: 0.5 });
  assert.equal(mono[0], mono[1]);
  assert.equal(mono[1], mono[2]);
  assert.ok(mono[0] < 102);
  // 输入数组未被修改
  assert.deepEqual(pixel, [102, 128, 153, 128, 255, 64, 32, 0, 50, 50, 50, 255]);
});

check('packMaskMapPixels：R=金属度/G=AO/B=细节/A=光滑度 → 输出 R=AO、G=粗糙度(1-光滑度)、B=金属度、A=255', () => {
  // 源像素 1：R=255(金属度), G=128(AO≈0.502), B=77(细节，不用), A=0(光滑度 0)
  // 源像素 2：R=0, G=255, B=12, A=255(光滑度 1)
  // 源像素 3：R=128, G=64, B=0, A=128
  const src = [255, 128, 77, 0, 0, 255, 12, 255, 128, 64, 0, 128];
  const identity = {
    metalness: { min: 0, max: 1 }, ao: { min: 0, max: 1 }, smoothness: { min: 0, max: 1 },
  };
  const out = packMaskMapPixels(src, identity);
  assert.equal(out[0], 128, 'AO 应在输出 R 通道');
  assert.equal(out[1], 255, 'smoothness=0 → roughness=1 → G=255');
  assert.equal(out[2], 255, 'metalness=1 → B=255');
  assert.equal(out[3], 255, '输出 A 恒定 255');
  assert.equal(out[4], 255);
  assert.equal(out[5], 0);
  assert.equal(out[6], 0);
  assert.equal(out[7], 255);
  assert.equal(out[8], 64);
  assert.equal(out[9], 127, 'smoothness=128/255 → roughness≈0.498 → G≈127');
  assert.equal(out[10], 128);
  assert.equal(out[11], 255);
  // 通道位来自 contract，不是散落魔法数字
  assert.equal(MASK_MAP_CHANNELS.metalness.channel, 0);
  assert.equal(MASK_MAP_CHANNELS.ao.channel, 1);
  assert.equal(MASK_MAP_CHANNELS.detail.channel, 2);
  assert.equal(MASK_MAP_CHANNELS.smoothness.channel, 3);
  assert.equal(PACKED_MASK_CHANNELS.ao.channel, 0);
  assert.equal(PACKED_MASK_CHANNELS.roughness.channel, 1);
  assert.equal(PACKED_MASK_CHANNELS.metalness.channel, 2);

  // remap：metalness [0.2,0.8]、smoothness [0.1,0.9]、ao [0.5,1.0]
  const remap = {
    metalness: { min: 0.2, max: 0.8 }, ao: { min: 0.5, max: 1.0 }, smoothness: { min: 0.1, max: 0.9 },
  };
  const single = [128, 191, 0, 230]; // R≈0.502, G≈0.749, A≈0.902
  const packed = packMaskMapPixels(single, remap);
  const expectAo = Math.round(remapChannel(191 / 255, 0.5, 1.0) * 255);
  const expectSmooth = remapChannel(230 / 255, 0.1, 0.9);
  const expectRough = Math.round((1 - expectSmooth) * 255);
  const expectMetal = Math.round(remapChannel(128 / 255, 0.2, 0.8) * 255);
  assert.equal(packed[0], expectAo);
  assert.equal(packed[1], expectRough);
  assert.equal(packed[2], expectMetal);
  assert.equal(packed[3], 255);
  assert.ok(expectAo < 255 && expectAo > 0);
  assert.ok(expectMetal > 0 && expectMetal < 255);
  // 约束极值：smoothness 源低于 min → 0 → roughness=255；高于 max → 1 → roughness=0
  const lowSmooth = packMaskMapPixels([0, 0, 0, 0], { metalness: { min: 0.5, max: 1 }, ao: { min: 0, max: 1 }, smoothness: { min: 0.5, max: 1 } });
  assert.equal(lowSmooth[1], 255);
  const highSmooth = packMaskMapPixels([0, 0, 0, 255], { metalness: { min: 0.5, max: 1 }, ao: { min: 0, max: 1 }, smoothness: { min: 0.5, max: 1 } });
  assert.equal(highSmooth[1], 0);
  assert.equal(highSmooth[2], 0);
});

check('summarizeRgba / summarizePackedMask：统计值与像素一致', () => {
  const rgba = [0, 0, 0, 255, 255, 255, 255, 255];
  const stats = summarizeRgba(rgba);
  assert.deepEqual(stats.r, [0, 1, 0.5]);
  assert.deepEqual(stats.a, [1, 1, 1]);
  assert.deepEqual(stats.luminance, [0, 1, 0.5]);
  const packed = [64, 128, 191, 255];
  const semantic = summarizePackedMask(packed);
  approx(semantic.ao[0], Math.round(64 / 255 * 10000) / 10000, 1e-4);
  approx(semantic.ao[2], Math.round(64 / 255 * 10000) / 10000, 1e-4);
  approx(semantic.roughness[0], Math.round(128 / 255 * 10000) / 10000, 1e-4);
  approx(semantic.metalness[0], Math.round(191 / 255 * 10000) / 10000, 1e-4);
  approx(semantic.smoothness[0], 1 - Math.round(128 / 255 * 10000) / 10000, 1e-4);
});

// ---------------------------------------------------------------------------
// 4. 数据契约校验
// ---------------------------------------------------------------------------
check('真实 display-items.json：schemaVersion=1、2 个条目、每材质四类贴图齐全', () => {
  const payload = loadPayload();
  const data = validateDisplayPayload(payload);
  assert.equal(data.schemaVersion, 1);
  assert.ok(data.items.length >= 2);
  const ids = data.items.map((item) => item.id);
  assert.ok(ids.includes('glow-crystal'));
  assert.ok(ids.includes('ember-bloom'));
  for (const item of data.items) {
    for (const field of ['id', 'title', 'subtitle', 'category', 'summary', 'glb']) {
      assert.equal(typeof item[field], 'string');
      assert.ok(item[field].length > 0);
    }
    assert.ok(Array.isArray(item.highlights) && item.highlights.length > 0);
    assert.ok(item.materials.length >= 2);
    for (const material of item.materials) {
      assert.deepEqual(Object.keys(material.maps).sort(), [...TEXTURE_KINDS].sort());
      for (const kind of TEXTURE_KINDS) {
        assert.match(material.maps[kind], /^Display\/textures\/.+\.png$/);
        assert.ok(!material.maps[kind].startsWith('/'));
        assert.ok(!material.maps[kind].includes('..'));
      }
    }
  }
});

check('不合法数据：schemaVersion、缺字段、非法路径、非法相机参数、重复材质名均被拒绝', () => {
  const base = loadPayload();
  const clone = () => JSON.parse(JSON.stringify(base));
  const expectCode = (payload, code) => {
    assert.throws(() => validateDisplayPayload(payload), (error) => error && error.code === code, `应抛出 ${code}`);
  };
  const wrongVersion = clone();
  wrongVersion.schemaVersion = 2;
  expectCode(wrongVersion, 'ITEMS_INVALID');
  const empty = clone();
  empty.items = [];
  expectCode(empty, 'ITEMS_INVALID');
  const missingTitle = clone();
  delete missingTitle.items[0].title;
  expectCode(missingTitle, 'ITEM_INVALID');
  const missingMap = clone();
  delete missingMap.items[0].materials[0].maps.emissiveMap;
  expectCode(missingMap, 'ITEM_INVALID');
  const traversal = clone();
  traversal.items[0].materials[0].maps.baseMap = 'Display/../secret.png';
  expectCode(traversal, 'ITEM_INVALID');
  const absolute = clone();
  absolute.items[0].glb = '/Display/models/glow-crystal.glb';
  expectCode(absolute, 'ITEM_INVALID');
  const badFov = clone();
  badFov.items[0].camera.initialFov = 99;
  expectCode(badFov, 'ITEM_INVALID');
  const badPitch = clone();
  badPitch.items[0].camera.initialPitch = -80;
  expectCode(badPitch, 'ITEM_INVALID');
  const badRange = clone();
  badRange.items[0].materials[0].params.metalness = { min: 0.8, max: 0.2 };
  expectCode(badRange, 'ITEM_INVALID');
  const dupMaterial = clone();
  dupMaterial.items[0].materials[1].name = dupMaterial.items[0].materials[0].name;
  expectCode(dupMaterial, 'ITEM_INVALID');
  const nonPng = clone();
  nonPng.items[0].materials[0].maps.baseMap = 'Display/textures/x.jpg';
  expectCode(nonPng, 'ITEM_INVALID');
  // 额外字段被忽略（前向兼容）
  const extra = clone();
  extra.items[0].futureField = { anything: true };
  extra.items[0].materials[0].params.futureParam = 1;
  assert.doesNotThrow(() => validateDisplayPayload(extra));
});

// ---------------------------------------------------------------------------
// 5. PNG 解码（真实资产）与 Alpha
// ---------------------------------------------------------------------------
await checkAsync('decodePng：解码真实 BaseMap（RGBA 512）/ MaskMap（RGBA）/ NormalMap（RGB→RGBA）', async () => {
  const base = await decodePng(readFileSync(resolve(ROOT, 'Assets/StreamingAssets/Display/textures/glow-crystal/crystal-base.png')));
  assert.equal(base.width, 512);
  assert.equal(base.height, 512);
  assert.equal(base.hasAlpha, true);
  assert.equal(base.sourceChannels, 4);
  assert.equal(base.rgba.length, 512 * 512 * 4);
  let alphaMin = 255;
  for (let i = 3; i < base.rgba.length; i += 4) {
    if (base.rgba[i] < alphaMin) alphaMin = base.rgba[i];
  }
  assert.equal(alphaMin, 255, 'LumenCrystal 的 BaseMap 应完全不透明');

  const ember = await decodePng(readFileSync(resolve(ROOT, 'Assets/StreamingAssets/Display/textures/ember-bloom/ember-base.png')));
  let emberMin = 255;
  let emberMax = 0;
  for (let i = 3; i < ember.rgba.length; i += 4) {
    if (ember.rgba[i] < emberMin) emberMin = ember.rgba[i];
    if (ember.rgba[i] > emberMax) emberMax = ember.rgba[i];
  }
  assert.equal(emberMax, 255);
  assert.ok(emberMin < 255, 'EmberCrystal 的 BaseMap.a 应有半透明像素');
  assert.ok(emberMin / 255 > 0.5 && emberMin / 255 < 0.9);

  const mask = await decodePng(readFileSync(resolve(ROOT, 'Assets/StreamingAssets/Display/textures/glow-crystal/basalt-mask.png')));
  assert.equal(mask.hasAlpha, true);
  assert.equal(mask.width, 256);

  const normal = await decodePng(readFileSync(resolve(ROOT, 'Assets/StreamingAssets/Display/textures/glow-crystal/crystal-normal.png')));
  assert.equal(normal.hasAlpha, false);
  assert.equal(normal.sourceChannels, 3);
  assert.equal(normal.rgba.length, 256 * 256 * 4);
  // RGB 输入补 A=255
  assert.equal(normal.rgba[3], 255);
  // 法线向量应接近单位长度（在 0..255 编码下检查 Z 通道非零）
  assert.ok(normal.rgba[2] > 100);
});

await checkAsync('decodePng：错误输入抛出带 code 的异常（签名/截断）', async () => {
  await assert.rejects(() => decodePng(new Uint8Array([1, 2, 3, 4])), (error) => error && error.code === 'PNG_INVALID');
  await assert.rejects(() => decodePng(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), (error) => error && error.code === 'PNG_INVALID');
});

// ---------------------------------------------------------------------------
// 6. 取景 / 相机不变量（无 dolly）
// ---------------------------------------------------------------------------
check('computeFraming：FOV 越小距离越远（fit 不随缩放改），宽高比越窄距离越远', () => {
  const fit = { center: [0, 1, 0], radius: 1 };
  const wide = computeFraming(fit, 38, 1.6);
  const narrow = computeFraming(fit, 38, 0.6);
  assert.ok(narrow.distance > wide.distance);
  const smallFov = computeFraming(fit, 24, 1.6);
  const largeFov = computeFraming(fit, 60, 1.6);
  assert.ok(smallFov.distance > largeFov.distance);
  assert.equal(wide.target[0], 0);
  assert.equal(wide.target[1], 1);
});

check('computeCameraPosition：任意 yaw/pitch 到 target 的距离恒等于固定半径', () => {
  const target = [0.1, 0.9, -0.2];
  const distance = 3.6;
  for (const [yaw, pitch] of [[-28, 12], [0, 0], [135, -45], [-170, 70], [45, -70], [360, 89]]) {
    const p = computeCameraPosition(target, distance, yaw, pitch);
    const d = Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]);
    approx(d, distance, 1e-9);
  }
});

check('describeMaterialChannels：通道映射与契约常量一致（证据读取同源）', () => {
  const description = describeMaterialChannels();
  assert.equal(description.maskMap.sourceChannels.metalness.byteIndex, 'R');
  assert.equal(description.maskMap.sourceChannels.ao.byteIndex, 'G');
  assert.equal(description.maskMap.sourceChannels.detail.byteIndex, 'B');
  assert.equal(description.maskMap.sourceChannels.smoothness.byteIndex, 'A');
  assert.equal(description.maskMap.packedForThree.ao.threeMap, 'aoMap');
  assert.equal(description.maskMap.packedForThree.roughness.threeMap, 'roughnessMap');
  assert.equal(description.maskMap.packedForThree.metalness.threeMap, 'metalnessMap');
  assert.equal(description.maskMap.packedForThree.roughness.threeShaderChannel, 'g');
  assert.equal(description.maskMap.packedForThree.metalness.threeShaderChannel, 'b');
  assert.equal(description.maskMap.packedForThree.ao.threeShaderChannel, 'r');
  assert.equal(description.baseMap.colorSpace, 'srgb');
  assert.equal(description.normalMap.colorSpace, 'linear');
  assert.equal(description.emissiveMap.colorSpace, 'srgb');
});

// ---------------------------------------------------------------------------
// 汇总
// ---------------------------------------------------------------------------
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n[${failure.name}]`, failure.error);
  }
  process.exitCode = 1;
}
