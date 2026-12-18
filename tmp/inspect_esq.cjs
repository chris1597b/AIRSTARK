const fs = require("fs");
const path = require("path");

const modelsDir = path.join("public", "anatomy", "models");
const src = fs.readFileSync(path.join(modelsDir, "esq.js"), "utf8");
const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
const buf = Buffer.from(b64, "base64");

const chunk0Len = buf.readUInt32LE(12);
const jsonText = buf.slice(20, 20 + chunk0Len).toString("utf8");
const json = JSON.parse(jsonText);

console.log("buffers:", json.buffers.length);
json.buffers.forEach((b, i) => {
  const ext = b.extensions && b.extensions["EXT_meshopt_compression"];
  console.log(" buffer", i, "byteLength:", b.byteLength, "ext:", ext ? Object.keys(ext) : "none");
});
console.log("bufferViews:", json.bufferViews.length);
json.bufferViews.forEach((bv, i) => {
  console.log(" bv", i, "buffer:", bv.buffer, "byteOffset:", bv.byteOffset, "byteLength:", bv.byteLength);
});
console.log("POSITION accessors:");
json.accessors.forEach((a, i) => {
  if (a.type === "VEC3" && a.componentType === 5123 && a.max && a.max.length === 3) {
    const bv = json.bufferViews[a.bufferView];
    console.log(" accessor", i, "bufferView:", a.bufferView, "bv.buffer:", bv.buffer, "bv.byteOffset:", bv.byteOffset, "bv.byteLength:", bv.byteLength, "acc.byteOffset:", a.byteOffset, "count:", a.count);
  }
});
console.log("SCALAR (indices) accessors:");
json.accessors.forEach((a, i) => {
  if (a.type === "SCALAR" && a.componentType === 5123) {
    const bv = json.bufferViews[a.bufferView];
    console.log(" accessor", i, "bufferView:", a.bufferView, "bv.buffer:", bv.buffer, "bv.byteOffset:", bv.byteOffset, "bv.byteLength:", bv.byteLength, "acc.byteOffset:", a.byteOffset, "count:", a.count);
  }
});
