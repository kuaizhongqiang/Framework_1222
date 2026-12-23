// 像素级 PNG 解码（零依赖，供展示贴图加载与 Node 自测共用）。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2；贴图通道语义见 material-contract.js。
// 只支持本项目展示资产使用的子集：PNG 8-bit、非隔行、colorType 2（RGB）或 6（RGBA）。
// 直接解码字节而不经 <canvas>，可避免浏览器色彩管理/预乘 Alpha 改写 BaseMap.a 与线性法线/遮罩数据。
// 解压使用标准 DecompressionStream('deflate')（Chrome 与 Node.js 18+ 均提供）。

const PNG_SIGNATURE = Object.freeze([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_DIMENSION = 4096;

/** PNG 解码失败错误（带稳定的 code 便于上层归类）。 */
export class PngError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'PngError';
    this.code = code;
  }
}

/**
 * 把 PNG 字节解码为 RGBA 8-bit 像素。
 * RGB 输入会自动补 A=255；RGBA 输入逐字节保留四个通道。不修改入参。
 * @param {ArrayBuffer | Uint8Array | Uint8ClampedArray} input
 * @returns {{ width: number, height: number, rgba: Uint8Array, hasAlpha: boolean, sourceChannels: 3 | 4, colorType: 2 | 6, bitDepth: 8 }}
 */
