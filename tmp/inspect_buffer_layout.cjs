const fs = require("fs");
const path = require("path");

// ---- helpers ----
function loadBinaryModel(name) {
  const src = fs.readFileSync(path.join("public", "anatomy", "models", name + ".js"), "utf8");
  const b64 = src.slice(src.indexOf("='\x27") + 2, src.lastIndexOf("'\x27"));
  return Buffer.from(b64, "base64");
}

function parseGltfBinary(buf) {
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error("bad magic");
  const version = buf.readUInt32LE(4);
  const totalLength = buf.readUInt32LE(8);
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  if (chunk0Type !== 0x4E4F534A) throw new Error("expected JSON chunk");
  const chunk0Start = 20;
  const jsonText = buf.slice(chunk0Start, chunk0Start + chunk0Len).toString("utf8");
  const json = JSON.parse(jsonText);
  const binChunkType = buf.readUInt32LE(chunk0Start + chunk0Len);
  const binChunkLen = buf.readUInt32LE(chunk0Start + chunk0Len + 4);
  const binChunkStart = chunk0Start + chunk0Len + 8;
  const binBuf = buf.slice(binChunkStart, binChunkStart + binChunkLen);
  return { json, binBuf, totalLength };
}

// ---- load decoder (cached) ----
let MeshoptDecoder = null;
function getDecoder() {
  if (!MeshoptDecoder) {
    const decSrc = fs.readFileSync(path.join("tmp", "meshopt_decoder.cjs"), "utf8");
    // eslint-disable-next-line no-eval
    MeshoptDecoder = eval(decSrc);
    if (!MeshoptDecoder) throw new Error("MeshoptDecoder not exported");
  }
  return MeshoptDecoder;
}

// ---- re-pack glb with modified buffer 1 ----
function rebuildGlb(json, binBuf, newBuf1) {
  // json.buffers[1] is the compressed one; we replace its data with newBuf1 and adjust byteLength
  const outJson = JSON.parse(JSON.stringify(json));
  outJson.buffers[1] = {
    byteLength: newBuf1.byteLength,
    // keep uri if present? The original has no uri on buffer 1.
  };
  // Remove compression extension from buffer 1 so loaders don't try to decode again
  delete outJson.buffers[1].extensions;

  const jsonText = JSON.stringify(outJson);
  const jsonChunk = Buffer.from(jsonText, "utf8");
  // 4-byte aligned JSON chunk length
  const jsonLen = jsonChunk.length;
  const alignedJsonLen = (jsonLen + 3) & ~3;

  const binLen = newBuf1.byteLength;
  const alignedBinLen = (binLen + 3) & ~3;
  const headerLen = 12;
  const totalLength = headerLen + 8 + alignedJsonLen + 8 + alignedBinLen;

  const out = Buffer.alloc(totalLength);
  out.writeUInt32LE(0x46546c67, 0); // magic
  out.writeUInt32LE(2, 4);           // version
  out.writeUInt32LE(totalLength, 8); // total length

  // JSON chunk
  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(0x4E4F534A, 16);
  jsonChunk.copy(out, 20);
  // padding
  for (let i = 20 + jsonChunk.length; i < 20 + alignedJsonLen; i++) out.writeUInt8(0, i);

  // BIN chunk
  const binChunkStart = 20 + alignedJsonLen + 8;
  out.writeUInt32LE(binLen, binChunkStart);
  out.writeUInt32LE(0x004E4902, binChunkStart + 4);
  newBuf1.copy(out, binChunkStart + 8);
  for (let i = binChunkStart + 8 + newBuf1.byteLength; i < binChunkStart + 8 + alignedBinLen; i++) out.writeUInt8(0, i);

  return out;
}

