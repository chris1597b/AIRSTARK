const fs = require("fs");
const path = require("path");

const decoderFile = path.join(__dirname, "meshopt_decoder.cjs");
const decoderModFile = decoderFile + ".mod.cjs";

let MeshoptDecoder = null;

async function ensureDecoder() {
  if (fs.existsSync(decoderModFile)) {
    MeshoptDecoder = require(decoderModFile);
    if (!MeshoptDecoder || typeof MeshoptDecoder.decodeVertexBuffer !== "function") {
      throw new Error("MeshoptDecoder no válido");
    }
    console.log("decoder cargado OK (existente)");
    return;
  }
  if (!fs.existsSync(decoderFile)) {
    console.log("descargando meshopt_decoder.cjs ...");
    const res = await fetch("https://raw.githubusercontent.com/zeux/meshoptimizer/master/js/meshopt_decoder.cjs");
    if (!res.ok) throw new Error("descarga fallida: " + res.status);
    fs.writeFileSync(decoderFile, await res.text());
    console.log("descarga completada");
  } else {
    console.log("meshopt_decoder.cjs ya existe");
  }
  // añadir exportación CommonJS
  const text = fs.readFileSync(decoderFile, "utf8");
  const modText = text.endsWith("\n") ? text + "module.exports = MeshoptDecoder;" : text + "\nmodule.exports = MeshoptDecoder;";
  fs.writeFileSync(decoderModFile, modText);
  MeshoptDecoder = require(decoderModFile);
  if (!MeshoptDecoder || typeof MeshoptDecoder.decodeVertexBuffer !== "function") {
    throw new Error("MeshoptDecoder no válido");
  }
  console.log("decoder cargado OK (modificado)");
}

