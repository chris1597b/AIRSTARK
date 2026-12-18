const fs = require("fs");
const path = require("path");

const modelsDir = path.join("public", "anatomy", "models");
const src = fs.readFileSync(path.join(modelsDir, "end.js"), "utf8");
const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
const buf = Buffer.from(b64, "base64");

const chunk0Len = buf.readUInt32LE(12);
const jsonText = buf.slice(20, 20 + chunk0Len).toString("utf8");
const json = JSON.parse(jsonText);

console.log("buffers:");
json.buffers.forEach((b, i) => {
  const ext = b.extensions && b.extensions["EXT_meshopt_compression"];
  console.log(" buffer", i, "byteLength:", b.byteLength, "ext:", ext ? JSON.stringify(ext) : "none");
});
console.log("bufferViews:");
json.bufferViews.forEach((bv, i) => {
  const ext = bv.extensions && bv.extensions["EXT_meshopt_compression"];
  console.log(" bv", i, "buffer:", bv.buffer, "byteOffset:", bv.byteOffset, "byteLength:", bv.byteLength, "byteStride:", bv.byteStride, "target:", bv.target, "ext:", ext ? JSON.stringify(ext) : "none");
});
console.log("meshes:");
json.meshes.forEach((m, i) => {
  console.log(" mesh", i, "primitives:", m.primitives.length);
  m.primitives.forEach((p, pi) => {
    console.log("  prim", pi, "attributes:", p.attributes, "indices:", p.indices);
  });
});
console.log("POSITION accessors:");
json.accessors.forEach((a, i) => {
  if (a.type === "VEC3" && a.componentType === 5123 && a.max) {
    const bv = json.bufferViews[a.bufferView];
    console.log(" accessor", i, "bufferView:", a.bufferView, "bv.buffer:", bv.buffer, "bv.byteOffset:", bv.byteOffset, "bv.byteLength:", bv.byteLength, "acc.byteOffset:", a.byteOffset, "count:", a.count, "compType:", a.componentType);
  }
});
console.log("indices accessors (SCALAR, componentType 5123):");
json.accessors.forEach((a, i) => {
  if (a.type === "SCALAR" && a.componentType === 5123) {
    const bv = json.bufferViews[a.bufferView];
    console.log(" accessor", i, "bufferView:", a.bufferView, "bv.buffer:", bv.buffer, "bv.byteOffset:", bv.byteOffset, "bv.byteLength:", bv.byteLength, "acc.byteOffset:", a.byteOffset, "count:", a.count, "compType:", a.componentType);
  }
});