// ---- decode one file ----
function decodeFile(name) {
  const buf = loadBinaryModel(name);
  const { json, binBuf } = parseGltfBinary(buf);

  // find POSITION accessor index and its bufferView->buffer
  let posAccessorIdx = null;
  let posBufferViewIdx = null;
  let posCount = 0;
  let posComponentType = 0;
  if (json.accessors) {
    json.accessors.forEach((a, idx) => {
      if (a.type === "VEC3" && a.componentType === 5123 && a.max && a.max.length === 3) {
        const bv = json.bufferViews && json.bufferViews[a.bufferView];
        if (bv) {
          posAccessorIdx = idx;
          posBufferViewIdx = a.bufferView;
          posCount = a.count;
          posComponentType = a.componentType;
        }
      }
    });
  }
  if (posAccessorIdx == null) throw new Error("no POSITION accessor found for " + name);

  const bv = json.bufferViews[posBufferViewIdx];
  const bufIdx = bv.buffer;
  const bufEntry = json.buffers[bufIdx];
  const compressedByteOffset = bv.byteOffset;
  const compressedByteLength = bufEntry.byteLength;

  // extract compressed position buffer from binBuf
  const compressed = binBuf.slice(compressedByteOffset, compressedByteOffset + compressedByteLength);

  // decode
  const decoder = getDecoder();
  const decoded = new Uint8Array(posCount * 12); // 3 floats * 4 bytes
  const filter = json.buffers[bufIdx].extensions
    && json.buffers[bufIdx].extensions["EXT_meshopt_compression"]
    && json.buffers[bufIdx].extensions["EXT_meshopt_compression"].filter
    || null;
  decoder.decodeVertexBuffer(decoded, posCount, 12, compressed, filter || undefined);

  // also decode index buffer if present (accessor with componentType 5123 and type SCALAR? Actually indices are usually SCALAR or VEC3?)
  // In this dataset, indices accessor: componentType 5123, type SCALAR (from earlier inspection: accessor 1: type SCALAR, componentType 5123, count 11814).
  // We decode index buffer too for completeness, though for clipping we may still use it.
  let decodedIndices = null;
  let indexCount = 0;
  let indexSize = 0;
  json.accessors.forEach((a, idx) => {
    if (a.componentType === 5123 && a.type === "SCALAR" && a.bufferView !== undefined) {
      const bv2 = json.bufferViews[a.bufferView];
      const bufIdx2 = bv2.buffer;
      if (json.buffers[bufIdx2].extensions && json.buffers[bufIdx2].extensions["EXT_meshopt_compression"]) {
        // compressed index buffer
        const compIdx = binBuf.slice(bv2.byteOffset, bv2.byteOffset + json.buffers[bufIdx2].byteLength);
        const count = a.count;
        const size = 4; // indices are 32-bit (componentType 5123 -> 16-bit? Actually 5123 = UNSIGNED_SHORT (2 bytes). But here count*? hmm
        // Determine index size from componentType: 5123=UNSIGNED_SHORT (2 bytes), 5125=UNSIGNED_INT (4 bytes), 5122=UNSIGNED_BYTE (1)
        // In earlier inspection, componentType 5123 is used for POSITION (3 floats, but componentType 5123 = float? Wait: 5123 is UNSIGNED_SHORT? No, in glTF componentType: 5120 FLOAT, 5121 BYTE, 5122 UNSIGNED_BYTE, 5123 SHORT, 5124 UNSIGNED_SHORT, 5125 INT, 5126 UNSIGNED_INT.
        // POSITION uses componentType 5126 (float) or 5123? Earlier output: componentType 5123 for POSITION accessor (esq etc). That's SHORT, which is unusual; but maybe it's because of KHR_mesh_quantization? Actually KHR_mesh_quantization uses 16-bit integers for positions. Yes: componentType 5123 = SHORT. So positions are 16-bit integers.
        // Wait, earlier output for esq accessor 0: componentType 5123, count 1971, type VEC3, min 1757..., max... Yes, that's 16-bit quantized positions.
        // So positions are 2 bytes per component, 6 bytes per vertex (VEC3 of SHORT). But decodeVertexBuffer expects size in bytes per element.
        // Let's verify: decodeVertexBuffer(decoded, count, size, source, filter). 'size' is bytes per element.
        // For quantized positions (SHORT), size = 3 * 2 = 6 bytes per vertex.
        // But earlier we used size 12, which is for FLOAT positions (3*4). That's wrong for quantized data.
        // Need to set size according to componentType.
      }
    }
  });

  const componentSizeMap = { 5120: 4, 5121: 1, 5122: 1, 5123: 2, 5124: 2, 5125: 4, 5126: 4 };
  const posSize = (componentSizeMap[posComponentType] || 4) * 3; // VEC3

  // Re-decode position with correct size
  const decodedPos = new Uint8Array(posCount * posSize);
  decoder.decodeVertexBuffer(decodedPos, posCount, posSize, compressed, filter || undefined);

  // decode indices if needed
  let decodedIndicesBuf = null;
  json.accessors.forEach((a, idx) => {
    if (a.componentType === 5123 && a.type === "SCALAR" && a.bufferView !== undefined) {
      const bv2 = json.bufferViews[a.bufferView];
      const bufIdx2 = bv2.buffer;
      if (json.buffers[bufIdx2].extensions && json.buffers[bufIdx2].extensions["EXT_meshopt_compression"]) {
        const compIdx = binBuf.slice(bv2.byteOffset, bv2.byteOffset + json.buffers[bufIdx2].byteLength);
        const idxSize = (componentSizeMap[a.componentType] || 2);
        const decodedIdx = new Uint8Array(a.count * idxSize);
        decoder.decodeIndexBuffer(decodedIdx, a.count, idxSize, compIdx);
        decodedIndicesBuf = { accessorIdx: idx, decoded: decodedIdx, count: a.count, size: idxSize };
      }
    }
  });

  // Build new GLB: replace buffer 1 with decoded position + decoded indices concatenated?
  // The buffer 1 currently holds compressed position + compressed indices (interleaved? Or separate?).
  // In the original, buffer 1 byteLength = compressed pos len + compressed indices len.
  // We need to replace with decoded position + decoded indices, preserving bufferView byteOffsets.
  // BufferViews for position and indices both point into buffer 1 with their own byteOffset.
  // So we rebuild buffer 1 as: decoded position (at offset 0) followed by decoded indices (at offset posDecodedLength).
  // But the original byteOffsets for position and indices are relative to buffer 1 start.
  // If we keep the same byteOffsets, we need the decoded position to start at position's byteOffset, and decoded indices at indices' byteOffset.
  // Usually position bufferView.byteOffset = 0, indices bufferView.byteOffset = posCompressedLength.
  // Let's check: earlier for esq accessor 0 (POSITION) bufferView 0? Wait, earlier: accessor 0 bufferView 0, accessor 1 (SCALAR) bufferView 1.
  // But buffer 0 is the uncompressed one (byteLength 1469316 for esq). That's the position buffer? Wait, esq buffer 0 is 1.4 MB uncompressed, buffer 1 is 5.4 MB compressed. Hmm.
  // Earlier: buffers: [{\"idx\":0,\"byteLength\":1469316,\"compressed\":false},{\"idx\":1,\"byteLength\":5466928,\"compressed\":true}] for esq, and posAccess: 482 posBuffer: 1.
  // So POSITION accessor is in buffer 1 (compressed), buffer 0 is something else (maybe indices?).
  // Let's clarify: esq accessor 0 (POSITION) has bufferView 0? Wait earlier output for decode_gltf_chunk: first 2 accessors: accessor 0 bufferView 0, accessor 1 bufferView 1. And posAccess was 482, posBuffer 1. So the POSITION accessor (index 482) refers to bufferView that points to buffer 1.
  // So buffer 0 might be indices (uncompressed) and buffer 1 is positions (compressed). Or vice versa.
  // Need to verify per file: which bufferView points to which buffer, and which accessor is POSITION and which is indices.

  return { json, binBuf, decodedPos, decodedIndicesBuf, posAccessorIdx, posBufferViewIdx, posCount, posSize, componentSizeMap };
}