async function runBuild() {
  await ensureDecoder();
  await MeshoptDecoder.ready;
  const modelsDir = path.join("public", "anatomy", "models");
  const outDir = path.join("public", "anatomy", "models_decoded");
  const outModelsDir = path.join(outDir, "models");
  fs.mkdirSync(outModelsDir, { recursive: true });

  const fileOrder = ["esq", "mus", "ner", "dig", "car", "end", "uri", "rep", "res", "teg", "lin"];

  const componentSizeMap = { 5120: 4, 5121: 1, 5122: 1, 5123: 2, 5124: 2, 5125: 4, 5126: 4 };
  const posComponentType = 5123; // SHORT
  const idxComponentType = 5123; // SHORT
  const posSizePerVert = componentSizeMap[posComponentType] * 3; // 6 bytes per vertex (SHORT * 3)
  const idxSizePerIdx = componentSizeMap[idxComponentType]; // 2 bytes per index

  // cargar ANAT_DATA
  const dataSrc = fs.readFileSync(path.join("public", "anatomy", "data", "anatomia.js"), "utf8");
  const marker = "window.ANAT_DATA = ";
  const m = dataSrc.indexOf(marker);
  let depth = 0, i = m + marker.length;
  let objEnd = -1;
  for (; i < dataSrc.length; i++) {
    const ch = dataSrc[i];
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) { objEnd = i; break; } }
  }
  const ANAT_DATA = JSON.parse(dataSrc.slice(m + marker.length, objEnd + 1));
  console.log("ANAT_DATA cargado -> sistemas:", ANAT_DATA.systems.length, "parts:", ANAT_DATA.parts.length, "concepts:", ANAT_DATA.concepts.length);

  const sysMap = {};
  ANAT_DATA.systems.forEach((s) => { sysMap[s.k] = s; });

  const modelsMap = { files: [], parts: [] };
  let globalMeshIdx = 0;

  fileOrder.forEach((k, fileIdx) => {
    console.log("==== " + k + " ====");
    const src = fs.readFileSync(path.join(modelsDir, k + ".js"), "utf8");
    const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
    const buf = Buffer.from(b64, "base64"); // glTF binary

    if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("bad magic: " + k);
    const chunk0Len = buf.readUInt32LE(12);
    const jsonText = buf.slice(20, 20 + chunk0Len).toString("utf8");
    const json = JSON.parse(jsonText);
    const binChunkLen = buf.readUInt32LE(20 + chunk0Len + 4);
    const binChunkStart = 20 + chunk0Len + 8;
    const binBuf = buf.slice(binChunkStart, binChunkStart + binChunkLen);

    const nMeshes = json.meshes ? json.meshes.length : 0;
    const nNodes = json.nodes ? json.nodes.length : 0;
    console.log("  meshes:", nMeshes, "nodes:", nNodes, "accessors:", json.accessors ? json.accessors.length : 0);

    // find POSITION bufferView (the one that holds all POSITION data, compressed)
    // identify by: bufferView that is referenced by POSITION accessors and has EXT_meshopt_compression on the bufferView
    let posBvIdx = -1;
    let posBv = null;
    let totalPosCount = 0;
    const posAccs = [];
    json.accessors.forEach((a, idx) => {
      if (a.type === "VEC3" && a.componentType === posComponentType && a.max && a.max.length === 3) {
        const bv = json.bufferViews[a.bufferView];
        if (bv) {
          posAccs.push({ idx, a, bv });
          totalPosCount += a.count;
          if (posBvIdx < 0) {
            posBvIdx = a.bufferView;
            posBv = bv;
          }
        }
      }
    });
    if (posBvIdx < 0 || posBv == null) throw new Error("no POSITION bufferView: " + k);
    const posExt = posBv.extensions && posBv.extensions["EXT_meshopt_compression"];
    if (!posExt) throw new Error("POSITION bufferView no tiene extensión EXT_meshopt_compression: " + k);
    // los datos comprimidos están en el buffer indicado por posExt.buffer (o en el buffer del bufferView si no hay buffer)
    const compressedBufIdx = posExt.buffer !== undefined ? posExt.buffer : posBv.buffer;
    const compressedBufEntry = json.buffers[compressedBufIdx];
    if (!compressedBufEntry) throw new Error("buffer comprimido no encontrado: " + k);
    const posCompressedOffset = posExt.byteOffset !== undefined ? posExt.byteOffset : posBv.byteOffset;
    const posCompressedLen = posExt.byteLength !== undefined ? posExt.byteLength : posBv.byteLength;
    console.log("  POSITION comprimido en buffer", compressedBufIdx, "offset:", posCompressedOffset, "len:", posCompressedLen, "vértices totales:", totalPosCount);
    console.log("  POSITION comprimido:", posCompressedLen, "bytes, vértices totales:", totalPosCount);

    // extract compressed POSITION stream from the correct buffer (could be buffer 0 or 1)
    // We need the full glTF binary buffer for the compressed buffer index.
    // The binBuf we have is from buffer 1 (the BIN chunk). But the compressed data might be in buffer 0.
    // Buffer 0 is part of the glTF binary? Actually, the glTF binary has only one BIN chunk, which is buffer 1.
    // Wait, the glTF binary has two buffers: buffer 0 and buffer 1. But in a GLB, there is only one BIN chunk.
    // However, this glTF is a binary glTF ( GLB ) with a single BIN chunk that contains both buffer 0 and buffer 1?
    // No, GLB has a single BIN chunk that contains all buffers concatenated. The buffers in the JSON refer to portions of the BIN chunk.
    // So buffer 0 and buffer 1 are both within the BIN chunk, at different offsets.
    // We need to find the offset of each buffer within the BIN chunk.
    // In the JSON, buffers don't have byteOffset; they are assumed to be contiguous in the BIN chunk in order.
    // So buffer 0 starts at offset 0 in the BIN chunk, buffer 1 starts after buffer 0.
    // Let's compute the offset of each buffer in the BIN chunk.
    let bufOffset = 0;
    const bufOffsets = [];
    json.buffers.forEach((b) => {
      bufOffsets.push(bufOffset);
      bufOffset += b.byteLength;
    });
    const compressedBufOffset = bufOffsets[compressedBufIdx];
    const compressedBufLen = compressedBufEntry.byteLength;
    // extract from binBuf
    const compressedPos = binBuf.slice(compressedBufOffset + posCompressedOffset, compressedBufOffset + posCompressedOffset + posCompressedLen);
    const posBufEntry = json.buffers[compressedBufIdx];
    const ext = posBufEntry.extensions && posBufEntry.extensions["EXT_meshopt_compression"];
    const filter = ext && ext.filter || null;

    // decode POSITION stream
    const decodedPos = new Uint8Array(totalPosCount * posSizePerVert);
    MeshoptDecoder.decodeVertexBuffer(decodedPos, totalPosCount, posSizePerVert, compressedPos, filter || undefined);
    console.log("  POSITION decodificado:", decodedPos.byteLength, "bytes");

    // find indices bufferView (with EXT_meshopt_compression on the bufferView)
    let idxBvIdx = -1;
    let idxBv = null;
    let totalIdxCount = 0;
    const idxAccs = [];
    json.accessors.forEach((a, idx) => {
      if (a.type === "SCALAR" && a.componentType === idxComponentType && a.bufferView !== undefined) {
        const bv = json.bufferViews[a.bufferView];
        if (bv) {
          const ext = bv.extensions && bv.extensions["EXT_meshopt_compression"];
          if (ext) {
            idxAccs.push({ idx, a, bv, ext });
            totalIdxCount += a.count;
            if (idxBvIdx < 0) {
              idxBvIdx = a.bufferView;
              idxBv = bv;
            }
          }
        }
      }
    });

    let decodedIdx = null;
    if (idxBv != null && idxAccs.length > 0) {
      // los datos comprimidos de índices están en el buffer indicado por la extensión del bufferView (idxAccs[0].ext.buffer)
      const idxExt = idxAccs[0].ext;
      const compressedBufIdx = idxExt.buffer !== undefined ? idxExt.buffer : idxBv.buffer;
      const idxCompressedOffset = idxExt.byteOffset !== undefined ? idxExt.byteOffset : idxBv.byteOffset;
      const idxCompressedLen = idxExt.byteLength !== undefined ? idxExt.byteLength : idxBv.byteLength;
      const idxBufEntry = json.buffers[compressedBufIdx];
      console.log("  índices comprimidos en buffer", compressedBufIdx, "offset:", idxCompressedOffset, "len:", idxCompressedLen, "índices totales:", totalIdxCount);
      const compressedIdx = binBuf.slice(bufOffsets[compressedBufIdx] + idxCompressedOffset, bufOffsets[compressedBufIdx] + idxCompressedOffset + idxCompressedLen);
      decodedIdx = new Uint8Array(totalIdxCount * idxSizePerIdx);
      const extIdx = idxBufEntry.extensions && idxBufEntry.extensions["EXT_meshopt_compression"];
      const filterIdx = extIdx && extIdx.filter || null;
      MeshoptDecoder.decodeIndexBuffer(decodedIdx, totalIdxCount, idxSizePerIdx, compressedIdx, filterIdx || undefined);
      console.log("  índices decodificados:", decodedIdx.byteLength, "bytes");
    }

    // build new buffer 1: position + indices
    const newPosOffset = 0;
    const newIdxOffset = decodedPos.byteLength;
    const newBuf1Len = decodedPos.byteLength + (decodedIdx ? decodedIdx.byteLength : 0);
    const newBuf1 = Buffer.alloc(newBuf1Len);
    newBuf1.set(decodedPos, newPosOffset);
    if (decodedIdx) {
      newBuf1.set(decodedIdx, newIdxOffset);
    }

    // rebuild JSON
    const outJson = JSON.parse(JSON.stringify(json));
    outJson.buffers[1] = { byteLength: newBuf1Len };
    delete outJson.buffers[1].uri;
    delete outJson.buffers[1].extensions;

    // update POSITION bufferView to point to new buffer 1 at offset 0, with length = decodedPos.byteLength
    // There is only one bufferView for POSITION (posBvIdx). We update it to point to new buffer 1.
    const outPosBv = outJson.bufferViews[posBvIdx];
    outPosBv.buffer = 1;
    outPosBv.byteOffset = newPosOffset;
    outPosBv.byteLength = decodedPos.byteLength;

    // update each POSITION accessor: set byteOffset relative to new bufferView
    // The new byteOffset for mesh i is the sum of counts of meshes 0..i-1 * posSizePerVert.
    // The order is by original byteOffset within the compressed bufferView (ascending).
    const sortedPosAccs = posAccs.slice().sort((x, y) => x.a.byteOffset - y.a.byteOffset);
    let runningPosOffset = 0;
    sortedPosAccs.forEach((entry) => {
      const { idx: accIdx, a, bv } = entry;
      const newAcc = outJson.accessors[accIdx];
      newAcc.bufferView = posBvIdx;
      newAcc.byteOffset = runningPosOffset;
      runningPosOffset += a.count * posSizePerVert;
      // also ensure componentType is SHORT and type VEC3 (no change)
    });

    // update indices similarly
    if (decodedIdx) {
      const outIdxBv = outJson.bufferViews[idxBvIdx];
      outIdxBv.buffer = 1;
      outIdxBv.byteOffset = newIdxOffset;
      outIdxBv.byteLength = decodedIdx.byteLength;

      const sortedIdxAccs = idxAccs.slice().sort((x, y) => x.a.byteOffset - y.a.byteOffset);
      let runningIdxOffset = 0;
      sortedIdxAccs.forEach((entry) => {
        const { idx: accIdx, a } = entry;
        const newAcc = outJson.accessors[accIdx];
        newAcc.bufferView = idxBvIdx;
        newAcc.byteOffset = runningIdxOffset;
        runningIdxOffset += a.count * idxSizePerIdx;
      });
    }

    // write GLB
    // DEBUG - removed for production
    const outJsonText = JSON.stringify(outJson);
    const outJsonChunk = Buffer.from(outJsonText, "utf8");
    const outJsonLen = outJsonChunk.length;
    const outBinLen = newBuf1Len;
    const jsonChunkHeader = 8;
    const jsonChunkTotal = jsonChunkHeader + outJsonLen;
    const jsonPadding = (4 - (jsonChunkTotal % 4)) % 4;
    const jsonChunkAligned = jsonChunkTotal + jsonPadding;
    const binChunkHeader = 8;
    const binChunkTotal = binChunkHeader + outBinLen;
    const binPadding = (4 - (binChunkTotal % 4)) % 4;
    const binChunkAligned = binChunkTotal + binPadding;
    const outHeaderLen = 12;
    const outTotal = outHeaderLen + jsonChunkAligned + binChunkAligned;
    const out = Buffer.alloc(outTotal);
    out.writeUInt32LE(0x46546c67, 0);
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(outTotal, 8);
    const jsonStart = 12;
    out.writeUInt32LE(outJsonLen, jsonStart);
    out.writeUInt32LE(0x4E4F534A, jsonStart + 4);
    outJsonChunk.copy(out, jsonStart + jsonChunkHeader);
    for (let i = jsonStart + jsonChunkHeader + outJsonLen; i < jsonStart + jsonChunkAligned; i++) out.writeUInt8(0, i);
    const binStart = jsonStart + jsonChunkAligned;
    out.writeUInt32LE(outBinLen, binStart);
    out.writeUInt32LE(0x004E4902, binStart + 4);
    newBuf1.copy(out, binStart + binChunkHeader);
    for (let i = binStart + binChunkHeader + outBinLen; i < binStart + binChunkAligned; i++) out.writeUInt8(0, i);

    const outPath = path.join(outModelsDir, k + ".glb");
    fs.writeFileSync(outPath, out);
    console.log("  escrito:", outPath, "bytes:", out.length);
    console.log("  escrito:", outPath, "bytes:", out.length);

    // record parts for this file
    const fileParts = [];
    for (let mi = 0; mi < nMeshes; mi++) {
      const entry = {
        fileIdx,
        meshIdx: mi,
        globalMeshIdx: globalMeshIdx++,
        nodeIdx: mi, // node index that references this mesh (first nMeshes nodes)
      };
      fileParts.push(entry);
      modelsMap.parts.push(entry);
    }
    modelsMap.files.push({
      key: k,
      name: sysMap[k] ? sysMap[k].n : k,
      meshCount: nMeshes,
      parts: fileParts,
    });
  });

  // build systems_map
  const systemsMap = {};
  let partIdx = 0;
  fileOrder.forEach((k) => {
    const sys = sysMap[k];
    if (!sys) throw new Error("sistema no encontrado: " + k);
    const fileEntry = modelsMap.files[fileOrder.indexOf(k)];
    const partIndices = [];
    for (let i = 0; i < fileEntry.meshCount; i++) {
      partIndices.push(partIdx++);
    }
    systemsMap[k] = {
      key: k,
      name: sys.n,
      color: sys.c || null,
      parts: partIndices,
      meshCount: fileEntry.meshCount,
      fileIdx: fileOrder.indexOf(k),
    };
  });

  fs.writeFileSync(path.join(outDir, "models_map.json"), JSON.stringify(modelsMap, null, 2));
  fs.writeFileSync(path.join(outDir, "systems_map.json"), JSON.stringify(systemsMap, null, 2));
  console.log("==== terminado ====");
  console.log("total partes:", modelsMap.parts.length);
  console.log("total sistemas:", Object.keys(systemsMap).length);
  console.log("GLBs decodificados en:", outModelsDir);
}

runBuild().catch((e) => {
  console.error(e);
  process.exit(1);
});
