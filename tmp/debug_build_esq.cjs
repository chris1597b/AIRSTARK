const fs = require("fs");
const path = require("path");

const modelsDir = path.join("public", "anatomy", "models");
const src = fs.readFileSync(path.join(modelsDir, "esq.js"), "utf8");
console.log("longitud src:", src.length);
const idx1 = src.indexOf("='");
const idx2 = src.lastIndexOf("'");
console.log("idx1:", idx1, "idx2:", idx2);
const b64 = src.slice(idx1 + 2, idx2);
console.log("longitud b64:", b64.length);
const buf = Buffer.from(b64, "base64");
console.log("longitud buf:", buf.length);
const magic = buf.readUInt32LE(0);
console.log("magic:", magic.toString(16), "esperado: 46546c67");
console.log("version:", buf.readUInt32LE(4));
console.log("totalLength:", buf.readUInt32LE(8));
console.log("chunk0Len:", buf.readUInt32LE(12));
console.log("chunk0Type:", buf.readUInt32LE(16).toString(16));
if (magic !== 0x46546c67) {
  console.log("magic incorrecto, primeros 16 bytes:", buf.slice(0, 16).toString("hex"));
  console.log("ascii primeros 12:", buf.slice(0, 12).toString("ascii"));
}