// ---- analyze each file's buffer layout ----
const fileOrder = ["esq","mus","ner","dig","car","end","uri","rep","res","teg","lin"];
fileOrder.forEach(k => {
  const buf = loadBinaryModel(k);
  const { json } = parseGltfBinary(buf);
  console.log("=== " + k + " ===");
  console.log("buffers:", json.buffers.map((b,i) => ({i, len:b.byteLength, ext:b.extensions?"yes":"no"})));
  console.log("bufferViews:", json.bufferViews.map((bv,i) => ({i, buffer:bv.buffer, byteOffset:bv.byteOffset, byteLength:bv.byteLength})));
  console.log("POSITION accessors:");
  json.accessors.forEach((a,i) => {
    if (a.type === "VEC3" && a.componentType === 5123 && a.max) {
      const bv = json.bufferViews[a.bufferView];
      console.log(" ", i, "bufferView", a.bufferView, "buf", bv.buffer, "offset", a.byteOffset, "count", a.count, "compType", a.componentType);
    }
  });
  console.log("indices accessors (SCALAR, componentType 5123):");
  json.accessors.forEach((a,i) => {
    if (a.type === "SCALAR" && a.componentType === 5123) {
      const bv = json.bufferViews[a.bufferView];
      console.log(" ", i, "bufferView", a.bufferView, "buf", bv.buffer, "offset", a.byteOffset, "count", a.count, "compType", a.componentType);
    }
  });
});
