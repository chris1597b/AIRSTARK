const fs = require("fs");
const path = require("path");

const decoderModFile = path.join(__dirname, "meshopt_decoder.cjs.mod.cjs");
const MeshoptDecoder = require(decoderModFile);
(async () => {
  await MeshoptDecoder.ready;
  console.log("decoder ready");

  const modelsDir = path.join("public", "anatomy", "models");
  const src = fs.readFileSync(path.join(modelsDir, "end.js"), "utf8");
  const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
  const buf = Buffer.from(b64, "base64");

  const chunk0Len = buf.readUInt32LE(12);
  const jsonText = buf.slice(20, 20 + chunk0Len).toString("utf8");
  const json = JSON.parse(jsonText);

  // find POSITION accessor
  let posAccIdx = -1, posBvIdx = -1, posCount = 0, posCompType = 0;
  json.accessors.forEach((a, idx) => {
    if (a.type === "VEC3" && a.componentType === 5123 && a.max && a.max.length === 3) {
      const bv = json.bufferViews[a.bufferView];
      if (bv) {
        posAccIdx = idx;
        posBvIdx = a.bufferView;
        posCount = a.count;
        posCompType = a.componentType;
      }
    }
  });
  console.log("POSITION accessor:", posAccIdx, "bufferView:", posBvIdx, "count:", posCount, "compType:", posCompType);

  const posBv = json.bufferViews[posBvIdx];
  const bufIdxForPos = posBv.buffer;
  const posBufEntry = json.buffers[bufIdxForPos];
  const posCompressedOffset = posBv.byteOffset;
  const posCompressedLen = posBv.byteLength;
  console.log("posBv:", posBv);
  console.log("posBufEntry:", posBufEntry);
  console.log("compressed offset:", posCompressedOffset, "length:", posCompressedLen);

  const binChunkLen = buf.readUInt32LE(20 + chunk0Len + 4);
  const binChunkStart = 20 + chunk0Len + 8;
  const binBuf = buf.slice(binChunkStart, binChunkStart + binChunkLen);
  console.log("binBuf length:", binBuf.length);

  const compressedPos = binBuf.slice(posCompressedOffset, posCompressedOffset + posCompressedLen);
  console.log("compressedPos length:", compressedPos.length);

  const componentSizeMap = { 5120: 4, 5121: 1, 5122: 1, 5123: 2, 5124: 2, 5125: 4, 5126: 4 };
  const posSize = componentSizeMap[posCompType] * 3; // 6
  console.log("posSize per vert:", posSize);

  const decodedPos = new Uint8Array(posCount * posSize);
  const ext = posBufEntry.extensions && posBufEntry.extensions["EXT_meshopt_compression"];
  const filter = ext && ext.filter || null;
  console.log("filter:", filter);

  try {
    MeshoptDecoder.decodeVertexBuffer(decodedPos, posCount, posSize, compressedPos, filter || undefined);
    console.log("decodificado OK, bytes:", decodedPos.byteLength);
  } catch (e) {
    console.error("error:", e.message);
  }
})().catch((e) => console.error(e));