export async function decodePng(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : ArrayBuffer.isView(input)
        ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : null;
  if (!bytes) {
    throw new PngError('PNG_INVALID', 'PNG 输入必须是 ArrayBuffer 或 TypedArray');
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new PngError('PNG_INVALID', '文件头不是 PNG 签名');
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let header = null;
  const idatParts = [];
  let sawEnd = false;
  let crcType = 0;
  while (offset + 12 <= bytes.byteLength) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.byteLength) {
      throw new PngError('PNG_INVALID', `PNG 数据块 ${type} 越界`);
    }
    const expectedCrc = view.getUint32(dataEnd);
    const actualCrc = crc32(bytes, offset + 4, dataEnd);
    if (expectedCrc !== actualCrc) {
      throw new PngError('PNG_INVALID', `PNG 数据块 ${type} CRC 校验失败`);
    }
    const data = bytes.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (length !== 13) {
        throw new PngError('PNG_INVALID', 'PNG IHDR 长度非法');
      }
      header = {
        width: view.getUint32(dataStart),
        height: view.getUint32(dataStart + 4),
        bitDepth: bytes[dataStart + 8],
        colorType: bytes[dataStart + 9],
        compression: bytes[dataStart + 10],
        filter: bytes[dataStart + 11],
        interlace: bytes[dataStart + 12],
      };
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      sawEnd = true;
      break;
    }
    offset = dataEnd + 4;
  }
  if (!header) {
    throw new PngError('PNG_INVALID', 'PNG 缺少 IHDR');
  }
  if (!sawEnd) {
    throw new PngError('PNG_INVALID', 'PNG 缺少 IEND');
  }
  const { width, height, bitDepth, colorType, compression, filter, interlace } = header;
  if (width <= 0 || height <= 0) {
    throw new PngError('PNG_INVALID', 'PNG 宽高必须为正数');
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new PngError('PNG_UNSUPPORTED', `PNG 尺寸 ${width}x${height} 超过上限 ${MAX_DIMENSION}`);
  }
  if (bitDepth !== 8) {
    throw new PngError('PNG_UNSUPPORTED', `仅支持 8-bit PNG，实际 bitDepth=${bitDepth}`);
  }
  if (colorType !== 2 && colorType !== 6) {
    throw new PngError('PNG_UNSUPPORTED', `仅支持 RGB/RGBA PNG（colorType=2/6），实际 colorType=${colorType}`);
  }
  if (compression !== 0 || filter !== 0) {
    throw new PngError('PNG_UNSUPPORTED', 'PNG 压缩/滤波方法必须为 0');
  }
  if (interlace !== 0) {
    throw new PngError('PNG_UNSUPPORTED', '不支持隔行扫描（interlaced）PNG');
  }
  if (idatParts.length === 0) {
    throw new PngError('PNG_INVALID', 'PNG 缺少 IDAT 数据');
  }

  const compressed = concatBytes(idatParts);
  let inflated;
  try {
    const stream = new DecompressionStream('deflate');
    const writer = stream.writable.getWriter();
    // 写入侧与读取侧同时挂上处理器，避免任一侧提前拒绝时出现未处理拒绝。
    const pump = (async () => {
      await writer.write(compressed);
      await writer.close();
    })();
    const [buffer] = await Promise.all([new Response(stream.readable).arrayBuffer(), pump]);
    inflated = new Uint8Array(buffer);
  } catch (error) {
    throw new PngError('PNG_INVALID', `PNG 解压失败：${error && error.message ? error.message : String(error)}`);
  }

  const sourceChannels = colorType === 6 ? 4 : 3;
  const stride = width * sourceChannels;
  const expectedLength = (stride + 1) * height;
  if (inflated.byteLength !== expectedLength) {
    throw new PngError('PNG_INVALID', `PNG 解压长度不符：期望 ${expectedLength}，实际 ${inflated.byteLength}`);
  }

  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    const prevStart = rowStart - stride;
    const filterType = inflated[y * (stride + 1)];
    const srcStart = y * (stride + 1) + 1;
    switch (filterType) {
      case 0:
        raw.set(inflated.subarray(srcStart, srcStart + stride), rowStart);
        break;
      case 1:
        for (let x = 0; x < stride; x += 1) {
          const left = x >= sourceChannels ? raw[rowStart + x - sourceChannels] : 0;
          raw[rowStart + x] = (inflated[srcStart + x] + left) & 0xff;
        }
        break;
      case 2:
        for (let x = 0; x < stride; x += 1) {
          const up = y > 0 ? raw[prevStart + x] : 0;
          raw[rowStart + x] = (inflated[srcStart + x] + up) & 0xff;
        }
        break;
      case 3:
        for (let x = 0; x < stride; x += 1) {
          const left = x >= sourceChannels ? raw[rowStart + x - sourceChannels] : 0;
          const up = y > 0 ? raw[prevStart + x] : 0;
          raw[rowStart + x] = (inflated[srcStart + x] + ((left + up) >> 1)) & 0xff;
        }
        break;
      case 4:
        for (let x = 0; x < stride; x += 1) {
          const left = x >= sourceChannels ? raw[rowStart + x - sourceChannels] : 0;
          const up = y > 0 ? raw[prevStart + x] : 0;
          const upLeft = x >= sourceChannels && y > 0 ? raw[prevStart + x - sourceChannels] : 0;
          raw[rowStart + x] = (inflated[srcStart + x] + paeth(left, up, upLeft)) & 0xff;
        }
        break;
      default:
        throw new PngError('PNG_INVALID', `未知的 PNG 行滤波类型：${filterType}`);
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (sourceChannels === 4) {
    rgba.set(raw);
  } else {
    for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
      rgba[j] = raw[i];
      rgba[j + 1] = raw[i + 1];
      rgba[j + 2] = raw[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return {
    width,
    height,
    rgba,
    hasAlpha: sourceChannels === 4,
    sourceChannels,
    colorType: colorType === 6 ? 6 : 2,
    bitDepth: 8,
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  return pb <= pc ? b : c;
}

function concatBytes(parts) {
  let total = 0;
  for (const part of parts) {
    total += part.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

let crcTable = null;

function getCrcTable() {
  if (crcTable) {
    return crcTable;
  }
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  crcTable = table;
  return table;
}

/**
 * 计算 PNG 数据块 CRC32（覆盖 type + data）。
 * @param {Uint8Array} bytes
 * @param {number} start 起始偏移（type 字段）
 * @param {number} end 结束偏移（不含）
 * @returns {number}
 */
function crc32(bytes, start, end) {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = start; i < end; i += 1) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
